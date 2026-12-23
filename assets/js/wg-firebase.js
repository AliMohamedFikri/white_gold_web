/* ============================================================================
 * White Gold (الذهب الأبيض) — Modular Cloud Firestore & Auth Layer (SDK v13.5.1)
 * Loads ONLY firebase-app.js, firebase-auth.js, and firebase-firestore.js from
 * the official Google gstatic CDN (zero-build ESM).
 * Single source of truth synced in real time with the Android app under
 * /users/{uid}/ (pricingModels, bills, customers, settings, fabricProfiles,
 * sewingProfiles, costingEntries).
 * Google Drive is strictly an optional one-way JSON backup target.
 * ============================================================================ */

import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
    getAuth,
    GoogleAuthProvider,
    onAuthStateChanged,
    signInWithPopup,
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword,
    sendPasswordResetEmail,
    updateProfile,
    signOut,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
    getFirestore,
    initializeFirestore,
    memoryLocalCache,
    collection,
    doc,
    query,
    where,
    limit,
    getDoc,
    getDocs,
    getDocFromServer,
    setDoc,
    updateDoc,
    deleteDoc,
    onSnapshot,
    writeBatch,
    serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';

const OperationType = Object.freeze({
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LIST: 'list',
    GET: 'get',
    WRITE: 'write',
});

const DEFAULT_SIZES = [22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56];
const MAX_LOGO_CHARS = 400000;
const BATCH_CHUNK_SIZE = 400;

// Public Firebase Web client config fallback for static hosts (e.g. GitHub Pages / whitegold.page / static previews)
const DEFAULT_FIREBASE_CONFIG = Object.freeze({
    apiKey: 'AIzaSyB298HdnPZHMXic0YGbHBPAIJO-7KsDk-A',
    authDomain: 'white-gold-494421.firebaseapp.com',
    projectId: 'white-gold-494421',
    storageBucket: 'white-gold-494421.firebasestorage.app',
    messagingSenderId: '71408342464',
    appId: '1:71408342464:web:1ca74bea76b1cbb7562425',
    firestoreDatabaseId: 'ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32',
});

let _app = null;
let _auth = null;
let _db = null;
let _config = null;
let _googleProvider = null;
let _initPromise = null;
let _currentUid = null;
let _unsubscribers = [];
let _dataHandlerRef = null;
let _archivedLoaded = false;
let _archivedLoading = false;
let _pushTimer = null;
let _authPopupInFlight = null;

// Live snapshot caches per subcollection (maps docId -> normalized firestore record)
const _cache = {
    pricingModelsActive: new Map(),
    pricingModelsArchived: new Map(),
    bills: new Map(),
    customers: new Map(),
    settings: new Map(),
    fabricProfiles: new Map(),
    sewingProfiles: new Map(),
    costingEntries: new Map(),
};

const _status = {
    ready: false,
    connected: false,
    online: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
    authReady: false,
    hasPendingWrites: false,
    lastSyncedAt: '',
    uid: '',
    projectId: '',
    dbId: '',
    archivedLoaded: false,
    archivedCountKnown: false,
    authErrorCode: '',
    unauthorizedHost: '',
    error: '',
};
window.WGFirebaseStatus = _status;

/* ── Structured Error Handling ── */
function handleFirestoreError(error, operationType, path, { rethrow = true } = {}) {
    const authUser = _auth?.currentUser || null;
    const errInfo = {
        error: error instanceof Error ? error.message : String(error),
        authInfo: {
            userId: authUser?.uid || null,
            email: authUser?.email || null,
            emailVerified: authUser?.emailVerified ?? null,
            isAnonymous: authUser?.isAnonymous ?? null,
            tenantId: authUser?.tenantId || null,
            providerInfo: (authUser?.providerData || []).map((p) => ({
                providerId: p.providerId || null,
                email: p.email || null,
            })),
        },
        operationType,
        path: path || null,
    };
    const msg = JSON.stringify(errInfo);
    console.error('Firestore Error:', msg);
    _status.error = errInfo.error;
    if (error && /quota exceeded/i.test(errInfo.error)) {
        _status.error = 'Quota exceeded';
        if (typeof window.showToast === 'function') {
            window.showToast('تم تجاوز الحصة اليومية لقاعدة البيانات. يتم التصفير يومياً.', 'error');
        }
    }
    if (rethrow) throw new Error(msg);
    return errInfo;
}

/* ── Helpers & Sanitizers ── */
function sanitizeDocId(raw, prefix = 'doc') {
    const clean = String(raw ?? '')
        .trim()
        .replace(/[^a-zA-Z0-9_\-]/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 120);
    if (clean && /^[a-zA-Z0-9_\-]+$/.test(clean)) return clean;
    const rnd = (typeof crypto !== 'undefined' && crypto.randomUUID)
        ? crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)
        : Math.random().toString(36).slice(2, 12);
    return `${prefix}_${Date.now()}_${rnd}`;
}

function clampStr(val, maxLen) {
    if (val === null || val === undefined) return '';
    return String(val).slice(0, maxLen);
}

function toFiniteNum(val) {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
}

function clampNum(val, min = 0, max = 100000000, fallback = 0) {
    const n = toFiniteNum(val);
    if (n === null) return fallback;
    return Math.min(max, Math.max(min, n));
}

function toIsoString(tsLike, fallback = '') {
    if (!tsLike) return fallback;
    if (typeof tsLike.toDate === 'function') {
        try { return tsLike.toDate().toISOString(); } catch { return fallback; }
    }
    if (typeof tsLike === 'object' && typeof tsLike.seconds === 'number') {
        return new Date(tsLike.seconds * 1000).toISOString();
    }
    if (typeof tsLike === 'number' && Number.isFinite(tsLike)) {
        return new Date(tsLike).toISOString();
    }
    if (typeof tsLike === 'string') {
        const d = new Date(tsLike);
        return Number.isNaN(d.getTime()) ? fallback : d.toISOString();
    }
    return fallback;
}

function toMillis(tsLike) {
    if (!tsLike) return 0;
    if (typeof tsLike.toMillis === 'function') {
        try { return tsLike.toMillis(); } catch { return 0; }
    }
    if (typeof tsLike === 'object' && typeof tsLike.seconds === 'number') {
        return tsLike.seconds * 1000 + Math.floor((tsLike.nanoseconds || 0) / 1e6);
    }
    if (typeof tsLike === 'number' && Number.isFinite(tsLike)) return tsLike;
    if (typeof tsLike === 'string') {
        const d = new Date(tsLike);
        return Number.isNaN(d.getTime()) ? 0 : d.getTime();
    }
    return 0;
}

function stripUndefined(obj) {
    if (Array.isArray(obj)) return obj.map(stripUndefined);
    if (obj && typeof obj === 'object') {
        // Preserve Firestore FieldValue sentinels (e.g. serverTimestamp)
        const proto = Object.getPrototypeOf(obj);
        if (proto !== Object.prototype && proto !== null) return obj;
        const out = {};
        for (const [k, v] of Object.entries(obj)) {
            if (v !== undefined) out[k] = stripUndefined(v);
        }
        return out;
    }
    return obj;
}

/* ── Pricing Payload Parsing (Legacy Array + Modern Object) ── */
function parseModelPayload(rawStr, fallbackCats) {
    let unitSystem = 'package';
    let sizes = [...DEFAULT_SIZES];
    let categories = [];

    let parsed = null;
    if (typeof rawStr === 'string' && rawStr.trim()) {
        try { parsed = JSON.parse(rawStr); } catch { parsed = null; }
    } else if (rawStr && typeof rawStr === 'object') {
        parsed = rawStr;
    }

    if (Array.isArray(parsed)) {
        categories = parsed;
    } else if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.categories)) categories = parsed.categories;
        if (Array.isArray(parsed.sizes) && parsed.sizes.length > 0) {
            sizes = parsed.sizes.map((s) => parseInt(s, 10)).filter((n) => Number.isFinite(n));
        }
        if (parsed.unitSystem === 'piece' || parsed.unitSystem === 'package') {
            unitSystem = parsed.unitSystem;
        }
    } else if (Array.isArray(fallbackCats)) {
        categories = fallbackCats;
    }

    const cleanCats = (categories || []).slice(0, 40).map((cat) => ({
        name: clampStr(cat?.name || '', 80),
        prices: (Array.isArray(cat?.prices) ? cat.prices : []).slice(0, 60).map((pr) => ({
            size: parseInt(pr?.size, 10) || 0,
            price: Number.isFinite(Number(pr?.price)) ? Number(pr.price) : 0,
        })),
    }));

    if (sizes.length === 0) {
        const sizeSet = new Set();
        cleanCats.forEach((c) => c.prices.forEach((p) => { if (p.size > 0) sizeSet.add(p.size); }));
        sizes = sizeSet.size > 0 ? Array.from(sizeSet).sort((a, b) => a - b) : [...DEFAULT_SIZES];
    }

    const cleanSizes = sizes
        .map((s) => Math.trunc(Number(s)))
        .filter((n) => Number.isFinite(n))
        .slice(0, 60);
    return { unitSystem, sizes: cleanSizes.length ? cleanSizes : [...DEFAULT_SIZES], categories: cleanCats };
}

function serializeWebModelPayload(categories, sizes, unitSystem) {
    return JSON.stringify({
        sizes: Array.isArray(sizes) && sizes.length > 0 ? sizes : DEFAULT_SIZES,
        categories: Array.isArray(categories) ? categories : [],
        unitSystem: unitSystem === 'piece' ? 'piece' : 'package',
    });
}

/* ── Android ↔ Web Entity Mappers ── */
function firestoreToPricingVersion(id, d) {
    const unitSystem = d.unitSystem === 'piece' ? 'piece' : 'package';
    const sizes = Array.isArray(d.sizes) && d.sizes.length > 0 ? d.sizes : [...DEFAULT_SIZES];
    const categories = Array.isArray(d.categories) ? d.categories : [];
    const archived = Boolean(d.archived);
    const out = {
        __backendId: id,
        pricingModelName: String(d.pricingModelName || ''),
        pricingModelData: serializeWebModelPayload(categories, sizes, unitSystem),
        unitSystem,
        sizes,
        categories,
        archived,
        isDeleted: archived,
        createdAt: toIsoString(d.createdAt, new Date().toISOString()),
        updatedAt: toIsoString(d.updatedAt, new Date().toISOString()),
    };
    if (d.exportTag !== undefined) out.exportTag = d.exportTag;
    if (d.exportName !== undefined) out.exportName = d.exportName;
    if (d.exportDateLabel !== undefined) out.exportDateLabel = d.exportDateLabel;
    if (d.exportFontSize !== undefined) out.exportFontSize = d.exportFontSize;
    if (d.exportHeaderMode !== undefined) out.exportHeaderMode = d.exportHeaderMode;
    return out;
}

function webModelToFirestore(uid, item, { isCreate = false } = {}) {
    const parsed = parseModelPayload(item.pricingModelData, item.categories || item.data);
    const unitSystem = item.unitSystem === 'piece' || item.unitSystem === 'package'
        ? item.unitSystem
        : parsed.unitSystem;
    const archived = Boolean(item.archived ?? item.isDeleted ?? false);
    const payload = {
        userId: uid,
        pricingModelName: clampStr(item.pricingModelName || 'نموذج', 120) || 'نموذج',
        unitSystem,
        sizes: parsed.sizes.length ? parsed.sizes : [...DEFAULT_SIZES],
        categories: parsed.categories,
        archived,
        updatedAt: serverTimestamp(),
    };
    if (isCreate) payload.createdAt = serverTimestamp();
    if (item.exportTag !== undefined && item.exportTag !== null) payload.exportTag = clampStr(item.exportTag, 80);
    if (item.exportName !== undefined && item.exportName !== null) payload.exportName = clampStr(item.exportName, 80);
    if (item.exportDateLabel !== undefined && item.exportDateLabel !== null) payload.exportDateLabel = clampStr(item.exportDateLabel, 40);
    if (item.exportFontSize !== undefined && item.exportFontSize !== null && String(item.exportFontSize).trim() !== '') {
        payload.exportFontSize = clampStr(item.exportFontSize, 16);
    }
    if (item.exportHeaderMode === 'auto' || item.exportHeaderMode === 'three-zone' || item.exportHeaderMode === 'two-zone') {
        payload.exportHeaderMode = item.exportHeaderMode;
    }
    return stripUndefined(payload);
}

function normalizeBillItemToFirestore(item, allModels, fallbackId, fallbackName) {
    // Handles both compact web items ({ n, c, s, q, p, mid, mn }) and expanded items
    const isExpanded = item && item.category !== undefined;
    const isCustom = isExpanded
        ? Boolean(item.isCustom)
        : (item?.c === undefined || item?.c === null);
    const sizeNum = parseInt(isExpanded ? (item.size === '—' ? -1 : item.size) : item?.s, 10);
    const qty = Number(isExpanded ? item.quantity : item?.q);
    const price = Number(isExpanded ? item.unitPrice : item?.p);
    const safeQty = Number.isFinite(qty) ? qty : 0;
    const safePrice = Number.isFinite(price) ? price : 0;
    const total = Number.isFinite(Number(item?.total)) ? Number(item.total) : safeQty * safePrice;

    let catName = isExpanded ? String(item.category || '') : String(item?.n || '');
    const srcId = isCustom ? '' : String(item?.sourceModelId || item?.mid || fallbackId || '');
    const srcName = isCustom ? '' : String(item?.sourceModelName || item?.mn || fallbackName || '');
    let catIdx = !isCustom && !isExpanded && Number.isFinite(Number(item?.c)) ? Number(item.c) : null;

    if (!isCustom && allModels && allModels.length) {
        const m = (srcId && allModels.find((x) => x.__backendId === srcId))
            || (srcName && allModels.find((x) => x.pricingModelName === srcName))
            || null;
        if (m && Array.isArray(m.categories)) {
            if (!catName && catIdx !== null && m.categories[catIdx]) catName = m.categories[catIdx].name || '';
            if (catIdx === null && catName) {
                const found = m.categories.findIndex((c) => c.name === catName);
                catIdx = found >= 0 ? found : 0;
            }
        }
    }

    const out = {
        category: clampStr(catName || (isCustom ? 'بند مخصص' : 'غير معروف'), 120),
        size: Number.isFinite(sizeNum) ? sizeNum : -1,
        quantity: safeQty,
        unitPrice: safePrice, // Allows negative discount prices
        total,
        isCustom,
    };
    if (!isCustom && catIdx !== null) out.categoryIndex = catIdx;
    if (!isCustom && srcId) out.sourceModelId = clampStr(srcId, 128);
    if (!isCustom && srcName) out.sourceModelName = clampStr(srcName, 120);
    return out;
}

function firestoreBillItemToCompactWeb(item) {
    // Converts either Android item maps or compact legacy items to web compact format
    const isAndroidShape = item && (item.category !== undefined || item.unitPrice !== undefined || item.isCustom !== undefined);
    if (!isAndroidShape) {
        const compact = {
            n: String(item?.n || ''),
            s: Number.isFinite(Number(item?.s)) ? Number(item.s) : -1,
            q: Number.isFinite(Number(item?.q)) ? Number(item.q) : 0,
            p: Number.isFinite(Number(item?.p)) ? Number(item.p) : 0,
        };
        if (item?.c !== undefined && item?.c !== null) compact.c = Number(item.c);
        if (item?.mid) compact.mid = String(item.mid);
        if (item?.mn) compact.mn = String(item.mn);
        return compact;
    }
    const isCustom = Boolean(item.isCustom);
    const out = {
        n: String(item.category || ''),
        s: Number.isFinite(Number(item.size)) ? Number(item.size) : -1,
        q: Number.isFinite(Number(item.quantity)) ? Number(item.quantity) : 0,
        p: Number.isFinite(Number(item.unitPrice)) ? Number(item.unitPrice) : 0,
    };
    if (!isCustom) {
        out.c = Number.isFinite(Number(item.categoryIndex)) ? Number(item.categoryIndex) : 0;
        if (item.sourceModelId) out.mid = String(item.sourceModelId);
        if (item.sourceModelName) out.mn = String(item.sourceModelName);
    }
    return out;
}

function firestoreToBillWeb(id, d) {
    const rawItems = Array.isArray(d.items) ? d.items : (Array.isArray(d.bi) ? d.bi : []);
    const compactItems = rawItems.map(firestoreBillItemToCompactWeb);
    const computedTotal = compactItems.reduce((sum, it) => sum + (Number(it.q) || 0) * (Number(it.p) || 0), 0);
    const bt = toFiniteNum(d.billTotal) ?? toFiniteNum(d.bt) ?? computedTotal;
    const rawDateMs = toFiniteNum(d.billDateMillis);
    const dateMs = rawDateMs !== null ? rawDateMs : toMillis(d.bd || d.billDate || d.createdAt);
    const unitSystem = d.unitSystem === 'piece' ? 'piece' : 'package';
    const displayUnitSystem = d.displayUnitSystem === 'piece' || d.displayUnitSystem === 'package'
        ? d.displayUnitSystem
        : unitSystem;
    return {
        __backendId: id,
        type: 'bill',
        bn: String(d.billNumber || d.bn || ''),
        bd: dateMs > 0 ? new Date(dateMs).toISOString() : '',
        mn: String(d.modelName || d.mn || ''),
        mi: String(d.modelId || d.mi || ''),
        bc: String(d.clientName || d.bc || ''),
        bi: compactItems,
        bt,
        unitSystem,
        displayUnitSystem,
        createdAt: toIsoString(d.createdAt, ''),
        updatedAt: toIsoString(d.updatedAt, ''),
    };
}

function webBillToFirestore(uid, item, allModels, { isCreate = false, isLegacyImport = false } = {}) {
    const bn = clampStr(item.bn || item.billNumber || `INV-${Date.now()}`, 80);
    const rawDate = item.bd || item.billDate || item.createdAt;
    const rawDateMs = toFiniteNum(item.billDateMillis);
    const dateMs = rawDateMs !== null
        ? Math.max(0, rawDateMs)
        : Math.max(0, toMillis(rawDate) || Date.now());
    const modelId = clampStr(item.mi ?? item.billModelId ?? item.modelId ?? '', 128);
    const modelName = clampStr(item.mn ?? item.billModelName ?? item.modelName ?? '', 120);
    const clientName = clampStr(item.bc ?? item.billClientName ?? item.clientName ?? '', 120);
    const rawItems = Array.isArray(item.bi) ? item.bi
        : (Array.isArray(item.items) ? item.items : (Array.isArray(item.billItems) ? item.billItems : []));
    const items = rawItems.slice(0, 300).map((it) => normalizeBillItemToFirestore(it, allModels, modelId, modelName));
    const sumTotal = items.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0), 0);
    // CRITICAL for legacy JSON backups: trust compact `bt` over stale legacy `billTotal`!
    const btNum = toFiniteNum(item.bt);
    const billTotalNum = toFiniteNum(item.billTotal);
    const canonicalTotal = isLegacyImport
        ? (btNum ?? sumTotal)
        : (btNum ?? billTotalNum ?? sumTotal);
    const unitSystem = item.unitSystem === 'piece' ? 'piece' : 'package';
    const displayUnitSystem = item.displayUnitSystem === 'piece' || item.displayUnitSystem === 'package'
        ? item.displayUnitSystem
        : unitSystem;

    const payload = {
        userId: uid,
        billNumber: bn,
        billDateMillis: dateMs,
        clientName,
        modelId,
        modelName,
        unitSystem,
        displayUnitSystem,
        items,
        billTotal: clampNum(canonicalTotal, 0, 100000000, Math.max(0, sumTotal)),
        updatedAt: serverTimestamp(),
    };
    if (isCreate) payload.createdAt = serverTimestamp();
    return stripUndefined(payload);
}

function firestoreToCustomerWeb(id, d) {
    return {
        __backendId: id,
        type: 'customer',
        name: String(d.name || ''),
        phone: String(d.phone || ''),
        address: String(d.address || ''),
        notes: String(d.notes || ''),
        defaultModelId: String(d.defaultModelId || ''),
        defaultModelName: String(d.defaultModelName || ''),
        defaultUnitSystem: d.defaultUnitSystem === 'piece' || d.defaultUnitSystem === 'package' ? d.defaultUnitSystem : '',
        createdAt: toIsoString(d.createdAt, ''),
        updatedAt: toIsoString(d.updatedAt, ''),
    };
}

function webCustomerToFirestore(uid, item, { isCreate = false } = {}) {
    const unit = item.defaultUnitSystem === 'piece' || item.defaultUnitSystem === 'package' ? item.defaultUnitSystem : '';
    const payload = {
        userId: uid,
        name: clampStr(item.name || 'عميل', 120) || 'عميل',
        phone: clampStr(item.phone || '', 40),
        address: clampStr(item.address || '', 200),
        notes: clampStr(item.notes || '', 500),
        defaultModelId: clampStr(item.defaultModelId || '', 128),
        defaultModelName: clampStr(item.defaultModelName || '', 120),
        defaultUnitSystem: unit,
        updatedAt: serverTimestamp(),
    };
    if (isCreate) payload.createdAt = serverTimestamp();
    return stripUndefined(payload);
}

function firestoreToSettingsWeb(id, d) {
    return {
        __backendId: id,
        type: 'settings',
        companyName: String(d.companyName || 'الذهب الأبيض'),
        companyPhone: String(d.companyPhone || ''),
        companyAddress: String(d.companyAddress || ''),
        companyFooter: String(d.companyFooter || ''),
        companyLogo: d.companyLogoBase64 || d.companyLogo || null,
        pngQuality: d.pngQuality || 'high',
        modelThemes: d.modelThemes || null,
        createdAt: toIsoString(d.createdAt, ''),
        updatedAt: toIsoString(d.updatedAt, ''),
    };
}

function webSettingsToFirestore(uid, item, { isCreate = false } = {}) {
    const logo = item.companyLogoBase64 || item.companyLogo || '';
    const safeLogo = typeof logo === 'string' && logo.length <= MAX_LOGO_CHARS ? logo : '';
    const pngQuality = ['standard', 'high', 'ultra'].includes(item.pngQuality) ? item.pngQuality : 'high';
    const payload = {
        userId: uid,
        companyName: clampStr(item.companyName || 'الذهب الأبيض', 120) || 'الذهب الأبيض',
        companyPhone: clampStr(item.companyPhone || '', 60),
        companyAddress: clampStr(item.companyAddress || '', 240),
        companyFooter: clampStr(item.companyFooter || '', 300),
        companyLogoBase64: safeLogo,
        pngQuality,
        updatedAt: serverTimestamp(),
    };
    if (item.modelThemes && typeof item.modelThemes === 'object') {
        const trimmedThemes = {};
        Object.keys(item.modelThemes).slice(0, 20).forEach((k) => {
            trimmedThemes[k] = item.modelThemes[k];
        });
        payload.modelThemes = trimmedThemes;
    }
    if (isCreate) payload.createdAt = serverTimestamp();
    return stripUndefined(payload);
}

function firestoreToProfileWeb(type, id, d) {
    const out = {
        ...d,
        __backendId: id,
        type,
        createdAt: toIsoString(d.createdAt, ''),
        updatedAt: toIsoString(d.updatedAt, ''),
    };
    if (type === 'costingEntry' && !out.dayKey) {
        const idMatch = /^cost-(\d{4}-\d{2}-\d{2})$/.exec(String(id || ''));
        if (idMatch) {
            out.dayKey = idMatch[1];
        } else if (toFiniteNum(d.entryDateMillis) !== null) {
            out.dayKey = new Date(Number(d.entryDateMillis)).toISOString().slice(0, 10);
        }
    }
    return out;
}

function webProfileToFirestore(uid, item, { isCreate = false } = {}) {
    const isFab = item.type === 'fabricProfile';
    const pts = Array.isArray(item.effectivePoints) ? item.effectivePoints.slice(0, 60) : [];
    const base = isFab
        ? {
            userId: uid,
            name: clampStr(item.name || 'مصنع قماش', 120) || 'مصنع قماش',
            rawInputMode: item.rawInputMode === 'direct_egp' ? 'direct_egp' : 'usd_formula',
            yarnPriceUsd: clampNum(item.yarnPriceUsd, 0, 100000, 0),
            weavingCostEgp: clampNum(item.weavingCostEgp, 0, 1000000, 0),
            directRawPriceEgp: clampNum(item.directRawPriceEgp, 0, 1000000, 0),
            weightLossPercent: clampNum(item.weightLossPercent, 0, 99, 0),
            lossCalcMode: item.lossCalcMode === 'markup' ? 'markup' : 'yield_loss',
            dyeingCostPerKg: clampNum(item.dyeingCostPerKg, 0, 1000000, 0),
            stageTwoPercent: clampNum(item.stageTwoPercent, 0, 99, 0),
            stageTwoFixedEgp: clampNum(item.stageTwoFixedEgp, 0, 1000000, 0),
            stageTwoCalcMode: item.stageTwoCalcMode === 'markup' ? 'markup' : 'yield_loss',
            defaultProfile: Boolean(item.defaultProfile),
            effectivePoints: pts,
            updatedAt: serverTimestamp(),
        }
        : {
            userId: uid,
            name: clampStr(item.name || 'ملف خياطة', 120) || 'ملف خياطة',
            cuttingLossPercent: clampNum(item.cuttingLossPercent, 0, 99, 0),
            cuttingCalcMode: item.cuttingCalcMode === 'markup' ? 'markup' : 'yield_loss',
            sewingCostPerKg: clampNum(item.sewingCostPerKg, 0, 1000000, 0),
            traderMarginMode: item.traderMarginMode === 'percent' ? 'percent' : 'fixed',
            traderMarginValue: clampNum(item.traderMarginValue, 0, 1000000, 0),
            defaultProfile: Boolean(item.defaultProfile),
            effectivePoints: pts,
            updatedAt: serverTimestamp(),
        };
    if (isCreate) base.createdAt = serverTimestamp();
    return stripUndefined(base);
}

function webCostingToFirestore(uid, item, { isCreate = false } = {}) {
    const dayKeyMatch = /^\d{4}-\d{2}-\d{2}$/.test(String(item.dayKey || '')) ? String(item.dayKey) : '';
    const parsedDayMs = dayKeyMatch ? Date.parse(`${dayKeyMatch}T12:00:00.000Z`) : 0;
    const rawEntryMs = toFiniteNum(item.entryDateMillis);
    const entryMs = rawEntryMs !== null
        ? Math.max(0, rawEntryMs)
        : Math.max(0, parsedDayMs || toMillis(item.createdAt) || Date.now());
    const payload = {
        userId: uid,
        entryDateMillis: entryMs,
        dateLabel: clampStr(item.dateLabel || dayKeyMatch || '—', 40) || '—',
        usdRateUsed: clampNum(item.usdRateUsed, 0, 1000000, 0),
        fabricProfileId: clampStr(item.fabricProfileId || '', 128),
        fabricProfileName: clampStr(item.fabricProfileName || '', 120),
        sewingProfileId: clampStr(item.sewingProfileId || '', 128),
        sewingProfileName: clampStr(item.sewingProfileName || '', 120),
        rawFabricPrice: clampNum(item.rawFabricPrice, 0, 1000000, 0),
        afterDyeingStage1Price: clampNum(item.afterDyeingStage1Price, 0, 1000000, 0),
        afterDyeingPrice: clampNum(item.afterDyeingPrice, 0, 1000000, 0),
        afterCuttingPrice: clampNum(item.afterCuttingPrice, 0, 1000000, 0),
        finishedGarmentPrice: clampNum(item.finishedGarmentPrice, 0, 1000000, 0),
        traderSellingPrice: clampNum(item.traderSellingPrice, 0, 1000000, 0),
        notes: clampStr(item.notes || '', 300),
        updatedAt: serverTimestamp(),
    };
    if (isCreate) payload.createdAt = serverTimestamp();
    return stripUndefined(payload);
}

/* ── Unified Array Builder (Exact Shape Expected by Web UI) ── */
function buildUnifiedArrayFromCache() {
    const out = [];
    // Settings
    for (const [id, d] of _cache.settings.entries()) {
        out.push(firestoreToSettingsWeb(id, d));
    }
    // Pricing Models (grouped by pricingModelName, matching legacy Web view contract)
    const groups = new Map();
    const allModels = [
        ...Array.from(_cache.pricingModelsActive.entries()),
        ...Array.from(_cache.pricingModelsArchived.entries()),
    ];
    for (const [id, d] of allModels) {
        const version = firestoreToPricingVersion(id, d);
        const name = version.pricingModelName || 'بدون اسم';
        if (!groups.has(name)) {
            groups.set(name, { type: 'pricingModel', pricingModelName: name, data: [] });
        }
        groups.get(name).data.push(version);
    }
    for (const group of groups.values()) {
        group.data.sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
        out.push(group);
    }
    // Bills
    for (const [id, d] of _cache.bills.entries()) {
        out.push(firestoreToBillWeb(id, d));
    }
    // Customers
    for (const [id, d] of _cache.customers.entries()) {
        out.push(firestoreToCustomerWeb(id, d));
    }
    // Extended Android collections (Costing Profiles & Manual Overrides)
    for (const [id, d] of _cache.fabricProfiles.entries()) {
        out.push(firestoreToProfileWeb('fabricProfile', id, d));
    }
    for (const [id, d] of _cache.sewingProfiles.entries()) {
        out.push(firestoreToProfileWeb('sewingProfile', id, d));
    }
    for (const [id, d] of _cache.costingEntries.entries()) {
        out.push(firestoreToProfileWeb('costingEntry', id, d));
    }
    return out;
}

function getAllCachedModelStubs() {
    const list = [];
    for (const [id, d] of _cache.pricingModelsActive.entries()) {
        list.push({ __backendId: id, ...d });
    }
    for (const [id, d] of _cache.pricingModelsArchived.entries()) {
        list.push({ __backendId: id, ...d });
    }
    return list;
}

function schedulePushToUi() {
    if (_pushTimer) return;
    _pushTimer = setTimeout(() => {
        _pushTimer = null;
        if (_dataHandlerRef && typeof _dataHandlerRef.onDataChanged === 'function') {
            try {
                _dataHandlerRef.onDataChanged(buildUnifiedArrayFromCache());
            } catch (err) {
                console.error('[WGFirebase] UI sync error:', err);
            }
        }
    }, 0);
}

/* ── Firebase Initialization ── */
function resolveFirebaseConfig() {
    const injected = typeof window !== 'undefined' ? window.__WG_FIREBASE_CONFIG__ : null;
    if (injected && typeof injected === 'object' && injected.apiKey && injected.projectId) {
        return { ...DEFAULT_FIREBASE_CONFIG, ...injected };
    }
    return { ...DEFAULT_FIREBASE_CONFIG };
}

async function ensureInitialized() {
    if (_initPromise) return _initPromise;
    _initPromise = (async () => {
        try {
            const cfg = resolveFirebaseConfig();
            _config = cfg;
            _status.projectId = cfg.projectId || '';
            _status.dbId = cfg.firestoreDatabaseId || '(default)';

            _app = getApps().length ? getApp() : initializeApp({
                apiKey: cfg.apiKey,
                authDomain: cfg.authDomain,
                projectId: cfg.projectId,
                storageBucket: cfg.storageBucket,
                messagingSenderId: cfg.messagingSenderId,
                appId: cfg.appId,
            });

        _auth = getAuth(_app);
        _googleProvider = new GoogleAuthProvider();
        _googleProvider.setCustomParameters({ prompt: 'select_account' });

        // Strictly live online-only Firestore (memoryLocalCache — NO IndexedDB offline cache).
        try {
            _db = initializeFirestore(_app, {
                localCache: memoryLocalCache(),
                experimentalAutoDetectLongPolling: true,
            }, cfg.firestoreDatabaseId);
        } catch (initErr) {
            console.warn('[WGFirebase] initializeFirestore fallback:', initErr);
            _db = getFirestore(_app, cfg.firestoreDatabaseId);
        }

        _status.ready = true;
        _status.online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
        testConnection().catch(() => {});
        if (typeof window !== 'undefined' && !window.__wgOnlineListenerAttached) {
            window.__wgOnlineListenerAttached = true;
            window.addEventListener('online', () => {
                _status.online = true;
                _status.error = '';
                if (_db) testConnection().catch(() => {});
                if (_currentUid && _unsubscribers.length === 0) attachLiveListeners(_currentUid);
                if (typeof window.render === 'function' && window.appState?.storageMode === 'firestore') window.render();
            });
            window.addEventListener('offline', () => {
                _status.online = false;
                _status.connected = false;
                _status.error = 'يتطلب الاتصال بالإنترنت — الوضع المباشر فقط';
                if (typeof window.render === 'function' && window.appState?.storageMode === 'firestore') window.render();
            });
        }

        // Listen for auth state restoration
        onAuthStateChanged(_auth, (user) => {
            _status.authReady = true;
            if (user) {
                // Only auto-restore into Firebase when user is not explicitly working inside Local Mode
                if (window.appState?.storageMode === 'local' && window.wgUi?.isLocalMode) return;
                handleAuthenticatedUser(user);
            } else if (_currentUid) {
                detachListeners();
                _currentUid = null;
                _status.uid = '';
                _status.connected = false;
            }
        });
        } catch (err) {
            _initPromise = null;
            throw err;
        }
    })();
    return _initPromise;
}

function isOfflineReachabilityError(error) {
    if (!error) return false;
    const msg = error instanceof Error ? error.message : String(error);
    const code = typeof error === 'object' ? String(error.code || '') : '';
    return code === 'unavailable' || msg.includes('the client is offline');
}

function hasValidFirebaseConfig(cfg) {
    return Boolean(
        cfg &&
        cfg.apiKey &&
        cfg.projectId &&
        cfg.projectId !== 'remixed-project-id' &&
        cfg.firestoreDatabaseId
    );
}

async function testConnection() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        _status.error = 'offline';
        return;
    }

    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            await getDocFromServer(doc(_db, 'test', 'connection'));
            _status.error = '';
            return;
        } catch (error) {
            const code = typeof error === 'object' && error ? String(error.code || '') : '';
            // permission-denied on default-deny test doc confirms server reachability
            if (code === 'permission-denied') {
                _status.error = '';
                return;
            }
            if (isOfflineReachabilityError(error)) {
                if (attempt === 0) {
                    // Allow experimentalAutoDetectLongPolling time to fall back from WebChannel
                    await new Promise((resolve) => setTimeout(resolve, 1500));
                    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                        _status.error = 'offline';
                        return;
                    }
                    continue;
                }
                const errMsg = error instanceof Error ? error.message : String(error);
                _status.error = errMsg;
                if (!hasValidFirebaseConfig(_config)) {
                    console.error('Please check your Firebase configuration.');
                } else {
                    console.warn('[WGFirebase] Firestore server currently unreachable (offline mode active):', errMsg);
                }
                return;
            }
            return;
        }
    }
}

/* ── Real-Time Listeners (Strictly Owner-Scoped) ── */
function clearCaches() {
    Object.values(_cache).forEach((m) => m.clear());
    _archivedLoaded = false;
    _status.archivedLoaded = false;
}

function detachListeners() {
    while (_unsubscribers.length > 0) {
        const unsub = _unsubscribers.pop();
        try { unsub(); } catch { /* ignore */ }
    }
}

function handleSnapshotMeta(snap) {
    _status.online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    _status.connected = _status.online && !snap.metadata?.fromCache;
    _status.hasPendingWrites = Boolean(snap.metadata?.hasPendingWrites);
    if (!snap.metadata?.fromCache) {
        _status.lastSyncedAt = new Date().toISOString();
        _status.error = '';
    }
}

function attachLiveListeners(uid) {
    detachListeners();
    clearCaches();

    const base = `users/${uid}`;
    const subscribe = (label, q, map, path) => {
        const unsub = onSnapshot(q, (snap) => {
            handleSnapshotMeta(snap);
            map.clear();
            snap.forEach((docSnap) => {
                map.set(docSnap.id, docSnap.data());
            });
            schedulePushToUi();
        }, (err) => {
            handleFirestoreError(err, OperationType.LIST, path, { rethrow: false });
        });
        _unsubscribers.push(unsub);
        return label;
    };

    // Startup: Active pricing models ONLY (archived lazy-loaded on demand — matches Android!)
    subscribe(
        'activeModels',
        query(collection(_db, base, 'pricingModels'), where('archived', '==', false), limit(200)),
        _cache.pricingModelsActive,
        `${base}/pricingModels`
    );
    subscribe('bills', query(collection(_db, base, 'bills'), limit(500)), _cache.bills, `${base}/bills`);
    subscribe('customers', query(collection(_db, base, 'customers'), limit(500)), _cache.customers, `${base}/customers`);
    subscribe('settings', query(collection(_db, base, 'settings'), limit(10)), _cache.settings, `${base}/settings`);
    subscribe('fabricProfiles', query(collection(_db, base, 'fabricProfiles'), limit(100)), _cache.fabricProfiles, `${base}/fabricProfiles`);
    subscribe('sewingProfiles', query(collection(_db, base, 'sewingProfiles'), limit(100)), _cache.sewingProfiles, `${base}/sewingProfiles`);
    subscribe('costingEntries', query(collection(_db, base, 'costingEntries'), limit(500)), _cache.costingEntries, `${base}/costingEntries`);
}

async function loadArchivedModels({ force = false } = {}) {
    if (!_currentUid || !_db) return [];
    if (_archivedLoaded && !force) return Array.from(_cache.pricingModelsArchived.entries()).map(([id, d]) => firestoreToPricingVersion(id, d));
    if (_archivedLoading) return [];
    _archivedLoading = true;
    const path = `users/${_currentUid}/pricingModels`;
    try {
        const q = query(collection(_db, path), where('archived', '==', true), limit(500));
        const snap = await getDocs(q);
        _cache.pricingModelsArchived.clear();
        snap.forEach((docSnap) => {
            _cache.pricingModelsArchived.set(docSnap.id, docSnap.data());
        });
        _archivedLoaded = true;
        _status.archivedLoaded = true;
        schedulePushToUi();
        return Array.from(_cache.pricingModelsArchived.entries()).map(([id, d]) => firestoreToPricingVersion(id, d));
    } catch (err) {
        handleFirestoreError(err, OperationType.LIST, path, { rethrow: false });
        return [];
    } finally {
        _archivedLoading = false;
    }
}

/* ── Full Unified Read (for One-Way Backup / Bulk Update / Raw Patches) ── */
async function fetchFullUnifiedRaw() {
    if (!_currentUid || !_db) return [];
    const base = `users/${_currentUid}`;
    const cols = [
        ['pricingModels', 500],
        ['bills', 1000],
        ['customers', 1000],
        ['settings', 20],
        ['fabricProfiles', 100],
        ['sewingProfiles', 100],
        ['costingEntries', 1000],
    ];
    try {
        const snaps = await Promise.all(
            cols.map(([c, max]) => getDocs(query(collection(_db, base, c), limit(max))))
        );
        // Update caches cleanly so archived models are included in backups & UI
        _cache.pricingModelsActive.clear();
        _cache.pricingModelsArchived.clear();
        snaps[0].forEach((ds) => {
            const data = ds.data();
            if (data.archived) _cache.pricingModelsArchived.set(ds.id, data);
            else _cache.pricingModelsActive.set(ds.id, data);
        });
        _archivedLoaded = true;
        _status.archivedLoaded = true;

        const mapTargets = [
            null,
            _cache.bills,
            _cache.customers,
            _cache.settings,
            _cache.fabricProfiles,
            _cache.sewingProfiles,
            _cache.costingEntries,
        ];
        for (let i = 1; i < cols.length; i++) {
            mapTargets[i].clear();
            snaps[i].forEach((ds) => mapTargets[i].set(ds.id, ds.data()));
        }
        return buildUnifiedArrayFromCache();
    } catch (err) {
        handleFirestoreError(err, OperationType.LIST, base);
        return [];
    }
}

/* ── Chunked Batch Commit Helper ── */
async function commitBatchedOps(ops) {
    for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
        const slice = ops.slice(i, i + BATCH_CHUNK_SIZE);
        const batch = writeBatch(_db);
        slice.forEach((op) => {
            if (op.type === 'set') batch.set(op.ref, op.data, op.options || {});
            else if (op.type === 'update') batch.update(op.ref, op.data);
            else if (op.type === 'delete') batch.delete(op.ref);
        });
        await batch.commit();
    }
}

/* ── Firestore Data SDK Adapter (Drop-in replacement for Drive dataSdk) ── */
function createFirestoreDataSdk(uid) {
    const base = `users/${uid}`;

    return {
        init: async (handler) => {
            _dataHandlerRef = handler;
            window._dataHandler = handler;
            attachLiveListeners(uid);
            return { isOk: true };
        },
        create: async (item) => {
            try {
                const rawId = item.__backendId || `${item.type || 'doc'}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
                const docId = sanitizeDocId(rawId, item.type || 'doc');
                let sub = '';
                let data = null;
                if (item.type === 'pricingModel') {
                    sub = 'pricingModels';
                    data = webModelToFirestore(uid, item, { isCreate: true });
                } else if (item.type === 'bill') {
                    sub = 'bills';
                    data = webBillToFirestore(uid, item, getAllCachedModelStubs(), { isCreate: true });
                } else if (item.type === 'customer') {
                    sub = 'customers';
                    data = webCustomerToFirestore(uid, item, { isCreate: true });
                } else if (item.type === 'settings') {
                    sub = 'settings';
                    data = webSettingsToFirestore(uid, item, { isCreate: true });
                } else if (item.type === 'fabricProfile' || item.type === 'sewingProfile') {
                    sub = item.type === 'fabricProfile' ? 'fabricProfiles' : 'sewingProfiles';
                    data = webProfileToFirestore(uid, item, { isCreate: true });
                } else if (item.type === 'costingEntry') {
                    sub = 'costingEntries';
                    data = webCostingToFirestore(uid, item, { isCreate: true });
                } else {
                    return { isOk: false, error: 'Unsupported entity type: ' + item.type };
                }
                await setDoc(doc(_db, base, sub, docId), data);
                return { isOk: true, id: docId };
            } catch (err) {
                handleFirestoreError(err, OperationType.CREATE, `${base}/${item.type || 'unknown'}`, { rethrow: false });
                return { isOk: false, error: err?.message || String(err) };
            }
        },
        update: async (item) => {
            try {
                const docId = sanitizeDocId(item.__backendId, item.type || 'doc');
                let sub = '';
                let data = null;
                if (item.type === 'pricingModel') {
                    sub = 'pricingModels';
                    data = webModelToFirestore(uid, item, { isCreate: false });
                } else if (item.type === 'bill') {
                    sub = 'bills';
                    data = webBillToFirestore(uid, item, getAllCachedModelStubs(), { isCreate: false });
                } else if (item.type === 'customer') {
                    sub = 'customers';
                    data = webCustomerToFirestore(uid, item, { isCreate: false });
                } else if (item.type === 'settings') {
                    sub = 'settings';
                    data = webSettingsToFirestore(uid, item, { isCreate: false });
                } else if (item.type === 'fabricProfile' || item.type === 'sewingProfile') {
                    sub = item.type === 'fabricProfile' ? 'fabricProfiles' : 'sewingProfiles';
                    data = webProfileToFirestore(uid, item, { isCreate: false });
                } else if (item.type === 'costingEntry') {
                    sub = 'costingEntries';
                    data = webCostingToFirestore(uid, item, { isCreate: false });
                } else {
                    return { isOk: false };
                }
                const ref = doc(_db, base, sub, docId);
                const snap = await getDoc(ref);
                if (snap.exists()) {
                    await updateDoc(ref, data);
                } else {
                    await setDoc(ref, { ...data, createdAt: serverTimestamp() });
                }
                return { isOk: true, id: docId };
            } catch (err) {
                handleFirestoreError(err, OperationType.UPDATE, `${base}/${item.type || 'unknown'}`, { rethrow: false });
                return { isOk: false, error: err?.message || String(err) };
            }
        },
        delete: async (item) => {
            try {
                const docId = sanitizeDocId(item.__backendId, item.type || 'doc');
                if (item.type === 'pricingModel') {
                    const ref = doc(_db, base, 'pricingModels', docId);
                    await updateDoc(ref, { archived: true, updatedAt: serverTimestamp() });
                    return { isOk: true };
                }
                const subMap = {
                    bill: 'bills',
                    customer: 'customers',
                    settings: 'settings',
                    fabricProfile: 'fabricProfiles',
                    sewingProfile: 'sewingProfiles',
                    costingEntry: 'costingEntries',
                };
                const sub = subMap[item.type];
                if (!sub) return { isOk: false };
                await deleteDoc(doc(_db, base, sub, docId));
                return { isOk: true };
            } catch (err) {
                handleFirestoreError(err, OperationType.DELETE, `${base}/${item.type || 'unknown'}`, { rethrow: false });
                return { isOk: false, error: err?.message || String(err) };
            }
        },
        getRawData: async () => fetchFullUnifiedRaw(),
        writeRawData: async (nextArray) => {
            // Diff-based batch writer supporting Bulk Update, Excel Import, Costing Wizards, and Storage edits
            try {
                if (!Array.isArray(nextArray)) return { isOk: false };
                const ops = [];
                const desiredIds = {
                    pricingModels: new Set(),
                    bills: new Set(),
                    customers: new Set(),
                    settings: new Set(),
                    fabricProfiles: new Set(),
                    sewingProfiles: new Set(),
                    costingEntries: new Set(),
                };
                const modelStubs = [];

                nextArray.forEach((entry) => {
                    if (!entry) return;
                    if (entry.type === 'pricingModel' && Array.isArray(entry.data)) {
                        entry.data.forEach((v) => {
                            const id = sanitizeDocId(v.__backendId, 'pm');
                            desiredIds.pricingModels.add(id);
                            const payload = webModelToFirestore(uid, { ...v, pricingModelName: entry.pricingModelName }, { isCreate: false });
                            const exists = _cache.pricingModelsActive.has(id) || _cache.pricingModelsArchived.has(id);
                            modelStubs.push({ __backendId: id, ...payload });
                            ops.push({
                                type: exists ? 'update' : 'set',
                                ref: doc(_db, base, 'pricingModels', id),
                                data: exists ? payload : { ...payload, createdAt: serverTimestamp() },
                            });
                        });
                    }
                });

                const allModels = modelStubs.length ? modelStubs : getAllCachedModelStubs();

                nextArray.forEach((entry) => {
                    if (!entry || (entry.type === 'pricingModel' && Array.isArray(entry.data))) return;
                    let sub = '';
                    let payload = null;
                    let exists = false;
                    const id = sanitizeDocId(entry.__backendId, entry.type || 'doc');
                    if (entry.type === 'pricingModel') {
                        sub = 'pricingModels';
                        exists = _cache.pricingModelsActive.has(id) || _cache.pricingModelsArchived.has(id);
                        payload = webModelToFirestore(uid, entry, { isCreate: !exists });
                    } else if (entry.type === 'bill') {
                        sub = 'bills';
                        exists = _cache.bills.has(id);
                        payload = webBillToFirestore(uid, entry, allModels, { isCreate: !exists });
                    } else if (entry.type === 'customer') {
                        sub = 'customers';
                        exists = _cache.customers.has(id);
                        payload = webCustomerToFirestore(uid, entry, { isCreate: !exists });
                    } else if (entry.type === 'settings') {
                        sub = 'settings';
                        exists = _cache.settings.has(id);
                        payload = webSettingsToFirestore(uid, entry, { isCreate: !exists });
                    } else if (entry.type === 'fabricProfile') {
                        sub = 'fabricProfiles';
                        exists = _cache.fabricProfiles.has(id);
                        payload = webProfileToFirestore(uid, entry, { isCreate: !exists });
                    } else if (entry.type === 'sewingProfile') {
                        sub = 'sewingProfiles';
                        exists = _cache.sewingProfiles.has(id);
                        payload = webProfileToFirestore(uid, entry, { isCreate: !exists });
                    } else if (entry.type === 'costingEntry') {
                        sub = 'costingEntries';
                        exists = _cache.costingEntries.has(id);
                        payload = webCostingToFirestore(uid, entry, { isCreate: !exists });
                    } else {
                        return;
                    }
                    desiredIds[sub].add(id);
                    ops.push({
                        type: exists ? 'update' : 'set',
                        ref: doc(_db, base, sub, id),
                        data: exists ? payload : { ...payload, createdAt: serverTimestamp() },
                    });
                });

                // Delete removed items for costing profiles & overrides (never mass-delete bills/models via partial raw write)
                ['fabricProfiles', 'sewingProfiles', 'costingEntries', 'customers'].forEach((sub) => {
                    for (const id of _cache[sub].keys()) {
                        if (!desiredIds[sub].has(id)) {
                            ops.push({ type: 'delete', ref: doc(_db, base, sub, id) });
                        }
                    }
                });

                if (ops.length > 0) await commitBatchedOps(ops);
                return { isOk: true };
            } catch (err) {
                handleFirestoreError(err, OperationType.WRITE, base, { rethrow: false });
                return { isOk: false, error: err?.message || String(err) };
            }
        },
        loadArchivedModels,
    };
}

/* ── GitHub-Style Non-Destructive Local → Account Merge Pipeline ── */
function normKey(val) {
    return String(val || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function flattenUnifiedRecords(rawArray) {
    const out = [];
    if (!Array.isArray(rawArray)) return out;
    rawArray.forEach((entry) => {
        if (!entry || typeof entry !== 'object') return;
        if (entry.type === 'pricingModel') {
            const versions = Array.isArray(entry.data) ? entry.data : [entry];
            versions.forEach((v) => {
                if (!v || typeof v !== 'object') return;
                out.push({
                    ...v,
                    type: 'pricingModel',
                    pricingModelName: String(entry.pricingModelName || v.pricingModelName || 'نموذج').trim(),
                    archived: Boolean(v.archived ?? v.isDeleted ?? false),
                });
            });
        } else if (typeof entry.type === 'string') {
            out.push({ ...entry });
        }
    });
    return out;
}

function canonicalModelSignature(item) {
    const parsed = parseModelPayload(item.pricingModelData, item.categories || item.data);
    return JSON.stringify({
        n: String(item.pricingModelName || '').trim(),
        u: item.unitSystem === 'piece' || item.unitSystem === 'package' ? item.unitSystem : parsed.unitSystem,
        a: Boolean(item.archived ?? item.isDeleted ?? false),
        s: parsed.sizes,
        c: parsed.categories.map((cat) => ({
            n: String(cat.name || '').trim(),
            p: (cat.prices || []).map((pr) => [Number(pr.size) || 0, Number(pr.price) || 0]),
        })),
    });
}

function canonicalBillSignature(item, allModels) {
    const normalized = webBillToFirestore('cmp', item, allModels, { isCreate: false });
    return JSON.stringify({
        bn: normalized.billNumber,
        c: normalized.clientName,
        m: normalized.modelName,
        t: normalized.billTotal,
        u: normalized.unitSystem,
        du: normalized.displayUnitSystem,
        i: normalized.items.map((it) => [it.category, it.size, it.quantity, it.unitPrice, it.isCustom]),
    });
}

function canonicalCustomerSignature(item) {
    return JSON.stringify({
        n: String(item.name || '').trim(),
        p: String(item.phone || '').trim(),
        a: String(item.address || '').trim(),
        no: String(item.notes || '').trim(),
        m: String(item.defaultModelName || '').trim(),
        u: String(item.defaultUnitSystem || '').trim(),
    });
}

function canonicalSettingsSignature(item) {
    return JSON.stringify({
        n: String(item.companyName || '').trim(),
        p: String(item.companyPhone || '').trim(),
        a: String(item.companyAddress || '').trim(),
        f: String(item.companyFooter || '').trim(),
        q: String(item.pngQuality || 'high'),
    });
}

function canonicalProfileSignature(item) {
    const pts = Array.isArray(item.effectivePoints) ? item.effectivePoints : [];
    return JSON.stringify({
        t: item.type,
        n: String(item.name || '').trim(),
        d: Boolean(item.defaultProfile),
        pts: pts.length,
        r: item.type === 'fabricProfile'
            ? [item.rawInputMode, Number(item.yarnPriceUsd) || 0, Number(item.weavingCostEgp) || 0, Number(item.directRawPriceEgp) || 0, Number(item.weightLossPercent) || 0, Number(item.dyeingCostPerKg) || 0]
            : [Number(item.cuttingLossPercent) || 0, Number(item.sewingCostPerKg) || 0, item.traderMarginMode, Number(item.traderMarginValue) || 0],
    });
}

function canonicalCostingSignature(item) {
    return JSON.stringify({
        dk: String(item.dayKey || item.dateLabel || '').trim(),
        usd: Number(item.usdRateUsed) || 0,
        raw: Number(item.rawFabricPrice) || 0,
        fin: Number(item.finishedGarmentPrice) || 0,
        tr: Number(item.traderSellingPrice) || 0,
        no: String(item.notes || '').trim(),
    });
}

function formatDiffVal(val) {
    if (val === null || val === undefined || val === '') return '—';
    return String(val);
}

function buildEntityDiffRows(type, cloudItem, localItem, allModels) {
    const rows = [];
    const add = (label, cVal, lVal) => {
        const cs = formatDiffVal(cVal);
        const ls = formatDiffVal(lVal);
        if (cs !== ls) rows.push({ label, cloudVal: cs, localVal: ls });
    };
    if (type === 'pricingModel') {
        const cp = parseModelPayload(cloudItem.pricingModelData, cloudItem.categories || cloudItem.data);
        const lp = parseModelPayload(localItem.pricingModelData, localItem.categories || localItem.data);
        add('اسم النموذج', cloudItem.pricingModelName, localItem.pricingModelName);
        add('الحالة', cloudItem.archived || cloudItem.isDeleted ? 'مؤرشف' : 'نشط', localItem.archived || localItem.isDeleted ? 'مؤرشف' : 'نشط');
        add('الوحدة', (cloudItem.unitSystem || cp.unitSystem) === 'piece' ? 'قطعة' : 'دستة', (localItem.unitSystem || lp.unitSystem) === 'piece' ? 'قطعة' : 'دستة');
        add('عدد الفئات', cp.categories.length, lp.categories.length);
        add('عدد المقاسات', cp.sizes.length, lp.sizes.length);
    } else if (type === 'bill') {
        const cb = webBillToFirestore('cmp', cloudItem, allModels, { isCreate: false });
        const lb = webBillToFirestore('cmp', localItem, allModels, { isCreate: false });
        add('رقم الفاتورة', cb.billNumber, lb.billNumber);
        add('العميل', cb.clientName, lb.clientName);
        add('النموذج', cb.modelName, lb.modelName);
        add('الإجمالي', cb.billTotal, lb.billTotal);
        add('عدد البنود', cb.items.length, lb.items.length);
    } else if (type === 'customer') {
        add('الاسم', cloudItem.name, localItem.name);
        add('الهاتف', cloudItem.phone, localItem.phone);
        add('العنوان', cloudItem.address, localItem.address);
        add('النموذج الافتراضي', cloudItem.defaultModelName, localItem.defaultModelName);
    } else if (type === 'settings') {
        add('اسم الشركة', cloudItem.companyName, localItem.companyName);
        add('الهاتف', cloudItem.companyPhone, localItem.companyPhone);
        add('العنوان', cloudItem.companyAddress, localItem.companyAddress);
        add('جودة PNG', cloudItem.pngQuality, localItem.pngQuality);
    } else if (type === 'fabricProfile' || type === 'sewingProfile') {
        add('اسم الملف', cloudItem.name, localItem.name);
        add('افتراضي', cloudItem.defaultProfile ? 'نعم' : 'لا', localItem.defaultProfile ? 'نعم' : 'لا');
        add('النقاط الزمنية', (cloudItem.effectivePoints || []).length, (localItem.effectivePoints || []).length);
        if (type === 'fabricProfile') {
            add('سعر الصباغة', cloudItem.dyeingCostPerKg, localItem.dyeingCostPerKg);
            add('نسبة الهالك', cloudItem.weightLossPercent, localItem.weightLossPercent);
        } else {
            add('تكلفة الخياطة', cloudItem.sewingCostPerKg, localItem.sewingCostPerKg);
            add('نسبة القص', cloudItem.cuttingLossPercent, localItem.cuttingLossPercent);
        }
    } else if (type === 'costingEntry') {
        add('التاريخ', cloudItem.dayKey || cloudItem.dateLabel, localItem.dayKey || localItem.dateLabel);
        add('سعر الدولار', cloudItem.usdRateUsed, localItem.usdRateUsed);
        add('سعر البيع', cloudItem.traderSellingPrice, localItem.traderSellingPrice);
        add('ملاحظات', cloudItem.notes, localItem.notes);
    }
    if (rows.length === 0) {
        rows.push({
            label: 'المحتوى',
            cloudVal: cloudItem.updatedAt ? new Date(cloudItem.updatedAt).toLocaleDateString('ar-EG') : 'نسخة الحساب',
            localVal: localItem.updatedAt ? new Date(localItem.updatedAt).toLocaleDateString('ar-EG') : 'نسخة محلية',
        });
    }
    return rows;
}

function getEntityLabelAr(type) {
    const map = {
        pricingModel: 'نموذج تسعير',
        bill: 'فاتورة',
        customer: 'عميل',
        settings: 'إعدادات الشركة',
        fabricProfile: 'ملف قماش',
        sewingProfile: 'ملف خياطة',
        costingEntry: 'قيد تكلفة يومي',
    };
    return map[type] || type;
}

function getEntityTitle(type, item) {
    if (type === 'pricingModel') return item.pricingModelName || 'نموذج';
    if (type === 'bill') return item.bn || item.billNumber || 'فاتورة';
    if (type === 'customer' || type === 'fabricProfile' || type === 'sewingProfile') return item.name || 'عنصر';
    if (type === 'costingEntry') return item.dayKey || item.dateLabel || 'قيد يومي';
    if (type === 'settings') return item.companyName || 'إعدادات الشركة';
    return item.__backendId || 'عنصر';
}

function getEntitySub(type) {
    const map = {
        pricingModel: 'pricingModels',
        bill: 'bills',
        customer: 'customers',
        settings: 'settings',
        fabricProfile: 'fabricProfiles',
        sewingProfile: 'sewingProfiles',
        costingEntry: 'costingEntries',
    };
    return map[type] || '';
}

async function computeLocalToCloudMergePlan(localRawArray) {
    if (!_currentUid || !_db) throw new Error('يرجى تسجيل الدخول بحساب Firebase أولاً.');
    // Pull full live cloud snapshot (including archived pricing models)
    const cloudRaw = await fetchFullUnifiedRaw();
    const cloudFlat = flattenUnifiedRecords(cloudRaw);
    const localFlat = flattenUnifiedRecords(localRawArray);

    const cloudModels = cloudFlat.filter((x) => x.type === 'pricingModel');
    const localModels = localFlat.filter((x) => x.type === 'pricingModel');
    const allModels = [...cloudModels, ...localModels];

    const byType = (arr, t) => arr.filter((x) => x.type === t);

    const findCloudMatch = (localItem) => {
        const type = localItem.type;
        const pool = byType(cloudFlat, type);
        if (pool.length === 0) return null;

        if (type === 'settings') {
            return { cloud: pool[0], reason: 'إعدادات الشركة الوحيدة' };
        }
        const lid = localItem.__backendId ? sanitizeDocId(localItem.__backendId, type) : '';
        if (lid) {
            const byId = pool.find((c) => sanitizeDocId(c.__backendId, type) === lid);
            if (byId) return { cloud: byId, reason: 'تطابق معرّف السجل (ID)' };
        }
        if (type === 'pricingModel') {
            const n = normKey(localItem.pricingModelName);
            const m = pool.find((c) => normKey(c.pricingModelName) === n);
            if (m) return { cloud: m, reason: 'تطابق اسم النموذج' };
        } else if (type === 'bill') {
            const bn = normKey(localItem.bn || localItem.billNumber);
            if (bn) {
                const m = pool.find((c) => normKey(c.bn || c.billNumber) === bn);
                if (m) return { cloud: m, reason: 'تطابق رقم الفاتورة' };
            }
        } else if (type === 'customer' || type === 'fabricProfile' || type === 'sewingProfile') {
            const n = normKey(localItem.name);
            if (n) {
                const m = pool.find((c) => normKey(c.name) === n);
                if (m) return { cloud: m, reason: 'تطابق الاسم' };
            }
        } else if (type === 'costingEntry') {
            const dk = normKey(localItem.dayKey || localItem.dateLabel);
            if (dk) {
                const m = pool.find((c) => normKey(c.dayKey || c.dateLabel) === dk);
                if (m) return { cloud: m, reason: 'تطابق تاريخ القيد' };
            }
        }
        return null;
    };

    const getSig = (item) => {
        if (item.type === 'pricingModel') return canonicalModelSignature(item);
        if (item.type === 'bill') return canonicalBillSignature(item, allModels);
        if (item.type === 'customer') return canonicalCustomerSignature(item);
        if (item.type === 'settings') return canonicalSettingsSignature(item);
        if (item.type === 'fabricProfile' || item.type === 'sewingProfile') return canonicalProfileSignature(item);
        if (item.type === 'costingEntry') return canonicalCostingSignature(item);
        return JSON.stringify(item);
    };

    const toCreate = [];
    const identical = [];
    const conflicts = [];

    localFlat.forEach((localItem, idx) => {
        const type = localItem.type;
        if (!getEntitySub(type)) return;
        const match = findCloudMatch(localItem);
        const key = `${type}_${idx}_${sanitizeDocId(localItem.__backendId || idx, 'm')}`;
        if (!match) {
            toCreate.push({
                key,
                entityType: type,
                entityLabel: getEntityLabelAr(type),
                title: getEntityTitle(type, localItem),
                localItem,
            });
            return;
        }
        const localSig = getSig(localItem);
        const cloudSig = getSig(match.cloud);
        if (localSig === cloudSig) {
            identical.push({
                key,
                entityType: type,
                title: getEntityTitle(type, localItem),
            });
            return;
        }
        conflicts.push({
            key,
            entityType: type,
            entityLabel: getEntityLabelAr(type),
            title: getEntityTitle(type, localItem),
            matchReason: match.reason,
            allowCopy: type !== 'settings',
            cloudDocId: match.cloud.__backendId,
            cloudItem: match.cloud,
            localItem,
            diffRows: buildEntityDiffRows(type, match.cloud, localItem, allModels),
        });
    });

    return {
        toCreate,
        identical,
        conflicts,
        cloudCount: cloudFlat.length,
        localCount: localFlat.length,
        modelPool: allModels,
    };
}

function makeCopyLocalItem(type, localItem, suffixIndex = 1) {
    const copy = JSON.parse(JSON.stringify(localItem));
    copy.__backendId = sanitizeDocId(`${type}_copy_${Date.now()}_${suffixIndex}_${Math.random().toString(36).slice(2, 6)}`, type);
    if (type === 'pricingModel') {
        copy.pricingModelName = `${String(copy.pricingModelName || 'نموذج').trim()}-local`;
    } else if (type === 'bill') {
        const origBn = String(copy.bn || copy.billNumber || 'INV').trim();
        copy.bn = `${origBn}-local`;
        copy.billNumber = copy.bn;
    } else if (type === 'customer' || type === 'fabricProfile' || type === 'sewingProfile') {
        copy.name = `${String(copy.name || '').trim()} (نسخة محلية)`;
    } else if (type === 'costingEntry') {
        copy.notes = `${String(copy.notes || '').trim()} (نسخة محلية)`.trim();
        copy.dateLabel = `${String(copy.dateLabel || copy.dayKey || '').trim()}-copy`;
    }
    return copy;
}

function buildFirestorePayloadForMerge(uid, type, item, modelPool, isCreate) {
    if (type === 'pricingModel') return webModelToFirestore(uid, item, { isCreate });
    if (type === 'bill') return webBillToFirestore(uid, item, modelPool, { isCreate });
    if (type === 'customer') return webCustomerToFirestore(uid, item, { isCreate });
    if (type === 'settings') return webSettingsToFirestore(uid, item, { isCreate });
    if (type === 'fabricProfile' || type === 'sewingProfile') return webProfileToFirestore(uid, item, { isCreate });
    if (type === 'costingEntry') return webCostingToFirestore(uid, item, { isCreate });
    return null;
}

async function commitLocalToCloudMerge(plan, resolutions = {}, { onProgress } = {}) {
    if (!_currentUid || !_db) throw new Error('يرجى تسجيل الدخول بحساب Firebase أولاً.');
    const base = `users/${_currentUid}`;
    const ops = [];
    const summary = { added: 0, overwritten: 0, copied: 0, skipped: plan.identical?.length || 0, totalWritten: 0 };
    const modelPool = Array.isArray(plan.modelPool) ? plan.modelPool : getAllCachedModelStubs();

    // 1. New records (safe additive creates — zero deletes)
    (plan.toCreate || []).forEach((entry, idx) => {
        const sub = getEntitySub(entry.entityType);
        if (!sub) return;
        const docId = sanitizeDocId(entry.localItem.__backendId || `${entry.entityType}_${Date.now()}_${idx}`, entry.entityType);
        const payload = buildFirestorePayloadForMerge(_currentUid, entry.entityType, entry.localItem, modelPool, true);
        if (!payload) return;
        ops.push({ type: 'set', ref: doc(_db, base, sub, docId), data: payload });
        summary.added++;
    });

    // 2. Conflicts resolved explicitly by user
    (plan.conflicts || []).forEach((conflict, idx) => {
        const action = resolutions[conflict.key] || 'keep_account';
        if (action === 'keep_account') {
            summary.skipped++;
            return;
        }
        const sub = getEntitySub(conflict.entityType);
        if (!sub) return;
        if (action === 'overwrite') {
            const docId = sanitizeDocId(conflict.cloudDocId, conflict.entityType);
            const payload = buildFirestorePayloadForMerge(_currentUid, conflict.entityType, conflict.localItem, modelPool, false);
            if (!payload) return;
            ops.push({ type: 'set', ref: doc(_db, base, sub, docId), data: { ...payload, createdAt: serverTimestamp() } });
            summary.overwritten++;
        } else if (action === 'copy' && conflict.allowCopy) {
            const copyItem = makeCopyLocalItem(conflict.entityType, conflict.localItem, idx + 1);
            const payload = buildFirestorePayloadForMerge(_currentUid, conflict.entityType, copyItem, modelPool, true);
            if (!payload) return;
            ops.push({ type: 'set', ref: doc(_db, base, sub, copyItem.__backendId), data: payload });
            summary.copied++;
        }
    });

    summary.totalWritten = ops.length;
    if (typeof onProgress === 'function') onProgress(0, ops.length);

    let done = 0;
    for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
        const slice = ops.slice(i, i + BATCH_CHUNK_SIZE);
        const batch = writeBatch(_db);
        slice.forEach((op) => {
            if (op.type === 'set') batch.set(op.ref, op.data, op.options || {});
            else if (op.type === 'update') batch.update(op.ref, op.data);
        });
        await batch.commit();
        done += slice.length;
        if (typeof onProgress === 'function') onProgress(done, ops.length);
    }

    // Refresh live cache so UI reflects merged state immediately
    await fetchFullUnifiedRaw();
    schedulePushToUi();
    return { isOk: true, ...summary };
}

/* ── Firebase Auth Error Mapper (Clear Arabic Messages) ── */
function mapAuthErrorMessage(code, host = '') {
    switch (code) {
        case 'auth/invalid-email':
            return 'صيغة البريد الإلكتروني غير صحيحة.';
        case 'auth/invalid-credential':
        case 'auth/wrong-password':
        case 'auth/user-not-found':
            return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
        case 'auth/email-already-in-use':
            return 'هذا البريد الإلكتروني مسجّل بحساب آخر بالفعل.';
        case 'auth/weak-password':
            return 'كلمة المرور ضعيفة — يجب أن تتكون من 6 أحرف على الأقل.';
        case 'auth/too-many-requests':
            return 'عدد محاولات كبير جداً — يرجى الانتظار قليلاً ثم المحاولة.';
        case 'auth/operation-not-allowed':
            return 'تسجيل الدخول بالبريد وكلمة المرور غير مفعّل بعد في Firebase Console (Authentication ← Sign-in method).';
        case 'auth/network-request-failed':
            return 'تعذر الاتصال بخدمة Firebase — تحقق من اتصال الإنترنت (وضع الدخول يتطلب اتصالاً مباشراً).';
        case 'auth/unauthorized-domain':
            return host
                ? `النطاق (${host}) غير مضاف في Authorized Domains داخل Firebase Console.`
                : 'هذا النطاق غير مضاف في Authorized Domains داخل Firebase Console.';
        case 'auth/requires-recent-login':
            return 'يرجى تسجيل الدخول مجدداً لإتمام هذا الإجراء.';
        default:
            return 'تعذر إتمام العملية — يرجى المحاولة مرة أخرى.';
    }
}

/* ── Authentication Flow (Live Firebase: Google + Email/Password) ── */
async function handleAuthenticatedUser(user) {
    if (!user) return;
    if (window.WGEngine?.SessionManager?.isExpired?.()) {
        await signOutFirebase();
        if (typeof window.showToast === 'function') {
            window.showToast('انتهت صلاحية جلسة الـ 90 يوماً. يرجى تسجيل الدخول مجدداً.', 'info');
        }
        return;
    }

    const alreadyAttached = _currentUid === user.uid && _unsubscribers.length > 0;
    _currentUid = user.uid;
    _status.uid = user.uid;
    _status.online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
    _status.connected = _status.online;

    const providerIds = (user.providerData || []).map((p) => p.providerId).filter(Boolean);
    const profile = {
        name: String(user.displayName || '').trim() || (user.email ? user.email.split('@')[0] : 'حساب Firebase'),
        email: String(user.email || '').trim(),
        photoUrl: String(user.photoURL || '').trim(),
        uid: user.uid,
        providerIds,
        source: 'firebase',
    };

    if (window.WGLocalDB?.setLocalModeActive) window.WGLocalDB.setLocalModeActive(false);
    if (window.wgUi) {
        window.wgUi.isPreviewMode = false;
        window.wgUi.isLocalMode = false;
    }
    window.WGEngine?.SessionManager?.setProfile?.(profile);
    window.WGEngine?.SessionManager?.ensureStartedIfMissing?.();

    if (window.appState) {
        window.appState.storageMode = 'firestore';
        window.appState.isAuthenticated = true;
        window.appState.currentUser = profile;
        if (window.appState.currentView === 'login' || window.appState.currentView === 'landing') {
            window.appState.currentView = 'dashboard';
        }
    }
    window.AuthManager?.setUser?.(profile);

    window.dataSdk = createFirestoreDataSdk(user.uid);
    if (!alreadyAttached && typeof window.dataHandler !== 'undefined') {
        await window.dataSdk.init(window.dataHandler);
    }
    if (typeof window.render === 'function') window.render();
}

async function maybeOfferLocalMergeAfterLogin() {
    try {
        if (!window.WGLocalDB?.getSummary) return;
        const summary = await window.WGLocalDB.getSummary();
        if (summary?.exists && typeof window.wgViews?.openMergePipeline === 'function') {
            window.wgViews.openMergePipeline();
        }
    } catch (err) {
        console.warn('[WGFirebase] local merge check warning:', err);
    }
}

async function signInWithEmail(email, password) {
    try {
        await ensureInitialized();
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            return { isOk: false, code: 'auth/network-request-failed', message: mapAuthErrorMessage('auth/network-request-failed') };
        }
        const cred = await signInWithEmailAndPassword(_auth, String(email || '').trim(), String(password || ''));
        if (cred?.user) {
            _status.authErrorCode = '';
            _status.unauthorizedHost = '';
            _status.error = '';
            await handleAuthenticatedUser(cred.user);
            if (typeof window.showToast === 'function') {
                window.showToast('تم تسجيل الدخول والمزامنة المباشرة مع Cloud Firestore', 'success');
            }
            await maybeOfferLocalMergeAfterLogin();
            return { isOk: true, user: cred.user };
        }
        return { isOk: false, message: 'تعذر تسجيل الدخول' };
    } catch (err) {
        const code = err?.code || '';
        const msg = mapAuthErrorMessage(code);
        console.warn('[WGFirebase] Email sign-in failed:', code);
        return { isOk: false, code, message: msg, error: err };
    }
}

async function signUpWithEmail(displayName, email, password) {
    try {
        await ensureInitialized();
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            return { isOk: false, code: 'auth/network-request-failed', message: mapAuthErrorMessage('auth/network-request-failed') };
        }
        const cleanName = String(displayName || '').trim().slice(0, 80);
        const cred = await createUserWithEmailAndPassword(_auth, String(email || '').trim(), String(password || ''));
        if (cred?.user) {
            if (cleanName) {
                try { await updateProfile(cred.user, { displayName: cleanName }); } catch { /* ignore */ }
            }
            _status.authErrorCode = '';
            _status.unauthorizedHost = '';
            _status.error = '';
            await handleAuthenticatedUser(_auth.currentUser || cred.user);
            if (typeof window.showToast === 'function') {
                window.showToast('تم إنشاء الحساب وتسجيل الدخول بنجاح', 'success');
            }
            await maybeOfferLocalMergeAfterLogin();
            return { isOk: true, user: _auth.currentUser || cred.user };
        }
        return { isOk: false, message: 'تعذر إنشاء الحساب' };
    } catch (err) {
        const code = err?.code || '';
        const msg = mapAuthErrorMessage(code);
        console.warn('[WGFirebase] Email sign-up failed:', code);
        return { isOk: false, code, message: msg, error: err };
    }
}

async function sendPasswordReset(email) {
    try {
        await ensureInitialized();
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            return { isOk: false, code: 'auth/network-request-failed', message: mapAuthErrorMessage('auth/network-request-failed') };
        }
        await sendPasswordResetEmail(_auth, String(email || '').trim());
        return { isOk: true };
    } catch (err) {
        const code = err?.code || '';
        const msg = mapAuthErrorMessage(code);
        console.warn('[WGFirebase] Password reset failed:', code);
        return { isOk: false, code, message: msg, error: err };
    }
}

async function updateDisplayName(newName) {
    await ensureInitialized();
    const user = _auth?.currentUser;
    if (!user) return { isOk: false, message: 'يجب تسجيل الدخول أولاً.' };
    const clean = String(newName || '').trim().slice(0, 80);
    if (!clean) return { isOk: false, message: 'يرجى إدخال اسم صحيح.' };
    try {
        await updateProfile(user, { displayName: clean });
        await handleAuthenticatedUser(_auth.currentUser || user);
        return { isOk: true, name: clean };
    } catch (err) {
        const code = err?.code || '';
        return { isOk: false, code, message: mapAuthErrorMessage(code) };
    }
}

async function signInWithGoogle() {
    if (_authPopupInFlight) {
        return _authPopupInFlight;
    }

    const runSignIn = async () => {
        let popupPromise = null;
        let waitedForInit = false;

        try {
            // Fast synchronous path: invoke signInWithPopup BEFORE any await/render so the browser preserves user activation
            if (_auth && _googleProvider) {
                popupPromise = signInWithPopup(_auth, _googleProvider);
            } else {
                waitedForInit = true;
                await ensureInitialized();
                popupPromise = signInWithPopup(_auth, _googleProvider);
            }

            if (typeof window.setLoading === 'function') window.setLoading('login', true);

            const cred = await popupPromise;
            if (cred?.user) {
                _status.authErrorCode = '';
                _status.unauthorizedHost = '';
                _status.error = '';
                await handleAuthenticatedUser(cred.user);
                if (typeof window.showToast === 'function') {
                    window.showToast('تم تسجيل الدخول والمزامنة المباشرة مع Cloud Firestore', 'success');
                }
                await maybeOfferLocalMergeAfterLogin();
                return { isOk: true, user: cred.user };
            }
            return { isOk: false };
        } catch (err) {
            const code = err?.code || '';
            if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
                console.info('[WGFirebase] Sign-in popup closed or cancelled by user:', code);
                if (typeof window.showToast === 'function') {
                    window.showToast('تم إغلاق نافذة تسجيل الدخول — يمكنك المحاولة مجدداً أو الدخول بالوضع المحلي', 'info');
                }
                return { isOk: false, cancelled: true, code };
            }
            if (code === 'auth/popup-blocked') {
                console.warn('[WGFirebase] Google Sign-In popup blocked:', code);
                const blockedMsg = waitedForInit
                    ? 'اكتمل تجهيز الخدمة — يرجى الضغط على زر Google مرة أخرى أو السماح بالنوافذ المنبثقة'
                    : 'المتصفح منع نافذة تسجيل الدخول المنبثقة — يرجى السماح بالنوافذ المنبثقة';
                if (typeof window.showToast === 'function') window.showToast(blockedMsg, 'info');
                return { isOk: false, blocked: true, code };
            }

            const host = (typeof window !== 'undefined' && window.location?.hostname) ? window.location.hostname : '';
            const msg = mapAuthErrorMessage(code, host);
            if (code === 'auth/unauthorized-domain') {
                _status.authErrorCode = code;
                _status.unauthorizedHost = host;
                _status.error = host ? `auth/unauthorized-domain: ${host}` : code;
                console.warn(
                    `[WGFirebase] Google Sign-In blocked (auth/unauthorized-domain). Add "${host || 'this domain'}" to Firebase Console → Project "${_config?.projectId || 'white-gold-494421'}" → Authentication → Settings → Authorized domains.`
                );
            } else {
                _status.authErrorCode = code;
                _status.unauthorizedHost = '';
                console.error('[WGFirebase] Google Sign-In failed:', err);
            }
            if (typeof window.showToast === 'function') window.showToast(msg, 'error');
            return { isOk: false, error: err, code, message: msg, unauthorizedHost: _status.unauthorizedHost || '' };
        } finally {
            _authPopupInFlight = null;
            if (typeof window.setLoading === 'function') window.setLoading('login', false);
            if (typeof window.hideLoadingScreen === 'function') window.hideLoadingScreen();
            if (typeof window.render === 'function') window.render();
        }
    };

    _authPopupInFlight = runSignIn();
    return _authPopupInFlight;
}

async function refreshAccountProfile() {
    await ensureInitialized();
    const user = _auth?.currentUser;
    if (!user) return null;
    try {
        await user.reload();
        await handleAuthenticatedUser(_auth.currentUser);
        if (typeof window.showToast === 'function') window.showToast('تم تحديث بيانات الحساب', 'success');
        return window.appState?.currentUser || null;
    } catch (err) {
        console.warn('[WGFirebase] reload profile warning:', err);
        return null;
    }
}

async function signOutFirebase() {
    detachListeners();
    clearCaches();
    _currentUid = null;
    _status.uid = '';
    _status.connected = false;
    _status.authErrorCode = '';
    _status.unauthorizedHost = '';
    try {
        if (_auth) await signOut(_auth);
    } catch (err) {
        console.warn('[WGFirebase] signOut warning:', err);
    }
}

/* ── Global API Bridge ── */
window.WGFirebase = {
    init: ensureInitialized,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
    updateDisplayName,
    signOut: signOutFirebase,
    refreshAccountProfile,
    loadArchivedModels,
    fetchFullUnifiedRaw,
    computeLocalToCloudMergePlan,
    commitLocalToCloudMerge,
    getStatus: () => ({ ..._status }),
    getCurrentUser: () => _auth?.currentUser || null,
    getProviderIds: () => (_auth?.currentUser?.providerData || []).map((p) => p.providerId).filter(Boolean),
    OperationType,
    handleFirestoreError,
    sanitizeDocId,
};

// Boot eagerly in browser so Auth state resolves seamlessly
if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('wg-firebase-ready'));
    ensureInitialized().catch((err) => {
        console.error('[WGFirebase] Boot error:', err);
        _status.error = err?.message || String(err);
    });
}

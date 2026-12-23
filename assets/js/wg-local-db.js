/* ============================================================================
 * White Gold (الذهب الأبيض) — IndexedDB Local Mode Storage & JSON v1 Validator
 * Completely isolated from Firebase/Cloud Firestore (`white_gold_local_db`).
 * Supports Seed Data, versioned JSON import (schemaVersion: 1), full CRUD
 * persisted locally across reloads, unsaved-export tracking (beforeunload +
 * in-app guard metadata), and clean reads for the GitHub-style merge pipeline.
 * ============================================================================ */
(function () {
    'use strict';

    const DB_NAME = 'white_gold_local_db';
    const DB_VERSION = 1;
    const STORE_RECORDS = 'records';
    const STORE_META = 'meta';
    const RECORDS_KEY = 'workspace';
    const META_KEY = 'meta';
    const SCHEMA_VERSION = 1;

    let _dbPromise = null;
    let _memoryRecords = [];
    let _memoryMeta = defaultMeta();
    let _dataHandlerRef = null;
    let _beforeUnloadBound = false;
    let _localModeActive = false;

    function defaultMeta() {
        return {
            id: META_KEY,
            source: '',
            sourceFileName: '',
            dirtySinceExport: false,
            lastExportAt: '',
            lastModifiedAt: '',
            counts: emptyCounts(),
        };
    }

    function emptyCounts() {
        return {
            activeModels: 0,
            archivedModels: 0,
            bills: 0,
            customers: 0,
            profiles: 0,
            costingEntries: 0,
            settings: 0,
            total: 0,
        };
    }

    function clone(val) {
        return JSON.parse(JSON.stringify(val));
    }

    function genId(prefix = 'local') {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
            return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
        }
        return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }

    function computeCounts(records) {
        const c = emptyCounts();
        if (!Array.isArray(records)) return c;
        records.forEach((entry) => {
            if (!entry || typeof entry !== 'object') return;
            if (entry.type === 'pricingModel') {
                const versions = Array.isArray(entry.data) ? entry.data : [entry];
                versions.forEach((v) => {
                    if (!v) return;
                    if (v.archived || v.isDeleted) c.archivedModels++;
                    else c.activeModels++;
                    c.total++;
                });
            } else if (entry.type === 'bill') {
                c.bills++;
                c.total++;
            } else if (entry.type === 'customer') {
                c.customers++;
                c.total++;
            } else if (entry.type === 'fabricProfile' || entry.type === 'sewingProfile') {
                c.profiles++;
                c.total++;
            } else if (entry.type === 'costingEntry') {
                c.costingEntries++;
                c.total++;
            } else if (entry.type === 'settings') {
                c.settings++;
                c.total++;
            }
        });
        return c;
    }

    function openDb() {
        if (_dbPromise) return _dbPromise;
        _dbPromise = new Promise((resolve, reject) => {
            if (typeof indexedDB === 'undefined') {
                reject(new Error('IndexedDB غير متاح في هذا المتصفح'));
                return;
            }
            const req = indexedDB.open(DB_NAME, DB_VERSION);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(STORE_RECORDS)) {
                    db.createObjectStore(STORE_RECORDS, { keyPath: 'id' });
                }
                if (!db.objectStoreNames.contains(STORE_META)) {
                    db.createObjectStore(STORE_META, { keyPath: 'id' });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => {
                _dbPromise = null;
                reject(req.error || new Error('تعذر فتح قاعدة البيانات المحلية IndexedDB'));
            };
        });
        return _dbPromise;
    }

    async function readDbState() {
        const db = await openDb();
        return new Promise((resolve, reject) => {
            const tx = db.transaction([STORE_RECORDS, STORE_META], 'readonly');
            const recReq = tx.objectStore(STORE_RECORDS).get(RECORDS_KEY);
            const metaReq = tx.objectStore(STORE_META).get(META_KEY);
            let recVal = null;
            let metaVal = null;
            recReq.onsuccess = () => { recVal = recReq.result || null; };
            metaReq.onsuccess = () => { metaVal = metaReq.result || null; };
            tx.oncomplete = () => {
                const records = Array.isArray(recVal?.data) ? recVal.data : [];
                const meta = metaVal ? { ...defaultMeta(), ...metaVal } : defaultMeta();
                meta.counts = computeCounts(records);
                _memoryRecords = clone(records);
                _memoryMeta = clone(meta);
                resolve({ records, meta });
            };
            tx.onerror = () => reject(tx.error || new Error('تعذر قراءة البيانات المحلية'));
        });
    }

    async function writeDbState(records, nextMeta) {
        const safeRecords = Array.isArray(records) ? clone(records) : [];
        const safeMeta = {
            ...defaultMeta(),
            ...nextMeta,
            id: META_KEY,
            counts: computeCounts(safeRecords),
        };
        const db = await openDb();
        return new Promise((resolve, reject) => {
            const tx = db.transaction([STORE_RECORDS, STORE_META], 'readwrite');
            tx.objectStore(STORE_RECORDS).put({ id: RECORDS_KEY, data: safeRecords });
            tx.objectStore(STORE_META).put(safeMeta);
            tx.oncomplete = () => {
                _memoryRecords = clone(safeRecords);
                _memoryMeta = clone(safeMeta);
                syncBeforeUnloadGuard();
                resolve({ records: safeRecords, meta: safeMeta });
            };
            tx.onerror = () => reject(tx.error || new Error('تعذر حفظ البيانات المحلية في IndexedDB'));
        });
    }

    function beforeUnloadHandler(e) {
        if (_localModeActive && _memoryMeta.dirtySinceExport) {
            e.preventDefault();
            e.returnValue = 'لديك تعديلات غير مصدّرة في الوضع المحلي. يُنصح بتصدير JSON قبل المغادرة.';
            return e.returnValue;
        }
        return undefined;
    }

    function syncBeforeUnloadGuard() {
        if (typeof window === 'undefined') return;
        const shouldGuard = _localModeActive && Boolean(_memoryMeta.dirtySinceExport);
        if (shouldGuard && !_beforeUnloadBound) {
            window.addEventListener('beforeunload', beforeUnloadHandler);
            _beforeUnloadBound = true;
        } else if (!shouldGuard && _beforeUnloadBound) {
            window.removeEventListener('beforeunload', beforeUnloadHandler);
            _beforeUnloadBound = false;
        }
    }

    function setLocalModeActive(active) {
        _localModeActive = Boolean(active);
        syncBeforeUnloadGuard();
    }

    function notifyUi() {
        if (_dataHandlerRef && typeof _dataHandlerRef.onDataChanged === 'function') {
            try {
                _dataHandlerRef.onDataChanged(clone(_memoryRecords));
            } catch (err) {
                console.error('[WGLocalDB] UI notify error:', err);
            }
        }
    }

    async function getSummary() {
        try {
            const { records, meta } = await readDbState();
            return {
                exists: records.length > 0 && meta.counts.total > 0,
                ...meta,
            };
        } catch (err) {
            console.warn('[WGLocalDB] getSummary warning:', err);
            return {
                exists: false,
                ...defaultMeta(),
                error: err?.message || String(err),
            };
        }
    }

    async function loadRecords() {
        const { records } = await readDbState();
        return clone(records);
    }

    async function saveRecords(records, metaPatch = {}) {
        const merged = {
            ..._memoryMeta,
            ...metaPatch,
            lastModifiedAt: metaPatch.lastModifiedAt !== undefined ? metaPatch.lastModifiedAt : new Date().toISOString(),
        };
        const res = await writeDbState(records, merged);
        return res;
    }

    async function seedWorkspace(sampleArray) {
        const arr = Array.isArray(sampleArray) ? clone(sampleArray) : [];
        const now = new Date().toISOString();
        const res = await writeDbState(arr, {
            source: 'seed',
            sourceFileName: '',
            dirtySinceExport: false,
            lastExportAt: '',
            lastModifiedAt: now,
        });
        notifyUi();
        return res;
    }

    async function loadFromJsonData(recordsArray, fileName = '') {
        const arr = Array.isArray(recordsArray) ? clone(recordsArray) : [];
        const now = new Date().toISOString();
        const res = await writeDbState(arr, {
            source: 'json',
            sourceFileName: String(fileName || '').slice(0, 160),
            dirtySinceExport: false,
            lastExportAt: now,
            lastModifiedAt: now,
        });
        notifyUi();
        return res;
    }

    async function markExported() {
        const now = new Date().toISOString();
        const { records, meta } = await readDbState();
        await writeDbState(records, {
            ...meta,
            dirtySinceExport: false,
            lastExportAt: now,
        });
        return now;
    }

    async function clearAll() {
        const db = await openDb();
        return new Promise((resolve, reject) => {
            const tx = db.transaction([STORE_RECORDS, STORE_META], 'readwrite');
            tx.objectStore(STORE_RECORDS).delete(RECORDS_KEY);
            tx.objectStore(STORE_META).delete(META_KEY);
            tx.oncomplete = () => {
                _memoryRecords = [];
                _memoryMeta = defaultMeta();
                syncBeforeUnloadGuard();
                resolve(true);
            };
            tx.onerror = () => reject(tx.error || new Error('تعذر مسح البيانات المحلية'));
        });
    }

    function buildExportEnvelope(dataArray, source = 'firebase') {
        return {
            schemaVersion: SCHEMA_VERSION,
            app: 'white-gold',
            exportedAt: new Date().toISOString(),
            source: source === 'local' ? 'local' : 'firebase',
            data: Array.isArray(dataArray) ? dataArray : [],
        };
    }

    function validateImportJson(rawText) {
        let parsed = null;
        try {
            parsed = JSON.parse(String(rawText || ''));
        } catch {
            return { ok: false, error: 'الملف ليس بصيغة JSON صالحة.' };
        }
        if (Array.isArray(parsed)) {
            return {
                ok: false,
                error: 'ملف قديم لا يحتوي على schemaVersion. يرجى استخدام ملف تم تصديره بالإصدار الحالي (schemaVersion: 1).',
            };
        }
        if (!parsed || typeof parsed !== 'object') {
            return { ok: false, error: 'بنية ملف JSON غير صالحة.' };
        }
        if (parsed.schemaVersion === undefined || parsed.schemaVersion === null) {
            return { ok: false, error: 'حقل schemaVersion مفقود من الملف. الإصدار المدعوم هو 1.' };
        }
        const ver = Number(parsed.schemaVersion);
        if (!Number.isInteger(ver)) {
            return { ok: false, error: 'قيمة schemaVersion غير صالحة. الإصدار المدعوم هو 1.' };
        }
        if (ver > SCHEMA_VERSION) {
            return { ok: false, error: `إصدار الملف (${ver}) أحدث من الإصدار المدعوم حالياً (${SCHEMA_VERSION}).` };
        }
        if (ver !== SCHEMA_VERSION) {
            return { ok: false, error: `إصدار الملف (${ver}) غير مدعوم. الإصدار المدعوم هو ${SCHEMA_VERSION}.` };
        }
        if (!Array.isArray(parsed.data)) {
            return { ok: false, error: 'حقل data غير موجود أو ليس مصفوفة داخل ملف JSON.' };
        }
        const cleanData = parsed.data.filter((item) => item && typeof item === 'object' && typeof item.type === 'string');
        if (parsed.data.length > 0 && cleanData.length === 0) {
            return { ok: false, error: 'الملف لا يحتوي على سجلات White Gold صالحة.' };
        }
        return {
            ok: true,
            schemaVersion: SCHEMA_VERSION,
            exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : '',
            source: typeof parsed.source === 'string' ? parsed.source : '',
            data: cleanData,
            skippedInvalidCount: parsed.data.length - cleanData.length,
        };
    }

    function ensureRecordTimestamp(obj, isCreate = false) {
        const now = new Date().toISOString();
        const out = { ...obj, updatedAt: now };
        if (isCreate && !out.createdAt) out.createdAt = now;
        return out;
    }

    function createLocalDataSdk() {
        return {
            init: async (handler) => {
                _dataHandlerRef = handler;
                window._dataHandler = handler;
                setLocalModeActive(true);
                await readDbState();
                notifyUi();
                return { isOk: true };
            },
            create: async (item) => {
                try {
                    await readDbState();
                    const next = clone(_memoryRecords);
                    const id = item.__backendId || genId(item.type || 'doc');
                    if (item.type === 'pricingModel') {
                        const modelName = String(item.pricingModelName || 'نموذج').trim() || 'نموذج';
                        const version = ensureRecordTimestamp({
                            ...item,
                            __backendId: id,
                            pricingModelName: modelName,
                            archived: Boolean(item.archived ?? item.isDeleted ?? false),
                            isDeleted: Boolean(item.archived ?? item.isDeleted ?? false),
                        }, true);
                        delete version.type;
                        const group = next.find((d) => d.type === 'pricingModel' && d.pricingModelName === modelName);
                        if (group && Array.isArray(group.data)) {
                            group.data.push(version);
                        } else {
                            next.push({ type: 'pricingModel', pricingModelName: modelName, data: [version] });
                        }
                    } else {
                        next.push(ensureRecordTimestamp({ ...item, __backendId: id }, true));
                    }
                    await writeDbState(next, {
                        ..._memoryMeta,
                        dirtySinceExport: true,
                        lastModifiedAt: new Date().toISOString(),
                    });
                    notifyUi();
                    return { isOk: true, id };
                } catch (err) {
                    console.error('[WGLocalDB] create failed:', err);
                    return { isOk: false, error: err?.message || String(err) };
                }
            },
            update: async (item) => {
                try {
                    await readDbState();
                    const next = clone(_memoryRecords);
                    const id = item.__backendId;
                    let updated = false;

                    if (item.type === 'pricingModel') {
                        let oldGroup = null;
                        let oldIdx = -1;
                        let existingVer = null;
                        for (const g of next) {
                            if (g.type === 'pricingModel' && Array.isArray(g.data)) {
                                const idx = g.data.findIndex((v) => v.__backendId === id);
                                if (idx >= 0) {
                                    oldGroup = g;
                                    oldIdx = idx;
                                    existingVer = g.data[idx];
                                    break;
                                }
                            }
                        }
                        const targetName = String(item.pricingModelName || oldGroup?.pricingModelName || 'نموذج').trim() || 'نموذج';
                        const mergedVer = ensureRecordTimestamp({
                            ...(existingVer || {}),
                            ...item,
                            __backendId: id || genId('pm'),
                            pricingModelName: targetName,
                            archived: Boolean(item.archived ?? item.isDeleted ?? existingVer?.archived ?? false),
                            isDeleted: Boolean(item.archived ?? item.isDeleted ?? existingVer?.isDeleted ?? false),
                        }, !existingVer);
                        delete mergedVer.type;

                        if (oldGroup && oldIdx >= 0) {
                            if (oldGroup.pricingModelName === targetName) {
                                oldGroup.data[oldIdx] = mergedVer;
                            } else {
                                oldGroup.data.splice(oldIdx, 1);
                                let tg = next.find((d) => d.type === 'pricingModel' && d.pricingModelName === targetName);
                                if (tg && Array.isArray(tg.data)) tg.data.push(mergedVer);
                                else next.push({ type: 'pricingModel', pricingModelName: targetName, data: [mergedVer] });
                            }
                        } else {
                            let tg = next.find((d) => d.type === 'pricingModel' && d.pricingModelName === targetName);
                            if (tg && Array.isArray(tg.data)) tg.data.push(mergedVer);
                            else next.push({ type: 'pricingModel', pricingModelName: targetName, data: [mergedVer] });
                        }
                        updated = true;
                    } else {
                        const idx = next.findIndex((d) => d && d.__backendId === id && d.type === item.type);
                        if (idx >= 0) {
                            next[idx] = ensureRecordTimestamp({ ...next[idx], ...item, __backendId: id }, false);
                            updated = true;
                        } else {
                            const fallbackIdx = next.findIndex((d) => d && d.__backendId === id);
                            if (fallbackIdx >= 0) {
                                next[fallbackIdx] = ensureRecordTimestamp({ ...next[fallbackIdx], ...item, __backendId: id }, false);
                                updated = true;
                            }
                        }
                        if (!updated) {
                            next.push(ensureRecordTimestamp({ ...item, __backendId: id || genId(item.type || 'doc') }, true));
                        }
                    }

                    await writeDbState(next, {
                        ..._memoryMeta,
                        dirtySinceExport: true,
                        lastModifiedAt: new Date().toISOString(),
                    });
                    notifyUi();
                    return { isOk: true, id };
                } catch (err) {
                    console.error('[WGLocalDB] update failed:', err);
                    return { isOk: false, error: err?.message || String(err) };
                }
            },
            delete: async (item) => {
                try {
                    await readDbState();
                    const next = clone(_memoryRecords);
                    const id = item.__backendId;
                    if (item.type === 'pricingModel') {
                        for (const g of next) {
                            if (g.type === 'pricingModel' && Array.isArray(g.data)) {
                                const v = g.data.find((x) => x.__backendId === id);
                                if (v) {
                                    v.archived = true;
                                    v.isDeleted = true;
                                    v.updatedAt = new Date().toISOString();
                                    break;
                                }
                            }
                        }
                    } else {
                        const idx = next.findIndex((d) => d && d.__backendId === id);
                        if (idx >= 0) next.splice(idx, 1);
                    }
                    await writeDbState(next, {
                        ..._memoryMeta,
                        dirtySinceExport: true,
                        lastModifiedAt: new Date().toISOString(),
                    });
                    notifyUi();
                    return { isOk: true };
                } catch (err) {
                    console.error('[WGLocalDB] delete failed:', err);
                    return { isOk: false, error: err?.message || String(err) };
                }
            },
            getRawData: async () => {
                const { records } = await readDbState();
                return clone(records);
            },
            writeRawData: async (nextArray) => {
                try {
                    await writeDbState(Array.isArray(nextArray) ? nextArray : [], {
                        ..._memoryMeta,
                        dirtySinceExport: true,
                        lastModifiedAt: new Date().toISOString(),
                    });
                    notifyUi();
                    return { isOk: true };
                } catch (err) {
                    console.error('[WGLocalDB] writeRawData failed:', err);
                    return { isOk: false, error: err?.message || String(err) };
                }
            },
            loadArchivedModels: async () => {
                const { records } = await readDbState();
                const archived = [];
                records.forEach((g) => {
                    if (g && g.type === 'pricingModel' && Array.isArray(g.data)) {
                        g.data.forEach((v) => {
                            if (v && (v.archived || v.isDeleted)) {
                                archived.push({ ...v, pricingModelName: g.pricingModelName });
                            }
                        });
                    }
                });
                return archived;
            },
        };
    }

    window.WGLocalDB = {
        DB_NAME,
        SCHEMA_VERSION,
        getSummary,
        loadRecords,
        saveRecords,
        seedWorkspace,
        loadFromJsonData,
        markExported,
        clearAll,
        buildExportEnvelope,
        validateImportJson,
        createLocalDataSdk,
        setLocalModeActive,
        syncBeforeUnloadGuard,
        getMetaCached: () => ({ ..._memoryMeta }),
        computeCounts,
    };
})();

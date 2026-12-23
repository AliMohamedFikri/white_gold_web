/* ============================================================================
 * White Gold (الذهب الأبيض) — Core Android-Parity Domain Engine
 * Implements: UiFormatters, ThemeManager, SessionManager, DrivePrefsManager,
 *             CostingCalculator, ProfileTimelineResolver, ExchangeRateManager,
 *             HistoryAggregator, PricingUtils, and DebugPreviewData.
 * ============================================================================ */
(function () {
    'use strict';

    const DEFAULT_CATEGORIES_LTR = ['سليب', 'شورت', 'كلسون', 'كم', 'نصف كم', 'حماله'];
    const FALLBACK_CATEGORY_PRIORITY_RTL = ['حماله', 'نصف كم', 'كم', 'كلسون', 'شورت', 'سليب'];

    /* ── Local Storage Safe Helpers ── */
    function lsGet(key, fallback = null) {
        try {
            const v = localStorage.getItem(key);
            return v === null ? fallback : v;
        } catch { return fallback; }
    }
    function lsSet(key, val) {
        try { localStorage.setItem(key, val); } catch { /* ignore */ }
    }
    function lsDel(key) {
        try { localStorage.removeItem(key); } catch { /* ignore */ }
    }
    function lsJson(key, fallback) {
        try {
            const raw = lsGet(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch { return fallback; }
    }

    /* ── Date Helpers (Canonical ISO YYYY-MM-DD, timezone-safe) ── */
    function toDayKey(dateOrMs) {
        const d = dateOrMs instanceof Date ? dateOrMs : new Date(dateOrMs);
        if (isNaN(d.getTime())) return '';
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    function parseDayKey(dayKey) {
        if (!dayKey || typeof dayKey !== 'string') return null;
        const m = dayKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!m) return null;
        return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
    }

    function addDaysToKey(dayKey, delta) {
        const d = parseDayKey(dayKey);
        if (!d) return '';
        d.setDate(d.getDate() + delta);
        return toDayKey(d);
    }

    function toShortDayMonth(dayKey) {
        if (!dayKey) return '';
        const m = dayKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (!m) return dayKey;
        return `${m[3]}/${m[2]}`;
    }

    function formatTimestamp(ms) {
        if (!ms) return '—';
        const d = new Date(ms);
        if (isNaN(d.getTime())) return '—';
        const hh = String(d.getHours()).padStart(2, '0');
        const mm = String(d.getMinutes()).padStart(2, '0');
        return `${toDayKey(d)} • ${hh}:${mm}`;
    }

    /* ── UiFormatters (Arabic pluralization, Western digits, tabular currency, BiDi) ── */
    const UiFormatters = {
        formatCurrency(value) {
            const n = Number(value);
            if (!Number.isFinite(n)) return '0.00 ج.م';
            const safe = Object.is(n, -0) ? 0 : n;
            const formatted = safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
            return `${this.isolateLtr(formatted)} ج.م`;
        },
        formatNumber2(value) {
            const n = Number(value);
            if (!Number.isFinite(n)) return '—';
            const safe = Object.is(n, -0) ? 0 : n;
            return this.isolateLtr(safe.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
        },
        formatRate2(value) {
            const n = Number(value);
            if (!Number.isFinite(n) || n <= 0) return '—';
            return n.toFixed(2);
        },
        formatRate4(value) {
            const n = Number(value);
            if (!Number.isFinite(n) || n <= 0) return '—';
            return n.toFixed(4);
        },
        isolateLtr(text) {
            return `\u2066${String(text ?? '')}\u2069`;
        },
        formatDollarEquationHtml(rate4) {
            const num = this.formatRate4(rate4);
            return `<span dir="rtl" class="wg-tabular inline-flex items-center gap-1.5"><span>1 دولار</span><span>=</span><span class="wg-ltr font-extrabold">${num}</span><span>ج.م</span></span>`;
        },
        formatBillExportDate(dateInput) {
            try {
                const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
                if (isNaN(d.getTime())) return '';
                return new Intl.DateTimeFormat('ar-EG-u-ca-gregory-nu-arab', {
                    day: 'numeric',
                    month: 'long'
                }).format(d);
            } catch {
                return '';
            }
        },
        formatBillExportNumberLines(raw) {
            const str = String(raw || '').trim();
            if (!str) return '';
            const dashIdx = str.indexOf('-');
            if (dashIdx > 0 && str.length > 10) {
                const part1 = str.slice(0, dashIdx + 1);
                const part2 = str.slice(dashIdx + 1);
                return [this.isolateLtr(part1), this.isolateLtr(part2)];
            }
            return [this.isolateLtr(str)];
        },
        formatGregorianMonthArLatn(year, monthIndex0) {
            try {
                return new Intl.DateTimeFormat('ar-EG-u-ca-gregory-nu-latn', {
                    month: 'long',
                    year: 'numeric'
                }).format(new Date(year, monthIndex0, 15));
            } catch {
                return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}`;
            }
        },
        pluralAr(count, forms) {
            // forms = { zero, one, two, few, many }
            const n = Math.abs(Math.floor(Number(count) || 0));
            const mod100 = n % 100;
            if (n === 0) return forms.zero || `0 ${forms.few}`;
            if (n === 1) return forms.one;
            if (n === 2) return forms.two;
            if (mod100 >= 3 && mod100 <= 10) return `${n} ${forms.few}`;
            if (mod100 >= 11 && mod100 <= 99) return `${n} ${forms.many}`;
            return `${n} ${forms.oneBare || forms.many}`;
        },
        billsCount(n) {
            return this.pluralAr(n, { zero: '0 فواتير', one: '1 فاتورة', two: 'فاتورتان', few: 'فواتير', many: 'فاتورة', oneBare: 'فاتورة' });
        },
        customersCount(n) {
            return this.pluralAr(n, { zero: '0 عملاء', one: '1 عميل', two: 'عميلان', few: 'عملاء', many: 'عميلاً', oneBare: 'عميل' });
        },
        modelsCount(n) {
            return this.pluralAr(n, { zero: '0 نماذج', one: '1 نموذج', two: 'نموذجان', few: 'نماذج', many: 'نموذجاً', oneBare: 'نموذج' });
        },
        categoriesCount(n) {
            return this.pluralAr(n, { zero: '0 فئات', one: '1 فئة', two: 'فئتان', few: 'فئات', many: 'فئة', oneBare: 'فئة' });
        },
        sizesCount(n) {
            return this.pluralAr(n, { zero: '0 مقاسات', one: '1 مقاس', two: 'مقاسان', few: 'مقاسات', many: 'مقاساً', oneBare: 'مقاس' });
        },
        itemsCount(n) {
            return this.pluralAr(n, { zero: '0 بنود', one: '1 بند', two: 'بندان', few: 'بنود', many: 'بنداً', oneBare: 'بند' });
        },
        pointsCount(n) {
            return this.pluralAr(n, { zero: '0 نقاط', one: '1 نقطة', two: 'نقطتان', few: 'نقاط', many: 'نقطة', oneBare: 'نقطة' });
        },
        daysCount(n) {
            return this.pluralAr(n, { zero: '0 أيام', one: '1 يوم', two: 'يومان', few: 'أيام', many: 'يوماً', oneBare: 'يوم' });
        },
        yearsCount(n) {
            return this.pluralAr(n, { zero: '0 سنوات', one: 'سنة', two: 'سنتان', few: 'سنوات', many: 'سنة', oneBare: 'سنة' });
        }
    };

    /* ── ThemeManager (UI-only Light / Dark / System; never touches exports) ── */
    const THEME_KEY = 'wg_app_theme_mode';
    const ThemeManager = {
        getMode() {
            const m = lsGet(THEME_KEY, 'system');
            return (m === 'light' || m === 'dark' || m === 'system') ? m : 'system';
        },
        resolve(mode = this.getMode()) {
            if (mode === 'light' || mode === 'dark') return mode;
            if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
            return 'light';
        },
        apply(mode = this.getMode()) {
            const resolved = this.resolve(mode);
            document.documentElement.setAttribute('data-wg-theme', resolved);
            const meta = document.querySelector('meta[name="theme-color"]');
            if (meta) meta.setAttribute('content', resolved === 'dark' ? '#141211' : '#A6181E');
        },
        setMode(mode) {
            const valid = (mode === 'light' || mode === 'dark' || mode === 'system') ? mode : 'system';
            lsSet(THEME_KEY, valid);
            this.apply(valid);
            if (typeof render === 'function') render();
        },
        init() {
            this.apply(this.getMode());
            if (window.matchMedia) {
                const mq = window.matchMedia('(prefers-color-scheme: dark)');
                const onChange = () => { if (this.getMode() === 'system') this.apply('system'); };
                if (mq.addEventListener) mq.addEventListener('change', onChange);
            }
        }
    };

    /* ── SessionManager (90-Day Persistent Login Metadata — No Tokens) ── */
    const SESSION_KEY = 'wg_session_90d_meta';
    const SESSION_DURATION_DAYS = 90;
    const SESSION_DURATION_MS = SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000;
    const SessionManager = {
        get() {
            return lsJson(SESSION_KEY, {
                keepSignedIn90d: true,
                sessionStartedMillis: 0,
                lastActiveMillis: 0,
                profile: null
            });
        },
        save(state) {
            lsSet(SESSION_KEY, JSON.stringify(state));
        },
        getProfile() {
            const p = this.get().profile;
            if (!p || typeof p !== 'object') return null;
            const email = String(p.email || '').trim();
            if (email === 'preview@whitegold.local') return null;
            return {
                name: String(p.name || '').trim(),
                email,
                photoUrl: String(p.photoUrl || '').trim()
            };
        },
        setProfile(profile) {
            const s = this.get();
            if (!profile || typeof profile !== 'object') {
                s.profile = null;
                this.save(s);
                return;
            }
            const email = String(profile.email || '').trim();
            if (email === 'preview@whitegold.local') return;
            s.profile = {
                name: String(profile.name || '').trim(),
                email,
                photoUrl: String(profile.photoUrl || '').trim()
            };
            this.save(s);
        },
        setKeepSignedIn(enabled) {
            const s = this.get();
            s.keepSignedIn90d = !!enabled;
            if (s.keepSignedIn90d && !s.sessionStartedMillis) s.sessionStartedMillis = Date.now();
            this.save(s);
        },
        startOrRenew() {
            const now = Date.now();
            const s = this.get();
            s.sessionStartedMillis = now;
            s.lastActiveMillis = now;
            this.save(s);
        },
        ensureStartedIfMissing() {
            const s = this.get();
            if (!s.sessionStartedMillis) {
                s.sessionStartedMillis = Date.now();
                s.lastActiveMillis = s.sessionStartedMillis;
                this.save(s);
            } else {
                s.lastActiveMillis = Date.now();
                this.save(s);
            }
        },
        isExpired() {
            const s = this.get();
            if (!s.keepSignedIn90d || !s.sessionStartedMillis) return false;
            return (Date.now() - s.sessionStartedMillis) >= SESSION_DURATION_MS;
        },
        remainingDays() {
            const s = this.get();
            if (!s.sessionStartedMillis) return SESSION_DURATION_DAYS;
            const left = Math.max(0, SESSION_DURATION_MS - (Date.now() - s.sessionStartedMillis));
            return Math.ceil(left / (24 * 60 * 60 * 1000));
        },
        remainingFraction() {
            const s = this.get();
            if (!s.sessionStartedMillis) return 1;
            return Math.max(0, Math.min(1, (SESSION_DURATION_MS - (Date.now() - s.sessionStartedMillis)) / SESSION_DURATION_MS));
        },
        clear() {
            const keep = this.get().keepSignedIn90d;
            this.save({ keepSignedIn90d: keep, sessionStartedMillis: 0, lastActiveMillis: 0, profile: null });
        }
    };

    /* ── DrivePrefsManager (Non-Secret Custom File/Folder IDs) ── */
    const DRIVE_PREFS_KEY = 'wg_drive_prefs';
    const DrivePrefsManager = {
        get() {
            return lsJson(DRIVE_PREFS_KEY, {
                customFileId: '',
                customFolderId: '',
                lastActiveFileId: '',
                autoSync: true
            });
        },
        save(patch) {
            const next = { ...this.get(), ...patch };
            lsSet(DRIVE_PREFS_KEY, JSON.stringify(next));
            return next;
        },
        extractDriveId(input) {
            const s = String(input || '').trim();
            if (!s) return '';
            const folderMatch = s.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
            if (folderMatch) return folderMatch[1];
            const fileMatch = s.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
            if (fileMatch) return fileMatch[1];
            const idParam = s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
            if (idParam) return idParam[1];
            const clean = s.replace(/[^a-zA-Z0-9_-]/g, '');
            return clean.length >= 10 ? clean : s;
        }
    };

    /* ── CostingCalculator (6-Stage Garment Costing Pipeline) ── */
    function roundHalf2(n) {
        const num = Number(n);
        if (!Number.isFinite(num)) return 0;
        return Math.round((num + Number.EPSILON) * 100) / 100;
    }

    const CostingCalculator = {
        applyPercentage(base, pct, mode) {
            const b = Number(base) || 0;
            const p = Math.max(0, Number(pct) || 0);
            if (mode === 'yield_loss') {
                const clamped = Math.min(p, 99);
                return b / (1 - clamped / 100);
            }
            return b * (1 + p / 100);
        },
        compute(fabric, sewing, usdRate) {
            const rate = Number(usdRate) || 0;
            const col1Raw = fabric.rawInputMode === 'direct_egp'
                ? (Number(fabric.directRawPriceEgp) || 0)
                : ((Number(fabric.yarnPriceUsd) || 0) * rate) + (Number(fabric.weavingCostEgp) || 0);
            const stage1 = this.applyPercentage(col1Raw, fabric.weightLossPercent, fabric.lossCalcMode || 'yield_loss') + (Number(fabric.dyeingCostPerKg) || 0);
            const afterDyeing = this.applyPercentage(stage1, fabric.stageTwoPercent, fabric.stageTwoCalcMode || 'yield_loss') + (Number(fabric.stageTwoFixedEgp) || 0);
            const afterCutting = this.applyPercentage(afterDyeing, sewing.cuttingLossPercent, sewing.cuttingCalcMode || 'yield_loss');
            const finished = afterCutting + (Number(sewing.sewingCostPerKg) || 0);
            const trader = sewing.traderMarginMode === 'percent'
                ? finished * (1 + (Number(sewing.traderMarginValue) || 0) / 100)
                : finished + (Number(sewing.traderMarginValue) || 0);
            return {
                rawFabricPrice: roundHalf2(col1Raw),
                afterDyeingStage1Price: roundHalf2(stage1),
                afterDyeingPrice: roundHalf2(afterDyeing),
                afterCuttingPrice: roundHalf2(afterCutting),
                finishedGarmentPrice: roundHalf2(finished),
                traderSellingPrice: roundHalf2(trader)
            };
        }
    };

    /* ── ProfileTimelineResolver (Independent Effective-Date Points, Max 60) ── */
    const MAX_POINTS_PER_PROFILE = 60;
    const ProfileTimelineResolver = {
        getSortedPoints(profile, kind) {
            if (!profile) return [];
            const pts = Array.isArray(profile.effectivePoints) ? profile.effectivePoints.filter(p => p && p.effectiveDate) : [];
            if (pts.length > 0) {
                const map = new Map();
                pts.forEach(p => {
                    const key = String(p.effectiveDate).slice(0, 10);
                    if (/^\d{4}-\d{2}-\d{2}$/.test(key)) {
                        map.set(key, { ...p, effectiveDate: key });
                    }
                });
                return Array.from(map.values()).sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate)).slice(-MAX_POINTS_PER_PROFILE);
            }
            // Synthesize backward-compatible Point 0 from createdAt or today
            const createdKey = profile.createdAt ? toDayKey(new Date(profile.createdAt)) : toDayKey(new Date());
            const baseKey = createdKey || toDayKey(new Date());
            if (kind === 'fabric') {
                return [{
                    id: `p0-${profile.__backendId || 'fab'}`,
                    effectiveDate: baseKey,
                    note: 'نقطة البداية',
                    rawInputMode: profile.rawInputMode || 'usd_formula',
                    yarnPriceUsd: Number(profile.yarnPriceUsd) || 0,
                    weavingCostEgp: Number(profile.weavingCostEgp) || 0,
                    directRawPriceEgp: Number(profile.directRawPriceEgp) || 0,
                    weightLossPercent: Number(profile.weightLossPercent) || 0,
                    lossCalcMode: profile.lossCalcMode || 'yield_loss',
                    dyeingCostPerKg: Number(profile.dyeingCostPerKg) || 0,
                    stageTwoPercent: Number(profile.stageTwoPercent) || 0,
                    stageTwoFixedEgp: Number(profile.stageTwoFixedEgp) || 0,
                    stageTwoCalcMode: profile.stageTwoCalcMode || 'yield_loss'
                }];
            }
            return [{
                id: `p0-${profile.__backendId || 'sew'}`,
                effectiveDate: baseKey,
                note: 'نقطة البداية',
                cuttingLossPercent: Number(profile.cuttingLossPercent) || 0,
                cuttingCalcMode: profile.cuttingCalcMode || 'yield_loss',
                sewingCostPerKg: Number(profile.sewingCostPerKg) || 0,
                traderMarginMode: profile.traderMarginMode || 'fixed',
                traderMarginValue: Number(profile.traderMarginValue) || 0
            }];
        },
        syncTopLevelFromLatest(profile, kind) {
            const sorted = this.getSortedPoints(profile, kind);
            const latest = sorted[sorted.length - 1];
            if (!latest) return profile;
            if (kind === 'fabric') {
                return {
                    ...profile,
                    rawInputMode: latest.rawInputMode,
                    yarnPriceUsd: Number(latest.yarnPriceUsd) || 0,
                    weavingCostEgp: Number(latest.weavingCostEgp) || 0,
                    directRawPriceEgp: Number(latest.directRawPriceEgp) || 0,
                    weightLossPercent: Number(latest.weightLossPercent) || 0,
                    lossCalcMode: latest.lossCalcMode || 'yield_loss',
                    dyeingCostPerKg: Number(latest.dyeingCostPerKg) || 0,
                    stageTwoPercent: Number(latest.stageTwoPercent) || 0,
                    stageTwoFixedEgp: Number(latest.stageTwoFixedEgp) || 0,
                    stageTwoCalcMode: latest.stageTwoCalcMode || 'yield_loss',
                    effectivePoints: sorted
                };
            }
            return {
                ...profile,
                cuttingLossPercent: Number(latest.cuttingLossPercent) || 0,
                cuttingCalcMode: latest.cuttingCalcMode || 'yield_loss',
                sewingCostPerKg: Number(latest.sewingCostPerKg) || 0,
                traderMarginMode: latest.traderMarginMode || 'fixed',
                traderMarginValue: Number(latest.traderMarginValue) || 0,
                effectivePoints: sorted
            };
        },
        getBadgeData(profile, kind) {
            const pts = this.getSortedPoints(profile, kind);
            return {
                count: pts.length,
                countLabel: UiFormatters.pointsCount(pts.length),
                startDate: pts.length ? pts[0].effectiveDate : ''
            };
        },
        getDisplayedTimelinePoints(profile, kind, sortDir = 'DESC') {
            const asc = this.getSortedPoints(profile, kind);
            const decorated = asc.map((pt, idx) => {
                const isLatestActive = idx === asc.length - 1;
                const nextPt = asc[idx + 1];
                const endDateText = isLatestActive ? 'الآن' : addDaysToKey(nextPt.effectiveDate, -1);
                return { point: pt, endDateText, isLatestActive };
            });
            return sortDir === 'ASC' ? decorated : decorated.reverse();
        },
        resolveAtDate(profile, kind, dayKey) {
            const pts = this.getSortedPoints(profile, kind);
            if (!pts.length) return { point: null, earliest: null };
            let match = null;
            for (let i = 0; i < pts.length; i++) {
                if (pts[i].effectiveDate <= dayKey) match = pts[i];
                else break;
            }
            return { point: match, earliest: pts[0].effectiveDate };
        }
    };

    /* ── ExchangeRateManager (3-API Live + 10-Day & 3-Year / 1,095-Day Cache) ── */
    const FX_KEY = 'wg_exchange_rate_cache_v2';
    const FULL_HISTORY_DAYS = 1095;
    const MIN_FULL_CACHE_DAYS = 950;

    function buildDeterministicSampleHistory(daysCount = FULL_HISTORY_DAYS, endDayKey = toDayKey(new Date())) {
        const end = parseDayKey(endDayKey) || new Date();
        const points = [];
        // Smooth realistic historical curve anchored around 48.20 (3y ago) -> 53.8743 (today)
        const baseEnd = 53.8743;
        const baseStart = 47.45;
        for (let i = daysCount - 1; i >= 0; i--) {
            const d = new Date(end.getTime());
            d.setDate(d.getDate() - i);
            const t = (daysCount - 1 - i) / Math.max(1, daysCount - 1);
            const wave1 = Math.sin(i * 0.09) * 0.34;
            const wave2 = Math.cos(i * 0.023) * 0.62;
            const drift = baseStart + (baseEnd - baseStart) * Math.pow(t, 0.85);
            const rate = i === 0 ? baseEnd : Math.max(30.5, Number((drift + wave1 + wave2).toFixed(4)));
            const dk = toDayKey(d);
            points.push({
                dayKey: dk,
                dateLabel: toShortDayMonth(dk),
                rate,
                source: i < 10 ? 'معاينة محلية' : 'سجل معاينة',
                isRecordedLive: false
            });
        }
        return points;
    }

    const ExchangeRateManager = {
        getCache() {
            const def = {
                rate: 0,
                lastFetchedMillis: 0,
                lastFetchedDayKey: '',
                sourceName: '',
                hasLiveRate: false,
                providerQuotes: [],
                history10Days: [],
                fullHistory: [],
                fullHistoryFetchedMillis: 0
            };
            const cached = lsJson(FX_KEY, null);
            return cached ? { ...def, ...cached } : def;
        },
        saveCache(cache) {
            lsSet(FX_KEY, JSON.stringify(cache));
        },
        async _fetchJson(url, timeoutMs = 12000) {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), timeoutMs);
            try {
                const res = await fetch(url, { signal: ctrl.signal });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return await res.json();
            } finally {
                clearTimeout(timer);
            }
        },
        async refreshLiveAnd10Days(isPreview = false) {
            const todayKey = toDayKey(new Date());
            if (isPreview) {
                const hist = buildDeterministicSampleHistory(FULL_HISTORY_DAYS, todayKey);
                const last10 = hist.slice(-10);
                const latest = last10[last10.length - 1];
                return {
                    rate: latest.rate,
                    lastFetchedMillis: Date.now(),
                    lastFetchedDayKey: todayKey,
                    sourceName: 'وضع المعاينة التجريبي',
                    hasLiveRate: false,
                    isPreviewOffline: true,
                    providerQuotes: [],
                    history10Days: last10,
                    fullHistory: hist,
                    fullHistoryFetchedMillis: Date.now()
                };
            }

            const cache = this.getCache();
            const fromKey = addDaysToKey(todayKey, -9);

            const [erRes, ffLatestRes, ffHistRes, curRes] = await Promise.allSettled([
                this._fetchJson('https://open.er-api.com/v6/latest/USD'),
                this._fetchJson('https://api.frankfurter.dev/v2/rates?base=USD&quotes=EGP'),
                this._fetchJson(`https://api.frankfurter.dev/v2/rates?base=USD&quotes=EGP&from=${fromKey}&to=${todayKey}`),
                this._fetchJson('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json')
                    .catch(() => this._fetchJson('https://latest.currency-api.pages.dev/v1/currencies/usd.json'))
            ]);

            const providerQuotes = [];
            let primaryRate = 0;
            let primarySource = '';

            if (erRes.status === 'fulfilled' && erRes.value?.rates?.EGP) {
                const r = Number(erRes.value.rates.EGP);
                if (Number.isFinite(r) && r > 0) {
                    providerQuotes.push({ name: 'ExchangeRate-API', rate: r, updated: erRes.value.time_last_update_utc || todayKey });
                    primaryRate = r;
                    primarySource = 'ExchangeRate-API';
                }
            }
            if (ffLatestRes.status === 'fulfilled' && Array.isArray(ffLatestRes.value)) {
                const match = ffLatestRes.value.find(x => x.quote === 'EGP' || x.currency === 'EGP');
                const r = Number(match?.rate);
                if (Number.isFinite(r) && r > 0) {
                    providerQuotes.push({ name: 'Frankfurter v2', rate: r, updated: match?.date || todayKey });
                    if (!primaryRate) { primaryRate = r; primarySource = 'Frankfurter v2'; }
                }
            }
            if (curRes.status === 'fulfilled' && curRes.value?.usd?.egp) {
                const r = Number(curRes.value.usd.egp);
                if (Number.isFinite(r) && r > 0) {
                    providerQuotes.push({ name: 'Currency-API', rate: r, updated: curRes.value.date || todayKey });
                    if (!primaryRate) { primaryRate = r; primarySource = 'Currency-API'; }
                }
            }

            const ffMap = new Map();
            if (ffHistRes.status === 'fulfilled' && Array.isArray(ffHistRes.value)) {
                ffHistRes.value.forEach(item => {
                    const dk = String(item.date || '').slice(0, 10);
                    const r = Number(item.rate);
                    if (dk && Number.isFinite(r) && r > 0) ffMap.set(dk, r);
                });
            }

            const cachedMap = new Map();
            (cache.history10Days || []).forEach(p => cachedMap.set(p.dayKey, p));
            (cache.fullHistory || []).forEach(p => { if (!cachedMap.has(p.dayKey)) cachedMap.set(p.dayKey, p); });

            const history10 = [];
            let lastKnown = primaryRate || cache.rate || 0;
            for (let daysAgo = 9; daysAgo >= 0; daysAgo--) {
                const dk = addDaysToKey(todayKey, -daysAgo);
                if (daysAgo === 0 && primaryRate > 0) {
                    history10.push({ dayKey: dk, dateLabel: toShortDayMonth(dk), rate: primaryRate, source: primarySource, isRecordedLive: true });
                    lastKnown = primaryRate;
                    continue;
                }
                const prevLive = cachedMap.get(dk);
                if (prevLive?.isRecordedLive && prevLive.rate > 0) {
                    history10.push(prevLive);
                    lastKnown = prevLive.rate;
                    continue;
                }
                if (ffMap.has(dk)) {
                    const r = ffMap.get(dk);
                    history10.push({ dayKey: dk, dateLabel: toShortDayMonth(dk), rate: r, source: 'Frankfurter v2', isRecordedLive: false });
                    lastKnown = r;
                    continue;
                }
                if (prevLive && prevLive.rate > 0) {
                    history10.push(prevLive);
                    lastKnown = prevLive.rate;
                    continue;
                }
                if (lastKnown > 0) {
                    history10.push({ dayKey: dk, dateLabel: toShortDayMonth(dk), rate: lastKnown, source: 'أقرب سعر متاح', isRecordedLive: false });
                }
            }

            // Backfill any missing leading days with first valid rate
            const firstValid = history10.find(p => p.rate > 0)?.rate || primaryRate || cache.rate || 0;
            const normalized10 = [];
            for (let daysAgo = 9; daysAgo >= 0; daysAgo--) {
                const dk = addDaysToKey(todayKey, -daysAgo);
                const found = history10.find(p => p.dayKey === dk);
                if (found) normalized10.push(found);
                else if (firstValid > 0) normalized10.push({ dayKey: dk, dateLabel: toShortDayMonth(dk), rate: firstValid, source: 'أقرب سعر متاح', isRecordedLive: false });
            }

            const hasLive = primaryRate > 0;
            const nextCache = {
                ...cache,
                rate: hasLive ? primaryRate : (cache.rate || firstValid),
                lastFetchedMillis: hasLive ? Date.now() : cache.lastFetchedMillis,
                lastFetchedDayKey: hasLive ? todayKey : cache.lastFetchedDayKey,
                sourceName: hasLive ? primarySource : (cache.sourceName || 'مخزن محلي'),
                hasLiveRate: hasLive || cache.hasLiveRate,
                providerQuotes: providerQuotes.length > 0 ? providerQuotes : (cache.providerQuotes || []),
                history10Days: normalized10.length > 0 ? normalized10 : (cache.history10Days || [])
            };

            // Merge recorded live today into fullHistory cache
            if (hasLive && Array.isArray(nextCache.fullHistory) && nextCache.fullHistory.length > 0) {
                const map = new Map(nextCache.fullHistory.map(p => [p.dayKey, p]));
                normalized10.forEach(p => {
                    const ex = map.get(p.dayKey);
                    if (!ex || p.isRecordedLive || !ex.isRecordedLive) map.set(p.dayKey, p);
                });
                nextCache.fullHistory = Array.from(map.values()).sort((a, b) => a.dayKey.localeCompare(b.dayKey)).slice(-FULL_HISTORY_DAYS);
            }

            this.saveCache(nextCache);
            return nextCache;
        },
        async fetchFull3YearHistory(isPreview = false, force = false) {
            const todayKey = toDayKey(new Date());
            if (isPreview) {
                const hist = buildDeterministicSampleHistory(FULL_HISTORY_DAYS, todayKey);
                return { fullHistory: hist, fullHistoryFetchedMillis: Date.now(), isPreviewOffline: true };
            }

            const cache = this.getCache();
            const isFresh = cache.fullHistory.length >= MIN_FULL_CACHE_DAYS && (Date.now() - cache.fullHistoryFetchedMillis) < 12 * 3600 * 1000;
            if (!force && isFresh) return cache;

            const fromKey = addDaysToKey(todayKey, -(FULL_HISTORY_DAYS - 1));
            const ffData = await this._fetchJson(`https://api.frankfurter.dev/v2/rates?base=USD&quotes=EGP&from=${fromKey}&to=${todayKey}`, 15000);
            const ffMap = new Map();
            if (Array.isArray(ffData)) {
                ffData.forEach(item => {
                    const dk = String(item.date || '').slice(0, 10);
                    const r = Number(item.rate);
                    if (dk && Number.isFinite(r) && r > 0) ffMap.set(dk, r);
                });
            }

            const prevMap = new Map();
            (cache.fullHistory || []).forEach(p => prevMap.set(p.dayKey, p));
            (cache.history10Days || []).forEach(p => {
                const ex = prevMap.get(p.dayKey);
                if (!ex || p.isRecordedLive) prevMap.set(p.dayKey, p);
            });

            const merged = [];
            let carry = 0;
            for (let daysAgo = FULL_HISTORY_DAYS - 1; daysAgo >= 0; daysAgo--) {
                const dk = addDaysToKey(todayKey, -daysAgo);
                const prev = prevMap.get(dk);
                if (prev?.isRecordedLive && prev.rate > 0) {
                    merged.push(prev);
                    carry = prev.rate;
                } else if (ffMap.has(dk)) {
                    const r = ffMap.get(dk);
                    merged.push({ dayKey: dk, dateLabel: toShortDayMonth(dk), rate: r, source: 'Frankfurter v2', isRecordedLive: false });
                    carry = r;
                } else if (prev && prev.rate > 0) {
                    merged.push(prev);
                    carry = prev.rate;
                } else {
                    merged.push({ dayKey: dk, dateLabel: toShortDayMonth(dk), rate: carry, source: 'أقرب سعر متاح', isRecordedLive: false });
                }
            }

            // Backfill leading zeroes
            const firstPos = merged.find(p => p.rate > 0)?.rate || cache.rate || 0;
            let fill = firstPos;
            for (let i = 0; i < merged.length; i++) {
                if (merged[i].rate > 0) fill = merged[i].rate;
                else merged[i].rate = fill;
            }

            const nextCache = {
                ...cache,
                fullHistory: merged,
                fullHistoryFetchedMillis: Date.now()
            };
            this.saveCache(nextCache);
            return nextCache;
        }
    };

    /* ── HistoryAggregator (1Y/2Y/3Y Ranges + D/W/M/Y Averages + Sort Toggle) ── */
    const HISTORY_RANGES = {
        ONE_YEAR: { key: 'ONE_YEAR', label: 'سنة', days: 365 },
        TWO_YEARS: { key: 'TWO_YEARS', label: 'سنتان', days: 730 },
        THREE_YEARS: { key: 'THREE_YEARS', label: '3 سنوات', days: 1095 }
    };

    function getSaturdayStartKey(dayKey) {
        const d = parseDayKey(dayKey);
        if (!d) return dayKey;
        const jsDay = d.getDay(); // 0=Sun..6=Sat
        const offsetToSat = (jsDay + 1) % 7;
        d.setDate(d.getDate() - offsetToSat);
        return toDayKey(d);
    }

    const HistoryAggregator = {
        filterByRange(points, rangeKey = 'THREE_YEARS') {
            const range = HISTORY_RANGES[rangeKey] || HISTORY_RANGES.THREE_YEARS;
            if (!Array.isArray(points) || points.length === 0) return [];
            const sorted = [...points].sort((a, b) => a.dayKey.localeCompare(b.dayKey));
            return sorted.slice(-range.days);
        },
        resolveDailyCost(dayKey, usdRate, fabricProfile, sewingProfile, manualOverrides = []) {
            const manual = (manualOverrides || []).find(e => e.dayKey === dayKey || (e.dateLabel === toShortDayMonth(dayKey) && e.dayKey && e.dayKey.startsWith(dayKey.slice(0, 4))));
            if (manual) {
                return {
                    isManual: true,
                    manualEntry: manual,
                    entry: manual,
                    usdRateUsed: Number(manual.usdRateUsed) || usdRate,
                    missingFabricEarliest: null,
                    missingSewingEarliest: null,
                    fabricPointDate: manual.fabricPointDate || null,
                    sewingPointDate: manual.sewingPointDate || null
                };
            }
            const fabRes = ProfileTimelineResolver.resolveAtDate(fabricProfile, 'fabric', dayKey);
            const sewRes = ProfileTimelineResolver.resolveAtDate(sewingProfile, 'sewing', dayKey);
            if (!fabRes.point || !sewRes.point) {
                return {
                    isManual: false,
                    manualEntry: null,
                    entry: null,
                    usdRateUsed: usdRate,
                    missingFabricEarliest: fabRes.point ? null : fabRes.earliest,
                    missingSewingEarliest: sewRes.point ? null : sewRes.earliest,
                    fabricPointDate: fabRes.point?.effectiveDate || null,
                    sewingPointDate: sewRes.point?.effectiveDate || null
                };
            }
            const computed = CostingCalculator.compute(fabRes.point, sewRes.point, usdRate);
            return {
                isManual: false,
                manualEntry: null,
                entry: {
                    dayKey,
                    dateLabel: toShortDayMonth(dayKey),
                    usdRateUsed: usdRate,
                    fabricProfileId: fabricProfile?.__backendId || '',
                    fabricProfileName: fabricProfile?.name || '',
                    sewingProfileId: sewingProfile?.__backendId || '',
                    sewingProfileName: sewingProfile?.name || '',
                    ...computed
                },
                usdRateUsed: usdRate,
                missingFabricEarliest: null,
                missingSewingEarliest: null,
                fabricPointDate: fabRes.point.effectiveDate,
                sewingPointDate: sewRes.point.effectiveDate
            };
        },
        _groupBuckets(points, granularity) {
            const map = new Map();
            points.forEach(pt => {
                let bKey = pt.dayKey;
                let title = pt.dayKey;
                if (granularity === 'WEEKLY') {
                    bKey = getSaturdayStartKey(pt.dayKey);
                    title = `${bKey}`;
                } else if (granularity === 'MONTHLY') {
                    bKey = pt.dayKey.slice(0, 7);
                    const [y, m] = bKey.split('-').map(Number);
                    title = UiFormatters.formatGregorianMonthArLatn(y, m - 1);
                } else if (granularity === 'YEARLY') {
                    bKey = pt.dayKey.slice(0, 4);
                    title = `عام ${bKey}`;
                }
                if (!map.has(bKey)) map.set(bKey, { key: bKey, title, items: [] });
                map.get(bKey).items.push(pt);
            });
            return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
        },
        aggregateRates(rawPoints, rangeKey = 'THREE_YEARS', granularity = 'DAILY', sortDir = 'DESC') {
            const filtered = this.filterByRange(rawPoints, rangeKey);
            const buckets = this._groupBuckets(filtered, granularity);
            const rowsAsc = buckets.map((b, idx) => {
                const rates = b.items.map(x => Number(x.rate)).filter(r => r > 0);
                const avg = rates.length ? rates.reduce((s, r) => s + r, 0) / rates.length : 0;
                const min = rates.length ? Math.min(...rates) : 0;
                const max = rates.length ? Math.max(...rates) : 0;
                const prevBucket = idx > 0 ? buckets[idx - 1] : null;
                let delta = 0;
                if (prevBucket) {
                    const pr = prevBucket.items.map(x => Number(x.rate)).filter(r => r > 0);
                    const pAvg = pr.length ? pr.reduce((s, r) => s + r, 0) / pr.length : 0;
                    delta = pAvg > 0 ? avg - pAvg : 0;
                }
                const subtitle = granularity === 'DAILY'
                    ? (b.items[0]?.source || '')
                    : `${UiFormatters.daysCount(b.items.length)}`;
                return {
                    key: b.key,
                    title: granularity === 'DAILY' ? b.key : b.title,
                    subtitle,
                    avgRate: avg,
                    minRate: min,
                    maxRate: max,
                    deltaVsPrev: delta,
                    daysCount: b.items.length,
                    isCurrentPeriod: idx === buckets.length - 1
                };
            });

            const allRates = filtered.map(x => Number(x.rate)).filter(r => r > 0);
            const kpis = {
                latest: allRates.length ? allRates[allRates.length - 1] : 0,
                avg: allRates.length ? allRates.reduce((s, r) => s + r, 0) / allRates.length : 0,
                high: allRates.length ? Math.max(...allRates) : 0,
                low: allRates.length ? Math.min(...allRates) : 0
            };
            return {
                kpis,
                rows: sortDir === 'ASC' ? rowsAsc : [...rowsAsc].reverse()
            };
        },
        aggregateCosting(rawPoints, fabricProfile, sewingProfile, manualOverrides, rangeKey = 'THREE_YEARS', granularity = 'DAILY', sortDir = 'DESC') {
            const filtered = this.filterByRange(rawPoints, rangeKey);
            const resolvedDaily = filtered.map(pt => ({
                dayKey: pt.dayKey,
                rate: pt.rate,
                resolved: this.resolveDailyCost(pt.dayKey, pt.rate, fabricProfile, sewingProfile, manualOverrides)
            }));
            const buckets = this._groupBuckets(resolvedDaily, granularity);
            const rowsAsc = buckets.map((b, idx) => {
                const rates = b.items.map(x => Number(x.rate)).filter(r => r > 0);
                const avgUsd = rates.length ? rates.reduce((s, r) => s + r, 0) / rates.length : 0;
                const minUsd = rates.length ? Math.min(...rates) : 0;
                const maxUsd = rates.length ? Math.max(...rates) : 0;
                const active = b.items.filter(x => !!x.resolved.entry);
                const manualCount = b.items.filter(x => x.resolved.isManual).length;
                const avgOf = (field) => active.length ? roundHalf2(active.reduce((s, x) => s + (Number(x.resolved.entry[field]) || 0), 0) / active.length) : null;
                return {
                    key: b.key,
                    title: granularity === 'DAILY' ? b.key : b.title,
                    totalDays: b.items.length,
                    activeDays: active.length,
                    manualCount,
                    isPartialPeriod: granularity !== 'DAILY' && active.length > 0 && active.length < b.items.length,
                    avgUsd,
                    minUsd,
                    maxUsd,
                    avgRawFabric: avgOf('rawFabricPrice'),
                    avgStage1: avgOf('afterDyeingStage1Price'),
                    avgAfterDyeing: avgOf('afterDyeingPrice'),
                    avgAfterCutting: avgOf('afterCuttingPrice'),
                    avgFinished: avgOf('finishedGarmentPrice'),
                    avgTraderSelling: avgOf('traderSellingPrice'),
                    dailyResolved: granularity === 'DAILY' ? b.items[0].resolved : null,
                    isCurrentPeriod: idx === buckets.length - 1
                };
            });

            const activeAll = resolvedDaily.filter(x => !!x.resolved.entry);
            const avgGlobal = (field) => activeAll.length ? roundHalf2(activeAll.reduce((s, x) => s + (Number(x.resolved.entry[field]) || 0), 0) / activeAll.length) : null;
            return {
                kpis: {
                    periodCount: buckets.length,
                    activeDays: activeAll.length,
                    totalDays: resolvedDaily.length,
                    avgRawFabric: avgGlobal('rawFabricPrice'),
                    avgTraderSelling: avgGlobal('traderSellingPrice'),
                    avgUsd: filtered.length ? filtered.reduce((s, x) => s + (Number(x.rate) || 0), 0) / filtered.length : 0
                },
                rows: sortDir === 'ASC' ? rowsAsc : [...rowsAsc].reverse()
            };
        }
    };

    /* ── PricingUtils (Arabic Key Norm, Smart Sort, Section Boxes, Empty Row Trim) ── */
    const PricingUtils = {
        DEFAULT_CATEGORIES_LTR,
        normalizeArabicCategoryKey(raw) {
            return String(raw || '')
                .trim()
                .replace(/\s+/g, ' ')
                .replace(/ة/g, 'ه')
                .replace(/[أإآ]/g, 'ا')
                .replace(/ى/g, 'ي');
        },
        convertModelUnitPrice(price, modelUnitSystem, invoiceUnitSystem) {
            const p = Number(price) || 0;
            const from = modelUnitSystem === 'piece' ? 'piece' : 'package';
            const to = invoiceUnitSystem === 'piece' ? 'piece' : 'package';
            if (from === to) return p;
            return from === 'package' ? p / 12 : p * 12;
        },
        getNonEmptySizes(model, allSizes) {
            const sizes = Array.isArray(allSizes) ? allSizes : [];
            const cats = Array.isArray(model?.data) ? model.data : [];
            const filtered = sizes.filter(sz =>
                cats.some(cat => {
                    const p = (cat.prices || []).find(pr => parseInt(pr.size, 10) === parseInt(sz, 10));
                    return p && Number(p.price) > 0;
                })
            );
            return filtered.length > 0 ? filtered : sizes;
        },
        findModelForRow(item, allModels, fallbackModel) {
            if (item.sourceModelId) {
                const byId = (allModels || []).find(m => m.__backendId === item.sourceModelId);
                if (byId) return byId;
            }
            if (item.sourceModelName) {
                const active = (allModels || []).find(m => !m.isDeleted && m.pricingModelName === item.sourceModelName);
                if (active) return active;
                const any = (allModels || []).find(m => m.pricingModelName === item.sourceModelName);
                if (any) return any;
            }
            return fallbackModel || null;
        },
        smartSortBillItems(items, allModels, defaultModel) {
            const nonCustom = [];
            const custom = [];
            (items || []).forEach(it => {
                if (it.isCustom) custom.push(it);
                else nonCustom.push(it);
            });

            // Group non-custom by model key keeping first-seen section order
            const sectionOrder = [];
            const sections = new Map();
            nonCustom.forEach(it => {
                const key = it.sourceModelId || it.sourceModelName || defaultModel?.__backendId || defaultModel?.pricingModelName || '__default__';
                if (!sections.has(key)) {
                    sectionOrder.push(key);
                    sections.set(key, []);
                }
                sections.get(key).push(it);
            });

            const sortedNonCustom = [];
            sectionOrder.forEach(secKey => {
                const rows = sections.get(secKey);
                const model = this.findModelForRow(rows[0], allModels, defaultModel);
                const cats = Array.isArray(model?.data) ? model.data : [];
                const catRank = (name) => {
                    const norm = this.normalizeArabicCategoryKey(name);
                    if (cats.length > 0) {
                        const idx = cats.findIndex(c => this.normalizeArabicCategoryKey(c.name) === norm);
                        if (idx >= 0) return (cats.length - 1) - idx; // RTL starting beside المقاس
                    }
                    const fbIdx = FALLBACK_CATEGORY_PRIORITY_RTL.findIndex(k => this.normalizeArabicCategoryKey(k) === norm);
                    if (fbIdx >= 0) return 100 + fbIdx;
                    return 999;
                };
                rows.sort((a, b) => {
                    const ra = catRank(a.category);
                    const rb = catRank(b.category);
                    if (ra !== rb) return ra - rb;
                    if (a.category !== b.category) return String(a.category).localeCompare(String(b.category), 'ar');
                    const sa = parseInt(a.size, 10);
                    const sb = parseInt(b.size, 10);
                    const aNum = Number.isFinite(sa);
                    const bNum = Number.isFinite(sb);
                    if (aNum && bNum) return sa - sb;
                    if (aNum) return -1;
                    if (bNum) return 1;
                    return String(a.size).localeCompare(String(b.size));
                });
                sortedNonCustom.push(...rows);
            });

            return [...sortedNonCustom, ...custom];
        },
        groupBillSections(items, defaultModel) {
            const sections = [];
            const secMap = new Map();
            const customRows = [];
            (items || []).forEach((item, originalIndex) => {
                if (item.isCustom) {
                    customRows.push({ item, originalIndex });
                    return;
                }
                const mId = item.sourceModelId || defaultModel?.__backendId || '';
                const mName = item.sourceModelName || defaultModel?.pricingModelName || 'نموذج غير محدد';
                const key = mId || mName;
                if (!secMap.has(key)) {
                    const sec = { key, modelId: mId, modelName: mName, rows: [], subtotal: 0, slotIndex: sections.length % 5 };
                    secMap.set(key, sec);
                    sections.push(sec);
                }
                const s = secMap.get(key);
                s.rows.push({ item, originalIndex });
                s.subtotal += Number(item.total) || 0;
            });
            return { sections, customRows };
        },
        previewReprice(rows, newModel, invoiceUnitSystem) {
            let repricedCount = 0;
            let unmatchedCount = 0;
            const cats = Array.isArray(newModel?.data) ? newModel.data : [];
            const newUnitSys = newModel?.unitSystem === 'piece' ? 'piece' : 'package';
            const results = (rows || []).map(row => {
                if (row.isCustom) return { row, matched: false };
                const rowNorm = this.normalizeArabicCategoryKey(row.category);
                let cat = cats.find(c => c.name === row.category);
                if (!cat) cat = cats.find(c => this.normalizeArabicCategoryKey(c.name) === rowNorm);
                const sz = parseInt(row.size, 10);
                const pEntry = cat && Number.isFinite(sz) ? (cat.prices || []).find(p => parseInt(p.size, 10) === sz && Number(p.price) > 0) : null;
                if (pEntry) {
                    repricedCount++;
                    const newPrice = this.convertModelUnitPrice(pEntry.price, newUnitSys, invoiceUnitSystem);
                    return { row, matched: true, newPrice, matchedCategory: cat.name };
                }
                unmatchedCount++;
                return { row, matched: false };
            });
            return { repricedCount, unmatchedCount, results };
        }
    };

    /* ── Offline Preview Sample Data (Mirrors Android DebugPreviewController) ── */
    function buildDefaultProfiles() {
        const nowIso = new Date().toISOString();
        const fabric = {
            __backendId: 'fab-default-1',
            type: 'fabricProfile',
            name: 'مصنع النيل للغزل والنسيج',
            rawInputMode: 'usd_formula',
            yarnPriceUsd: 3.85,
            weavingCostEgp: 40,
            directRawPriceEgp: 0,
            weightLossPercent: 6,
            lossCalcMode: 'yield_loss',
            dyeingCostPerKg: 35,
            stageTwoPercent: 4,
            stageTwoFixedEgp: 8,
            stageTwoCalcMode: 'yield_loss',
            defaultProfile: true,
            createdAt: '2024-12-01T08:00:00.000Z',
            updatedAt: nowIso,
            effectivePoints: [
                {
                    id: 'fp-2024-12', effectiveDate: '2024-12-01', note: 'التعاقد الأساسي 2024',
                    rawInputMode: 'usd_formula', yarnPriceUsd: 3.55, weavingCostEgp: 34, directRawPriceEgp: 0,
                    weightLossPercent: 6, lossCalcMode: 'yield_loss', dyeingCostPerKg: 30,
                    stageTwoPercent: 4, stageTwoFixedEgp: 6, stageTwoCalcMode: 'yield_loss'
                },
                {
                    id: 'fp-2025-11', effectiveDate: '2025-11-15', note: 'تعديل تكلفة الصباغة',
                    rawInputMode: 'usd_formula', yarnPriceUsd: 3.70, weavingCostEgp: 38, directRawPriceEgp: 0,
                    weightLossPercent: 6, lossCalcMode: 'yield_loss', dyeingCostPerKg: 33,
                    stageTwoPercent: 4, stageTwoFixedEgp: 7, stageTwoCalcMode: 'yield_loss'
                },
                {
                    id: 'fp-2026-10', effectiveDate: '2026-10-01', note: 'تحديث موسم شتاء 2026',
                    rawInputMode: 'usd_formula', yarnPriceUsd: 3.85, weavingCostEgp: 40, directRawPriceEgp: 0,
                    weightLossPercent: 6, lossCalcMode: 'yield_loss', dyeingCostPerKg: 35,
                    stageTwoPercent: 4, stageTwoFixedEgp: 8, stageTwoCalcMode: 'yield_loss'
                }
            ]
        };
        const sewing = {
            __backendId: 'sew-default-1',
            type: 'sewingProfile',
            name: 'ورشة الذهب الأبيض للتشطيب',
            cuttingLossPercent: 7,
            cuttingCalcMode: 'yield_loss',
            sewingCostPerKg: 95,
            traderMarginMode: 'fixed',
            traderMarginValue: 18,
            defaultProfile: true,
            createdAt: '2024-12-01T08:00:00.000Z',
            updatedAt: nowIso,
            effectivePoints: [
                {
                    id: 'sp-2024-12', effectiveDate: '2024-12-01', note: 'مصنعية البداية',
                    cuttingLossPercent: 6.5, cuttingCalcMode: 'yield_loss', sewingCostPerKg: 82,
                    traderMarginMode: 'fixed', traderMarginValue: 15
                },
                {
                    id: 'sp-2026-04', effectiveDate: '2026-04-01', note: 'زيادة أجور التشغيل',
                    cuttingLossPercent: 7, cuttingCalcMode: 'yield_loss', sewingCostPerKg: 95,
                    traderMarginMode: 'fixed', traderMarginValue: 18
                }
            ]
        };
        return { fabric, sewing };
    }

    function buildSampleWorkspaceData() {
        const { fabric, sewing } = buildDefaultProfiles();
        const sizesA = [26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48, 50, 52, 54, 56];
        const mkCat = (name, base) => ({
            name,
            prices: sizesA.map((s, idx) => ({ size: s, price: base + idx * 25 }))
        });
        const modelA = {
            __backendId: 'model-sample-a',
            createdAt: '2026-10-25T10:00:00.000Z',
            updatedAt: '2026-12-18T10:00:00.000Z',
            isDeleted: false,
            archived: false,
            pricingModelData: JSON.stringify({
                sizes: sizesA,
                unitSystem: 'package',
                categories: [
                    mkCat('سليب', 150),
                    mkCat('شورت', 190),
                    mkCat('كلسون', 240),
                    mkCat('كم', 290),
                    mkCat('نصف كم', 260),
                    mkCat('حماله', 180)
                ]
            })
        };
        const modelB = {
            __backendId: 'model-sample-b',
            createdAt: '2026-11-01T10:00:00.000Z',
            updatedAt: '2026-12-15T10:00:00.000Z',
            isDeleted: false,
            archived: false,
            pricingModelData: JSON.stringify({
                sizes: [42, 44, 46, 48, 50, 52, 54, 56],
                unitSystem: 'package',
                categories: [
                    { name: 'سليب', prices: [42, 44, 46, 48, 50, 52, 54, 56].map((s, i) => ({ size: s, price: 320 + i * 30 })) },
                    { name: 'شورت', prices: [42, 44, 46, 48, 50, 52, 54, 56].map((s, i) => ({ size: s, price: 370 + i * 30 })) },
                    { name: 'نصف كم', prices: [42, 44, 46, 48, 50, 52, 54, 56].map((s, i) => ({ size: s, price: 490 + i * 35 })) },
                    { name: 'حماله', prices: [42, 44, 46, 48, 50, 52, 54, 56].map((s, i) => ({ size: s, price: 390 + i * 28 })) }
                ]
            })
        };
        const archivedModel = {
            __backendId: 'model-sample-arch',
            createdAt: '2025-05-10T10:00:00.000Z',
            updatedAt: '2025-11-02T10:00:00.000Z',
            isDeleted: true,
            archived: true,
            pricingModelData: JSON.stringify({
                sizes: [42, 44, 46, 48],
                unitSystem: 'package',
                categories: [
                    { name: 'سليب', prices: [42, 44, 46, 48].map((s, i) => ({ size: s, price: 240 + i * 20 })) },
                    { name: 'حماله', prices: [42, 44, 46, 48].map((s, i) => ({ size: s, price: 270 + i * 20 })) }
                ]
            })
        };

        return [
            {
                __backendId: 'settings-1',
                type: 'settings',
                companyName: 'الذهب الأبيض',
                companyPhone: '+201212813475',
                companyAddress: 'العاشر من رمضان، الشرقية',
                companyFooter: '© 2026 الذهب الأبيض للملابس الداخلية · جميع الحقوق محفوظة'
            },
            { type: 'pricingModel', pricingModelName: 'A_25-10', data: [modelA] },
            { type: 'pricingModel', pricingModelName: 'B_01-11', data: [modelB] },
            { type: 'pricingModel', pricingModelName: 'C_10-05_قديم', data: [archivedModel] },
            {
                __backendId: 'cust-1', type: 'customer', name: 'محمود عبدالرحمن',
                phone: '+201001112233', address: 'القاهرة — الموسكي', notes: 'عميل جملة رئيسي',
                defaultModelId: 'model-sample-a', defaultModelName: 'A_25-10', defaultUnitSystem: 'package',
                createdAt: '2026-08-01T10:00:00.000Z', updatedAt: '2026-12-19T10:00:00.000Z'
            },
            {
                __backendId: 'cust-2', type: 'customer', name: 'سعيد الجمل',
                phone: '+201223334455', address: 'الإسكندرية — المنشية', notes: '',
                defaultModelId: 'model-sample-b', defaultModelName: 'B_01-11', defaultUnitSystem: 'piece',
                createdAt: '2026-09-12T10:00:00.000Z', updatedAt: '2026-12-17T10:00:00.000Z'
            },
            {
                __backendId: 'bill-1', type: 'bill',
                bn: 'INV-2026-101', bd: '2026-12-20T11:30:00.000Z',
                bc: 'محمود عبدالرحمن', mi: 'model-sample-a', mn: 'A_25-10',
                unitSystem: 'package', displayUnitSystem: 'package',
                bi: [
                    { category: 'حماله', size: 42, quantity: 10, unitPrice: 380, total: 3800, isCustom: false },
                    { category: 'حماله', size: 44, quantity: 12, unitPrice: 405, total: 4860, isCustom: false },
                    { category: 'نصف كم', size: 46, quantity: 8, unitPrice: 510, total: 4080, isCustom: false },
                    { category: 'سليب', size: 42, quantity: 15, unitPrice: 350, total: 5250, isCustom: false }
                ],
                bt: 17990, updatedAt: '2026-12-20T11:30:00.000Z'
            },
            {
                __backendId: 'bill-2', type: 'bill',
                bn: 'INV-2026-102', bd: '2026-12-18T14:15:00.000Z',
                bc: 'سعيد الجمل', mi: 'model-sample-b', mn: 'B_01-11',
                unitSystem: 'package', displayUnitSystem: 'package',
                bi: [
                    { category: 'نصف كم', size: 44, quantity: 10, unitPrice: 525, total: 5250, isCustom: false },
                    { category: 'شورت', size: 46, quantity: 10, unitPrice: 430, total: 4300, isCustom: false },
                    { category: 'خصم - خصم نقدي', size: '—', quantity: 1, unitPrice: -250, total: -250, isCustom: true }
                ],
                bt: 9300, updatedAt: '2026-12-18T14:15:00.000Z'
            },
            fabric,
            sewing
        ];
    }

    /* ── Public Export ── */
    window.WGEngine = {
        DEFAULT_CATEGORIES_LTR,
        toDayKey,
        parseDayKey,
        addDaysToKey,
        toShortDayMonth,
        formatTimestamp,
        UiFormatters,
        ThemeManager,
        SessionManager,
        DrivePrefsManager,
        CostingCalculator,
        ProfileTimelineResolver,
        ExchangeRateManager,
        HISTORY_RANGES,
        HistoryAggregator,
        PricingUtils,
        buildDefaultProfiles,
        buildSampleWorkspaceData,
        buildDeterministicSampleHistory
    };

    // Apply saved Light/Dark/System theme immediately before paint
    ThemeManager.init();
})();

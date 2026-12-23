/* ============================================================================
 * White Gold (الذهب الأبيض) — Android-Parity UI Views & Interactive Flows
 * Matches DESIGN.md, README.md, TECHNICAL.md, and WEB_SYNC_CHANGES.md.
 * ============================================================================ */
(function () {
    'use strict';

    const E = () => window.WGEngine;
    const fmt = () => window.WGEngine.UiFormatters;
    const esc = (s) => (typeof window.escapeHtml === 'function' ? window.escapeHtml(String(s ?? '')) : String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
    const ic = (name, size = 18, color = 'currentColor') => (typeof window.WGIcon === 'function' ? window.WGIcon(name, size, color) : '');

    /* ── Extra UI State stored cleanly under window.wgUi ── */
    const wgUi = window.wgUi = {
        isPreviewMode: false,
        openMenuId: null,
        settingsSection: 'HUB', // HUB | COSTING_PROFILES | FABRIC_PROFILES | SEWING_PROFILES | TIMELINE | WIZARD | APPEARANCE | COMPANY | PNG_QUALITY | MODEL_COLORS | ACCOUNT
        settingsHistory: [],
        // History screens
        fxRange: 'THREE_YEARS',
        fxGranularity: 'DAILY',
        fxSort: 'DESC',
        fxLoading: false,
        fxError: '',
        costRange: 'THREE_YEARS',
        costGranularity: 'DAILY',
        costSort: 'DESC',
        // Profile timeline & wizard
        timelineKind: 'fabric',
        timelineProfileId: null,
        timelineSort: 'DESC',
        wizard: null, // { kind, mode:'profile'|'point', step:1..3, profileId, pointId, data:{...} }
        // Modals
        costingDetailModal: null, // { dayKey, resolved, editing:false }
        periodDetailModal: null,  // { row, granularity }
        repriceModal: null,       // { scope:'section'|'all', sectionKey, sectionModelId, selectedModelId, showArchived:false }
        customerModal: null,      // { open:true, editingId:null }
        // 3-phase new model wizard
        newModelStep: 1,
        newModelStepSize: 2,
        newModelCustomSizeInput: '',
        // Archived lazy load flag
        archivedLoaded: false,
        // Drag-and-drop column manager state
        dragColIdx: null,
        // Bills search
        billSearch: '',
        // Storage UI feedback
        storageExpanded: false,
        // Local state cache for FX
        fxState: null
    };

    function getFxState() {
        if (!wgUi.fxState) {
            wgUi.fxState = E().ExchangeRateManager.getCache();
        }
        return wgUi.fxState;
    }

    /* Close overflow menus when clicking outside */
    document.addEventListener('click', (ev) => {
        if (wgUi.openMenuId && !ev.target.closest('.wg-menu-wrap')) {
            wgUi.openMenuId = null;
            if (typeof render === 'function') render();
        }
    });

    /* Escape closes modals / menus */
    document.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape') {
            let changed = false;
            if (wgUi.openMenuId) { wgUi.openMenuId = null; changed = true; }
            if (wgUi.costingDetailModal) { wgUi.costingDetailModal = null; changed = true; }
            if (wgUi.periodDetailModal) { wgUi.periodDetailModal = null; changed = true; }
            if (wgUi.repriceModal) { wgUi.repriceModal = null; changed = true; }
            if (wgUi.customerModal) { wgUi.customerModal = null; changed = true; }
            if (changed && typeof render === 'function') render();
        }
    });

    /* ── Helper: Ensure Costing Profiles exist in App State ── */
    function getActiveProfiles() {
        const fabList = Array.isArray(appState.fabricProfiles) ? appState.fabricProfiles : [];
        const sewList = Array.isArray(appState.sewingProfiles) ? appState.sewingProfiles : [];
        const defaults = E().buildDefaultProfiles();
        const fabric = fabList.find(p => p.defaultProfile) || fabList[0] || defaults.fabric;
        const sewing = sewList.find(p => p.defaultProfile) || sewList[0] || defaults.sewing;
        return {
            fabric: E().ProfileTimelineResolver.syncTopLevelFromLatest(fabric, 'fabric'),
            sewing: E().ProfileTimelineResolver.syncTopLevelFromLatest(sewing, 'sewing'),
            fabList,
            sewList
        };
    }

    function getManualCostingOverrides() {
        return Array.isArray(appState.costingEntries) ? appState.costingEntries : [];
    }

    async function persistRawPatch(updater) {
        const raw = await window.dataSdk.getRawData();
        const next = updater(Array.isArray(raw) ? raw : []);
        await window.dataSdk.writeRawData(next);
    }

    /* ── Exchange Rate Sync Triggers ── */
    async function refreshExchangeRates(force3Y = false) {
        wgUi.fxLoading = true;
        wgUi.fxError = '';
        render();
        try {
            const live = await E().ExchangeRateManager.refreshLiveAnd10Days(wgUi.isPreviewMode);
            wgUi.fxState = live;
            if (force3Y || (live.fullHistory || []).length < 950) {
                const full = await E().ExchangeRateManager.fetchFull3YearHistory(wgUi.isPreviewMode, force3Y);
                wgUi.fxState = { ...wgUi.fxState, ...full };
            }
            if (!wgUi.isPreviewMode && live.hasLiveRate && typeof showToast === 'function') {
                showToast('تم تحديث سعر صرف الدولار بنجاح', 'success');
            }
        } catch (err) {
            console.warn('FX refresh warning:', err);
            wgUi.fxError = 'تعذر جلب البيانات الحية حالياً — يتم عرض آخر بيانات محفوظة';
        } finally {
            wgUi.fxLoading = false;
            render();
        }
    }

    async function ensureFxLoadedForHistory() {
        const st = getFxState();
        if (wgUi.fxLoading) return;
        if (wgUi.isPreviewMode) {
            if (!st.fullHistory || st.fullHistory.length < 1000) {
                await refreshExchangeRates(false);
            }
            return;
        }
        if (!st.fullHistory || st.fullHistory.length < 950) {
            await refreshExchangeRates(true);
        }
    }

    function ensureFxLoadedForHome() {
        const st = getFxState();
        const today = E().toDayKey(new Date());
        if (wgUi.fxLoading) return;
        if (wgUi.isPreviewMode) {
            if (!st.history10Days || st.history10Days.length < 10 || st.sourceName !== 'وضع المعاينة التجريبي') {
                wgUi.fxState = null;
                E().ExchangeRateManager.refreshLiveAnd10Days(true).then(res => {
                    wgUi.fxState = res;
                    render();
                });
            }
            return;
        }
        if (!st.lastFetchedDayKey || st.lastFetchedDayKey !== today || (st.history10Days || []).length < 10) {
            if (!wgUi._autoHomeFxTried) {
                wgUi._autoHomeFxTried = true;
                refreshExchangeRates(false);
            }
        }
    }

    /* ── Preview Mode Entry / Exit ── */
    async function enterPreviewMode() {
        wgUi.isPreviewMode = true;
        wgUi._autoHomeFxTried = false;
        appState.isAuthenticated = true;
        appState.storageMode = 'local';
        appState.currentUser = { email: 'preview@whitegold.local', name: 'معاينة محلية', photoUrl: '', source: 'preview' };
        appState.currentView = 'dashboard';
        // Load isolated sample data into state without overwriting user's Drive backup
        const sample = E().buildSampleWorkspaceData();
        if (window._dataHandler?.onDataChanged) {
            window._dataHandler.onDataChanged(sample);
        } else if (typeof dataHandler !== 'undefined') {
            dataHandler.onDataChanged(sample);
        }
        wgUi.fxState = await E().ExchangeRateManager.refreshLiveAnd10Days(true);
        render();
        showToast('تم فتح وضع المعاينة التجريبي (بيانات محلية مؤقتة)', 'info');
    }

    function exitPreviewMode() {
        wgUi.isPreviewMode = false;
        wgUi.fxState = null;
        wgUi.openMenuId = null;
        appState.isAuthenticated = false;
        appState.currentUser = null;
        appState.currentView = 'login';
        render();
    }

    /* ── Shared Reusable UI Primitives ── */
    function renderTopHeader(title, options = {}) {
        const { showSync = false, showBack = false, onBack = '', rightExtra = '' } = options;
        let syncHtml = '';
        if (showSync) {
            const fbStatus = window.WGFirebaseStatus || {};
            const isFirestore = appState.storageMode === 'firestore';
            const dotClass = wgUi.isPreviewMode
                ? 'amber'
                : (isFirestore
                    ? (fbStatus.hasPendingWrites || fbStatus.fromCache || fbStatus.error ? 'amber' : '')
                    : 'muted');
            const label = wgUi.isPreviewMode
                ? 'وضع المعاينة المحلي'
                : (isFirestore
                    ? (fbStatus.hasPendingWrites
                        ? 'جاري مزامنة التغييرات...'
                        : (fbStatus.fromCache ? 'وضع عدم الاتصال (مؤقت)' : 'Cloud Firestore متصل'))
                    : 'تخزين محلي نشط');
            syncHtml = `<div class="wg-sync-row"><span class="wg-sync-dot ${dotClass}"></span><span>${esc(label)}</span></div>`;
        }
        const backBtn = showBack
            ? `<button class="wg-icon-btn" onclick="${onBack}" aria-label="رجوع">${ic('arrowRight', 20)}</button>`
            : '';
        const gearBtn = !showBack
            ? `<button class="wg-icon-btn" onclick="openSettingsHub();" aria-label="الإعدادات" title="الإعدادات">${ic('settings', 20)}</button>`
            : '';
        return `
            <header class="wg-top-header">
                <div class="flex items-center gap-2.5 min-w-0 flex-1">
                    ${backBtn}
                    <div class="wg-top-header-titles">
                        <h1 class="wg-screen-title truncate">${esc(title)}</h1>
                        ${syncHtml}
                    </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    ${rightExtra}
                    ${gearBtn}
                </div>
            </header>`;
    }

    function renderOverflowMenu(menuId, items) {
        const isOpen = wgUi.openMenuId === menuId;
        const menuItems = items.map(it =>
            `<button type="button" class="wg-menu-item ${it.cls || ''}" onclick="event.stopPropagation(); wgUi.openMenuId=null; ${it.action}">${ic(it.icon, 16)}<span>${esc(it.label)}</span></button>`
        ).join('');
        return `
            <div class="wg-menu-wrap" onclick="event.stopPropagation();">
                <button type="button" class="wg-icon-btn ghost" onclick="wgUi.openMenuId = (wgUi.openMenuId === '${esc(menuId)}' ? null : '${esc(menuId)}'); render();" aria-label="المزيد">
                    ${ic('moreVertical', 18)}
                </button>
                ${isOpen ? `<div class="wg-menu-dropdown">${menuItems}</div>` : ''}
            </div>`;
    }

    function renderProfileTimelineBadge(profile, kind) {
        const b = E().ProfileTimelineResolver.getBadgeData(profile, kind);
        return `<span class="wg-badge wg-badge-gold wg-tabular"><span>${esc(b.countLabel)}</span>${b.startDate ? `<span>•</span><span>من</span><span class="wg-ltr">${esc(b.startDate)}</span>` : ''}</span>`;
    }

    function renderFab(label, icon, onclick) {
        return `<button type="button" class="wg-fab" onclick="${onclick}">${ic(icon, 20, '#FFD700')}<span>${esc(label)}</span></button>`;
    }

    function openSettingsHub() {
        wgUi.settingsSection = 'HUB';
        wgUi.settingsHistory = [];
        appState.currentView = 'settings';
        render();
    }

    function pushSettingsSection(section) {
        wgUi.settingsHistory.push(wgUi.settingsSection);
        wgUi.settingsSection = section;
        render();
    }

    function goBackSettings() {
        if (wgUi.settingsSection === 'WIZARD') {
            wgUi.wizard = null;
        }
        const prev = wgUi.settingsHistory.pop();
        if (prev) {
            wgUi.settingsSection = prev;
        } else {
            appState.currentView = 'dashboard';
        }
        render();
    }

    /* ── 5-Tab Navigation Definitions ── */
    const WG_NAV_TABS = [
        { view: 'dashboard', icon: 'dashboard', label: 'الرئيسية' },
        { view: 'pricing', icon: 'pricing', label: 'التسعير' },
        { view: 'bills', icon: 'bills', label: 'الفواتير' },
        { view: 'customers', icon: 'user', label: 'العملاء' },
        { view: 'storage', icon: 'storage', label: 'التخزين' }
    ];

    function isTabActive(tabView) {
        const v = appState.currentView;
        if (tabView === 'dashboard') return v === 'dashboard' || v === 'exchangeHistory' || v === 'costingHistory';
        if (tabView === 'pricing') return v === 'pricing' || v === 'viewModel';
        if (tabView === 'bills') return v === 'bills' || v === 'newBill' || v === 'viewBill';
        if (tabView === 'customers') return v === 'customers' || v === 'viewCustomer';
        return v === tabView;
    }

    /* ── Override Auth / Login Screen (Heritage Crimson Gradient) ── */
    window.renderLogin = function () {
        const sess = E().SessionManager.get();
        const expired = E().SessionManager.isExpired();
        return `
            <div class="wg-auth-bg">
                <div class="wg-auth-card">
                    <div class="wg-auth-gold-bar"></div>
                    <div style="padding: 28px 24px 24px;">
                        <div style="text-align:center; margin-bottom:22px;">
                            <div style="width:96px; height:96px; margin:0 auto 14px; border-radius:20px; background:#FFFFFF; border:1.5px solid rgba(255,215,0,0.7); padding:6px; box-shadow:0 6px 18px rgba(0,0,0,0.1); display:flex; align-items:center; justify-content:center;">
                                <img src="${getLogoSource()}" alt="White Gold Logo" style="width:100%; height:100%; object-fit:contain;" />
                            </div>
                            <h1 style="font-size:26px; font-weight:800; color:var(--wg-text-primary); margin:0 0 4px;">الذهب الأبيض</h1>
                            <p style="font-size:13px; color:var(--wg-text-secondary); margin:0;">نظام إدارة مصنع الملابس والتسعير والفواتير</p>
                        </div>

                        ${expired ? `
                        <div style="margin-bottom:14px; padding:10px 12px; border-radius:12px; background:var(--wg-danger-soft); border:1px solid var(--wg-danger-border); color:var(--wg-danger); font-size:12px; font-weight:700;">
                            انتهت مدة الجلسة (90 يوماً). يرجى تسجيل الدخول مجدداً.
                        </div>` : ''}

                        <div style="margin-bottom:16px; padding:12px 14px; border-radius:14px; background:var(--wg-surface-variant); border:1px solid var(--wg-outline); display:flex; align-items:center; justify-content:space-between; gap:10px;">
                            <div>
                                <div style="font-size:13px; font-weight:700; color:var(--wg-text-primary);">حفظ الجلسة لمدة 90 يوماً</div>
                                <div style="font-size:11px; color:var(--wg-text-secondary);">فتح مباشر دون تكرار تسجيل الدخول يومياً</div>
                            </div>
                            <label style="position:relative; display:inline-block; width:44px; height:24px; flex-shrink:0; cursor:pointer;">
                                <input type="checkbox" ${sess.keepSignedIn90d ? 'checked' : ''} onchange="WGEngine.SessionManager.setKeepSignedIn(this.checked);" style="opacity:0; width:0; height:0;">
                                <span style="position:absolute; inset:0; border-radius:999px; background:${sess.keepSignedIn90d ? 'var(--wg-btn-primary-bg)' : 'var(--wg-outline-strong)'}; transition:0.2s;">
                                    <span style="position:absolute; top:3px; ${sess.keepSignedIn90d ? 'left:3px;' : 'right:3px;'} width:18px; height:18px; border-radius:50%; background:#FFFFFF; transition:0.2s;"></span>
                                </span>
                            </label>
                        </div>

                        <div style="display:flex; flex-direction:column; gap:10px;">
                            <button type="button" onclick="signInWithGoogle();" ${isLoading('login') ? 'disabled' : ''} class="wg-btn wg-btn-outlined" style="width:100%; min-height:50px;">
                                ${isLoading('login')
                                    ? '<div class="loading-spinner" style="width:18px;height:18px;"></div><span>جاري فتح نافذة Google...</span>'
                                    : `${ic('google', 20)}<span>تسجيل الدخول بحساب Google</span>`}
                            </button>

                            <button type="button" onclick="wgViews.enterPreviewMode();" class="wg-btn wg-btn-soft-crimson" style="width:100%; min-height:48px;">
                                ${ic('sliders', 18)}
                                <span>وضع المعاينة التجريبي (محلي)</span>
                            </button>
                        </div>

                        <div style="margin-top:16px; text-align:center;">
                            <button type="button" onclick="appState.currentView = 'landing'; render();" style="background:none; border:none; color:var(--wg-text-secondary); font-size:12px; font-weight:700; cursor:pointer;">
                                العودة للصفحة الرئيسية
                            </button>
                        </div>
                    </div>
                </div>
            </div>`;
    };

    /* ── Override Dashboard Shell (5-Tab Bottom Nav + NavigationRail >= 840px) ── */
    window.renderDashboardLayout = function (initialViewHtml = null) {
        const reauthBanner = _driveAuthExpired ? `
            <div style="background:var(--wg-gold-soft); border-bottom:1px solid var(--wg-gold-border); color:var(--wg-gold-text); padding:8px 16px; font-size:12px; font-weight:700; display:flex; align-items:center; justify-content:space-between; gap:10px;">
                <span>انتهت صلاحية جلسة Google Drive — البيانات الجديدة تُحفظ محلياً حتى إعادة الربط.</span>
                <button type="button" onclick="signInWithGoogle();" class="wg-btn wg-btn-amber wg-btn-sm">إعادة الربط</button>
            </div>` : '';

        const previewBanner = wgUi.isPreviewMode ? `
            <div class="wg-preview-banner">
                <span class="flex items-center gap-1.5">${ic('warning', 15)}<span>وضع المعاينة التجريبي • بيانات محلية مؤقتة</span></span>
                <button type="button" onclick="wgViews.exitPreviewMode();" class="wg-btn wg-btn-outlined wg-btn-sm" style="min-height:30px; padding:2px 10px;">خروج</button>
            </div>` : '';

        const railButtons = WG_NAV_TABS.map(tab => {
            const active = isTabActive(tab.view);
            return `<button type="button" data-wg-tab="${tab.view}" class="wg-rail-btn ${active ? 'active' : ''}" onclick="appState.currentView='${tab.view}'; render();">
                ${ic(tab.icon, 21)}
                <span>${esc(tab.label)}</span>
            </button>`;
        }).join('');

        const bnavButtons = WG_NAV_TABS.map(tab => {
            const active = isTabActive(tab.view);
            return `<button type="button" data-wg-tab="${tab.view}" class="wg-bnav-btn ${active ? 'active' : ''}" onclick="appState.currentView='${tab.view}'; render();">
                <span class="wg-bnav-pill">${ic(tab.icon, 20)}</span>
                <span>${esc(tab.label)}</span>
            </button>`;
        }).join('');

        const settingsActive = appState.currentView === 'settings';

        return `
            <div id="wg-dashboard-shell" data-shell-mode="dashboard" class="wg-shell">
                <aside class="wg-rail no-print" aria-label="التنقل الرئيسي">
                    <div class="wg-rail-logo" onclick="appState.currentView='dashboard'; render();" title="الذهب الأبيض">
                        <img src="${getLogoSource()}" alt="White Gold" />
                    </div>
                    ${railButtons}
                    <div class="wg-rail-spacer"></div>
                    <button type="button" data-wg-tab="settings" class="wg-rail-btn ${settingsActive ? 'active' : ''}" onclick="wgViews.openSettingsHub();">
                        ${ic('settings', 21)}
                        <span>الإعدادات</span>
                    </button>
                </aside>

                <div class="wg-main-col">
                    ${previewBanner}
                    <div id="wg-reauth-slot" data-auth-expired="${_driveAuthExpired ? 'true' : 'false'}">${reauthBanner}</div>
                    <main id="wg-main-scroll" class="wg-main-scroll">
                        <div id="wg-content-wrap" class="wg-content-wrap">
                            ${initialViewHtml !== null ? initialViewHtml : renderCurrentView()}
                        </div>
                    </main>
                </div>

                <nav class="wg-bottom-nav no-print" aria-label="شريط التنقل السفلي">
                    ${bnavButtons}
                </nav>
                <div id="wg-global-modals-root">${renderGlobalModals()}</div>
            </div>`;
    };

    window.syncDashboardShell = function () {
        const shell = document.getElementById('wg-dashboard-shell');
        if (!shell) return;
        shell.querySelectorAll('[data-wg-tab]').forEach(btn => {
            const tabView = btn.getAttribute('data-wg-tab');
            const active = tabView === 'settings'
                ? appState.currentView === 'settings'
                : isTabActive(tabView);
            btn.classList.toggle('active', !!active);
        });
        const modalsRoot = document.getElementById('wg-global-modals-root');
        if (modalsRoot) {
            const nextModals = renderGlobalModals();
            if (modalsRoot.innerHTML !== nextModals) {
                modalsRoot.innerHTML = nextModals;
            }
        }
        const reauthSlot = document.getElementById('wg-reauth-slot');
        if (reauthSlot) {
            const expiredStr = _driveAuthExpired ? 'true' : 'false';
            if (reauthSlot.dataset.authExpired !== expiredStr) {
                reauthSlot.dataset.authExpired = expiredStr;
                reauthSlot.innerHTML = _driveAuthExpired ? `
                    <div style="background:var(--wg-gold-soft); border-bottom:1px solid var(--wg-gold-border); color:var(--wg-gold-text); padding:8px 16px; font-size:12px; font-weight:700; display:flex; align-items:center; justify-content:space-between; gap:10px;">
                        <span>انتهت صلاحية جلسة Google Drive — البيانات الجديدة تُحفظ محلياً حتى إعادة الربط.</span>
                        <button type="button" onclick="signInWithGoogle();" class="wg-btn wg-btn-amber wg-btn-sm">إعادة الربط</button>
                    </div>` : '';
            }
        }
    };

    /* ── Route Dispatcher ── */
    window.renderCurrentView = function () {
        const views = {
            dashboard: renderDashboard,
            exchangeHistory: renderExchangeRateHistory,
            costingHistory: renderCostingHistory,
            pricing: renderPricing,
            viewModel: renderViewModel,
            bills: renderBills,
            newBill: renderNewBill,
            viewBill: renderViewBill,
            customers: renderCustomers,
            viewCustomer: renderViewCustomer,
            storage: renderStorage,
            settings: renderSettings
        };
        return (views[appState.currentView] || renderDashboard)();
    };

    /* ── Override Dashboard (Home): Hero USD Card + Table-Only 10-Day Summary ── */
    window.renderDashboard = function () {
        ensureFxLoadedForHome();
        const fx = getFxState();
        const last10 = (fx.history10Days || []).slice(-10);
        const todayPt = last10[last10.length - 1];
        const yestPt = last10.length >= 2 ? last10[last10.length - 2] : null;
        const spotRate = fx.rate || todayPt?.rate || 0;
        const dailyDelta = (todayPt && yestPt) ? (todayPt.rate - yestPt.rate) : 0;

        const deltaLabel = Math.abs(dailyDelta) < 0.0001
            ? 'مستقر'
            : `${dailyDelta > 0 ? '+' : ''}${dailyDelta.toFixed(4)}`;

        const { fabric, sewing } = getActiveProfiles();
        const overrides = getManualCostingOverrides();

        const rows10Desc = [...last10].reverse().map(pt => {
            const resolved = E().HistoryAggregator.resolveDailyCost(pt.dayKey, pt.rate, fabric, sewing, overrides);
            const rawStr = resolved.entry ? fmt().formatNumber2(resolved.entry.rawFabricPrice) : '—';
            const finStr = resolved.entry ? fmt().formatNumber2(resolved.entry.traderSellingPrice) : '—';
            const manualDot = resolved.isManual ? `<span style="display:inline-block; width:6px; height:6px; border-radius:99px; background:var(--wg-amber); margin-right:4px;" title="معدل يدوياً"></span>` : '';
            return `
                <tr class="clickable" onclick="wgViews.openCostingDetail('${esc(pt.dayKey)}', ${Number(pt.rate) || 0});">
                    <td class="wg-tabular font-bold"><span class="wg-ltr">${esc(E().toShortDayMonth(pt.dayKey))}</span>${manualDot}</td>
                    <td class="wg-tabular font-bold"><span class="wg-ltr">${fmt().formatRate2(pt.rate)}</span></td>
                    <td class="wg-tabular">${rawStr}</td>
                    <td class="wg-tabular font-extrabold" style="color:${resolved.entry ? 'var(--wg-crimson)' : 'var(--wg-text-secondary)'};">${finStr}</td>
                </tr>`;
        }).join('');

        const totalSales = (appState.bills || []).reduce((s, b) => s + (Number(b.billTotal) || 0), 0);
        const recentBills = [...(appState.bills || [])].sort((a, b) => new Date(b.billDate) - new Date(a.billDate)).slice(0, 5);

        return `
            <div class="fade-in" style="display:flex; flex-direction:column; gap:14px;">
                ${renderTopHeader('لوحة التحكم', { showSync: true })}

                <!-- Prominent Hero Exchange Rate Card -->
                <div class="wg-hero-rate" onclick="wgViews.openExchangeHistory();">
                    <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:10px;">
                        <div>
                            <div style="font-size:13px; font-weight:700; opacity:0.92; display:flex; align-items:center; gap:6px;">
                                ${ic('dollar', 16, '#FFD700')}
                                <span>سعر صرف الدولار اليوم</span>
                            </div>
                            <div class="wg-tabular" style="font-size:38px; line-height:1.15; font-weight:800; margin-top:4px;">
                                <span class="wg-ltr">${spotRate > 0 ? fmt().formatRate2(spotRate) : '—'}</span>
                                <span style="font-size:18px; font-weight:700; opacity:0.9;">ج.م</span>
                            </div>
                            <div style="font-size:13px; opacity:0.95; margin-top:2px;">
                                ${spotRate > 0 ? fmt().formatDollarEquationHtml(spotRate) : '<span>اضغط للتحديث</span>'}
                            </div>
                        </div>
                        <button type="button" onclick="event.stopPropagation(); wgViews.refreshExchangeRates(false);"
                            aria-label="تحديث السعر"
                            style="width:42px; height:42px; border-radius:12px; border:1px solid rgba(255,255,255,0.28); background:rgba(255,255,255,0.14); color:#FFD700; display:flex; align-items:center; justify-content:center; cursor:pointer; flex-shrink:0;">
                            ${wgUi.fxLoading ? '<div class="loading-spinner" style="width:18px;height:18px;border-width:2px;"></div>' : ic('refresh', 18, '#FFD700')}
                        </button>
                    </div>
                    <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-top:12px; padding-top:10px; border-top:1px solid rgba(255,255,255,0.18);">
                        <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px;">
                            <span class="wg-badge wg-tabular" style="background:rgba(255,255,255,0.16); color:#FFFFFF; border-color:rgba(255,255,255,0.22);">
                                <span class="wg-ltr">${esc(deltaLabel)}</span>
                            </span>
                            <span style="font-size:11px; opacity:0.86;">${esc(fx.sourceName || 'جاهز للتحديث')} • <span class="wg-ltr wg-tabular">${esc(E().formatTimestamp(fx.lastFetchedMillis))}</span></span>
                        </div>
                        <span style="font-size:12px; font-weight:800; color:#FFD700; display:inline-flex; align-items:center; gap:4px;">
                            <span>سجل 3 سنوات</span>
                            ${ic('chevronLeft', 15, '#FFD700')}
                        </span>
                    </div>
                </div>

                <!-- Table-Only 10-Day Costing Summary (NO charts, NO active profile bar) -->
                <section class="wg-card" style="padding:14px;">
                    <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:10px; margin-bottom:10px;">
                        <div style="min-width:0;">
                            <h2 style="font-size:16px; font-weight:800; margin:0; color:var(--wg-text-primary);">ملخص آخر 10 أيام</h2>
                            <p style="font-size:12px; color:var(--wg-text-secondary); margin:2px 0 0; line-height:1.4;">اضغط على أي يوم للتفاصيل أو التعديل</p>
                        </div>
                        <button type="button" onclick="wgViews.openCostingHistory();" class="wg-btn wg-btn-soft-crimson wg-btn-sm" style="flex-shrink:0;">
                            <span>عرض السجل الكامل</span>
                            ${ic('chevronLeft', 14)}
                        </button>
                    </div>
                    <div style="overflow-x:auto;">
                        <table class="wg-table">
                            <thead>
                                <tr>
                                    <th>التاريخ</th>
                                    <th>سعر الصرف</th>
                                    <th>سعر الخام</th>
                                    <th>السعر النهائي</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rows10Desc || `<tr><td colspan="4" style="padding:18px; color:var(--wg-text-secondary);">لا توجد بيانات أسعار بعد — اضغط تحديث في البطاقة أعلاه</td></tr>`}
                            </tbody>
                        </table>
                    </div>
                </section>

                <!-- KPI Row (Crimson + Ink/Gold) -->
                <div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:12px;">
                    <div class="wg-kpi-crimson" style="cursor:pointer;" onclick="appState.currentView='pricing'; render();">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <span class="wg-kpi-icon-pill">${ic('pricing', 21, '#FFD700')}</span>
                            <div style="min-width:0;">
                                <div style="font-size:12px; opacity:0.9;">نماذج التسعير</div>
                                <div class="wg-tabular" style="font-size:26px; font-weight:800; line-height:1.15;">${(appState.pricingModels || []).length}</div>
                            </div>
                        </div>
                    </div>
                    <div class="wg-kpi-ink" style="cursor:pointer;" onclick="appState.currentView='bills'; render();">
                        <div style="display:flex; align-items:center; gap:10px;">
                            <span class="wg-kpi-icon-pill">${ic('bills', 21, '#FFD700')}</span>
                            <div style="min-width:0;">
                                <div style="font-size:12px; opacity:0.86;">إجمالي الفواتير</div>
                                <div class="wg-tabular" style="font-size:26px; font-weight:800; line-height:1.15;">${(appState.bills || []).length}</div>
                                <div class="wg-tabular" style="font-size:11px; color:#FFD700; font-weight:700;">${fmt().formatCurrency(totalSales)}</div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Quick Create Bill Card -->
                <button type="button" onclick="startNewBill();" class="wg-card-compact clickable" style="border-color:var(--wg-crimson-border); display:flex; align-items:center; justify-content:space-between; gap:12px; width:100%; text-align:right;">
                    <div style="display:flex; align-items:center; gap:12px;">
                        <span style="width:44px; height:44px; border-radius:14px; background:var(--wg-crimson-soft); border:1.5px solid var(--wg-gold-border); color:var(--wg-crimson); display:flex; align-items:center; justify-content:center; flex-shrink:0;">
                            ${ic('plus', 22)}
                        </span>
                        <div>
                            <div style="font-size:15px; font-weight:800; color:var(--wg-crimson);">إنشاء فاتورة جديدة</div>
                            <div style="font-size:12px; color:var(--wg-text-secondary);">دعم كامل لتعدد الموديلات والترتيب الذكي</div>
                        </div>
                    </div>
                    ${ic('chevronLeft', 18, 'var(--wg-crimson)')}
                </button>

                <!-- Recent Bills Compact List -->
                <section class="wg-card" style="padding:14px;">
                    <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:10px;">
                        <h2 style="font-size:16px; font-weight:800; margin:0;">أحدث الفواتير</h2>
                        <button type="button" onclick="appState.currentView='bills'; render();" style="background:none; border:none; color:var(--wg-crimson); font-size:12px; font-weight:700; cursor:pointer;">عرض الكل</button>
                    </div>
                    ${recentBills.length === 0 ? `
                        <div style="text-align:center; padding:24px 12px; color:var(--wg-text-secondary); font-size:13px;">لا توجد فواتير بعد</div>
                    ` : `
                        <div style="display:flex; flex-direction:column; gap:8px;">
                            ${recentBills.map(bill => `
                                <div class="wg-card-compact clickable" onclick="viewBill(appState.bills.find(b => b.__backendId === '${esc(bill.__backendId)}'));" style="display:flex; align-items:center; justify-content:space-between; gap:10px;">
                                    <div style="min-width:0; flex:1;">
                                        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                                            <span class="wg-ltr font-extrabold" style="font-size:14px; color:var(--wg-text-primary);">${esc(bill.billNumber)}</span>
                                            ${bill.billModelName ? `<span class="wg-badge wg-badge-neutral">${esc(bill.billModelName)}</span>` : ''}
                                        </div>
                                        <div style="font-size:12px; color:var(--wg-text-secondary); margin-top:2px;">
                                            ${bill.billClientName ? `أ/ ${esc(bill.billClientName)} • ` : ''}<span class="wg-ltr wg-tabular">${esc(E().toDayKey(bill.billDate))}</span>
                                        </div>
                                    </div>
                                    <div class="wg-tabular font-extrabold" style="font-size:14px; color:var(--wg-emerald); white-space:nowrap;">${fmt().formatCurrency(bill.billTotal)}</div>
                                </div>
                            `).join('')}
                        </div>
                    `}
                </section>
            </div>`;
    };

    /* ── 3-Year Exchange Rate History Screen (Tables Only) ── */
    function renderExchangeRateHistory() {
        ensureFxLoadedForHistory();
        const fx = getFxState();
        const allPts = (fx.fullHistory && fx.fullHistory.length > 0) ? fx.fullHistory : (fx.history10Days || []);
        const agg = E().HistoryAggregator.aggregateRates(allPts, wgUi.fxRange, wgUi.fxGranularity, wgUi.fxSort);
        const sortArrow = wgUi.fxSort === 'DESC' ? '↓' : '↑';

        const rangeChips = Object.values(E().HISTORY_RANGES).map(r =>
            `<button type="button" class="wg-chip ${wgUi.fxRange === r.key ? 'active-gold' : ''}" onclick="wgUi.fxRange='${r.key}'; render();">${esc(r.label)}</button>`
        ).join('');

        const granTabs = [
            { k: 'DAILY', l: 'يومي' },
            { k: 'WEEKLY', l: 'أسبوعي' },
            { k: 'MONTHLY', l: 'شهري' },
            { k: 'YEARLY', l: 'سنوي' }
        ].map(t => `<button type="button" class="wg-seg-btn ${wgUi.fxGranularity === t.k ? 'active' : ''}" onclick="wgUi.fxGranularity='${t.k}'; render();">${t.l}</button>`).join('');

        const quotesHtml = wgUi.isPreviewMode
            ? `<div style="padding:10px 12px; border-radius:12px; background:var(--wg-gold-soft); border:1px solid var(--wg-gold-border); color:var(--wg-gold-text); font-size:12px; font-weight:700;">وضع المعاينة التجريبي غير متصل بالإنترنت — مقارنة المصادر الحية تتطلب تسجيل الدخول بحساب Google.</div>`
            : ((fx.providerQuotes || []).length > 0 ? `
                <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:8px;">
                    ${fx.providerQuotes.map(q => `
                        <div class="wg-card-nested" style="padding:10px 12px;">
                            <div style="font-size:11px; color:var(--wg-text-secondary); font-weight:700;">${esc(q.name)}</div>
                            <div class="wg-tabular wg-ltr font-extrabold" style="font-size:16px; color:var(--wg-text-primary); margin-top:2px;">${fmt().formatRate4(q.rate)}</div>
                        </div>`).join('')}
                </div>` : `<div style="font-size:12px; color:var(--wg-text-secondary);">اضغط تحديث لجلب مقارنة المصادر الثلاثة الحية.</div>`);

        return `
            <div class="fade-in" style="display:flex; flex-direction:column; gap:12px;">
                ${renderTopHeader('سجل سعر صرف الدولار', {
                    showBack: true,
                    onBack: "appState.currentView='dashboard'; render();",
                    rightExtra: `<button type="button" class="wg-icon-btn" onclick="wgViews.refreshExchangeRates(true);" aria-label="تحديث">${wgUi.fxLoading ? '<div class="loading-spinner" style="width:18px;height:18px;border-width:2px;border-top-color:var(--wg-crimson);"></div>' : ic('refresh', 18)}</button>`
                })}

                ${wgUi.fxError ? `<div class="wg-badge wg-badge-gold" style="width:100%; border-radius:12px; padding:8px 12px; white-space:normal;">${esc(wgUi.fxError)}</div>` : ''}

                <!-- Range Chips -->
                <div class="wg-chip-row">${rangeChips}</div>

                <!-- 4-Decimal KPI Tiles -->
                <div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px;">
                    ${[
                        { label: 'اليوم', val: fmt().formatRate4(agg.kpis.latest), color: 'var(--wg-crimson)' },
                        { label: 'المتوسط', val: fmt().formatRate4(agg.kpis.avg), color: 'var(--wg-text-primary)' },
                        { label: 'الأعلى', val: fmt().formatRate4(agg.kpis.high), color: 'var(--wg-emerald)' },
                        { label: 'الأدنى', val: fmt().formatRate4(agg.kpis.low), color: 'var(--wg-amber)' }
                    ].map(k => `
                        <div class="wg-card-compact">
                            <div style="font-size:12px; color:var(--wg-text-secondary); font-weight:700;">${k.label}</div>
                            <div class="wg-tabular wg-ltr font-extrabold" style="font-size:20px; color:${k.color}; margin-top:2px;">${k.val}</div>
                        </div>`).join('')}
                </div>

                <!-- Live 3-Provider Comparison -->
                <section class="wg-card" style="padding:14px;">
                    <h2 style="font-size:14px; font-weight:800; margin:0 0 10px;">مقارنة المصادر الحية الآن</h2>
                    ${quotesHtml}
                </section>

                <!-- Granularity Tabs -->
                <div class="wg-segmented">${granTabs}</div>

                <!-- Table -->
                <section class="wg-card" style="padding:10px 12px; overflow-x:auto;">
                    <table class="wg-table">
                        <thead>
                            <tr>
                                <th class="wg-sort-th" onclick="wgUi.fxSort = (wgUi.fxSort === 'DESC' ? 'ASC' : 'DESC'); render();">
                                    الفترة <span style="color:var(--wg-crimson); font-weight:800;">${sortArrow}</span>
                                </th>
                                <th>سعر الصرف</th>
                                <th>التغير</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${agg.rows.slice(0, 400).map(r => {
                                const deltaStr = Math.abs(r.deltaVsPrev) < 0.0001 ? 'مستقر' : `${r.deltaVsPrev > 0 ? '+' : ''}${r.deltaVsPrev.toFixed(4)}`;
                                const deltaCls = Math.abs(r.deltaVsPrev) < 0.0001 ? 'wg-badge-neutral' : (r.deltaVsPrev > 0 ? 'wg-badge-danger' : 'wg-badge-success');
                                return `
                                    <tr>
                                        <td>
                                            <div class="wg-tabular font-bold"><span class="${wgUi.fxGranularity === 'DAILY' || wgUi.fxGranularity === 'WEEKLY' ? 'wg-ltr' : ''}">${esc(r.title)}</span></div>
                                            ${r.subtitle ? `<div style="font-size:11px; color:var(--wg-text-secondary);">${esc(r.subtitle)}</div>` : ''}
                                        </td>
                                        <td class="wg-tabular font-extrabold"><span class="wg-ltr">${fmt().formatRate4(r.avgRate)}</span></td>
                                        <td><span class="wg-badge ${deltaCls} wg-tabular"><span class="wg-ltr">${esc(deltaStr)}</span></span></td>
                                    </tr>`;
                            }).join('')}
                        </tbody>
                    </table>
                </section>
            </div>`;
    }

    /* ── 3-Year Production Costing History Screen (Tables Only) ── */
    function renderCostingHistory() {
        ensureFxLoadedForHistory();
        const fx = getFxState();
        const allPts = (fx.fullHistory && fx.fullHistory.length > 0) ? fx.fullHistory : (fx.history10Days || []);
        const { fabric, sewing } = getActiveProfiles();
        const overrides = getManualCostingOverrides();
        const agg = E().HistoryAggregator.aggregateCosting(allPts, fabric, sewing, overrides, wgUi.costRange, wgUi.costGranularity, wgUi.costSort);
        const sortArrow = wgUi.costSort === 'DESC' ? '↓' : '↑';

        const rangeChips = Object.values(E().HISTORY_RANGES).map(r =>
            `<button type="button" class="wg-chip ${wgUi.costRange === r.key ? 'active-gold' : ''}" onclick="wgUi.costRange='${r.key}'; render();">${esc(r.label)}</button>`
        ).join('');

        const granTabs = [
            { k: 'DAILY', l: 'يومي' },
            { k: 'WEEKLY', l: 'أسبوعي' },
            { k: 'MONTHLY', l: 'شهري' },
            { k: 'YEARLY', l: 'سنوي' }
        ].map(t => `<button type="button" class="wg-seg-btn ${wgUi.costGranularity === t.k ? 'active' : ''}" onclick="wgUi.costGranularity='${t.k}'; render();">${t.l}</button>`).join('');

        const countLabel = wgUi.costGranularity === 'YEARLY' ? 'عدد السنوات'
            : wgUi.costGranularity === 'MONTHLY' ? 'عدد الأشهر'
            : wgUi.costGranularity === 'WEEKLY' ? 'عدد الأسابيع' : 'الأيام المحسوبة';

        return `
            <div class="fade-in" style="display:flex; flex-direction:column; gap:12px;">
                ${renderTopHeader('سجل تكلفة الإنتاج', {
                    showBack: true,
                    onBack: "appState.currentView='dashboard'; render();"
                })}

                <div class="wg-chip-row">${rangeChips}</div>

                <div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px;">
                    <div class="wg-card-compact">
                        <div style="font-size:12px; color:var(--wg-text-secondary); font-weight:700;">${countLabel}</div>
                        <div class="wg-tabular font-extrabold" style="font-size:20px; margin-top:2px;">${wgUi.costGranularity === 'DAILY' ? `${agg.kpis.activeDays}/${agg.kpis.totalDays}` : agg.kpis.periodCount}</div>
                    </div>
                    <div class="wg-card-compact">
                        <div style="font-size:12px; color:var(--wg-text-secondary); font-weight:700;">متوسط الدولار</div>
                        <div class="wg-tabular wg-ltr font-extrabold" style="font-size:20px; margin-top:2px;">${fmt().formatRate4(agg.kpis.avgUsd)}</div>
                    </div>
                    <div class="wg-card-compact">
                        <div style="font-size:12px; color:var(--wg-text-secondary); font-weight:700;">متوسط الخام</div>
                        <div class="wg-tabular font-extrabold" style="font-size:20px; margin-top:2px;">${agg.kpis.avgRawFabric !== null ? fmt().formatNumber2(agg.kpis.avgRawFabric) : '—'}</div>
                    </div>
                    <div class="wg-card-compact">
                        <div style="font-size:12px; color:var(--wg-text-secondary); font-weight:700;">متوسط النهائي</div>
                        <div class="wg-tabular font-extrabold" style="font-size:20px; color:var(--wg-crimson); margin-top:2px;">${agg.kpis.avgTraderSelling !== null ? fmt().formatNumber2(agg.kpis.avgTraderSelling) : '—'}</div>
                    </div>
                </div>

                <div class="wg-segmented">${granTabs}</div>

                <section class="wg-card" style="padding:10px 12px; overflow-x:auto;">
                    <table class="wg-table">
                        <thead>
                            <tr>
                                <th class="wg-sort-th" onclick="wgUi.costSort = (wgUi.costSort === 'DESC' ? 'ASC' : 'DESC'); render();">
                                    الفترة <span style="color:var(--wg-crimson); font-weight:800;">${sortArrow}</span>
                                </th>
                                <th>الصرف</th>
                                <th>الخام</th>
                                <th>النهائي</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${agg.rows.slice(0, 400).map((r, idx) => `
                                <tr class="clickable" onclick="wgViews.openCostingRow(${idx});">
                                    <td>
                                        <div class="wg-tabular font-bold"><span class="${wgUi.costGranularity === 'DAILY' || wgUi.costGranularity === 'WEEKLY' ? 'wg-ltr' : ''}">${esc(r.title)}</span></div>
                                        ${r.isPartialPeriod ? `<div style="font-size:10px; font-weight:700; color:var(--wg-gold-text);">${r.activeDays}/${r.totalDays} يوم محسوب</div>` : ''}
                                        ${wgUi.costGranularity === 'DAILY' && r.dailyResolved?.isManual ? `<div style="font-size:10px; font-weight:700; color:var(--wg-amber);">تعديل يدوي</div>` : ''}
                                    </td>
                                    <td class="wg-tabular font-bold"><span class="wg-ltr">${fmt().formatRate2(r.avgUsd)}</span></td>
                                    <td class="wg-tabular">${r.avgRawFabric !== null ? fmt().formatNumber2(r.avgRawFabric) : '—'}</td>
                                    <td class="wg-tabular font-extrabold" style="color:${r.avgTraderSelling !== null ? 'var(--wg-crimson)' : 'var(--wg-text-secondary)'};">${r.avgTraderSelling !== null ? fmt().formatNumber2(r.avgTraderSelling) : '—'}</td>
                                </tr>`).join('')}
                        </tbody>
                    </table>
                </section>
            </div>`;
    }

    function openCostingRow(visibleIdx) {
        const fx = getFxState();
        const allPts = (fx.fullHistory && fx.fullHistory.length > 0) ? fx.fullHistory : (fx.history10Days || []);
        const { fabric, sewing } = getActiveProfiles();
        const agg = E().HistoryAggregator.aggregateCosting(allPts, fabric, sewing, getManualCostingOverrides(), wgUi.costRange, wgUi.costGranularity, wgUi.costSort);
        const row = agg.rows[visibleIdx];
        if (!row) return;
        if (wgUi.costGranularity === 'DAILY') {
            wgUi.costingDetailModal = { dayKey: row.key, usdRate: row.avgUsd, resolved: row.dailyResolved, editing: false };
        } else {
            wgUi.periodDetailModal = { row, granularity: wgUi.costGranularity };
        }
        render();
    }

    function openCostingDetail(dayKey, usdRate) {
        const { fabric, sewing } = getActiveProfiles();
        const resolved = E().HistoryAggregator.resolveDailyCost(dayKey, usdRate, fabric, sewing, getManualCostingOverrides());
        wgUi.costingDetailModal = { dayKey, usdRate, resolved, editing: false };
        render();
    }

    async function saveDailyCostOverride(e) {
        e.preventDefault();
        const m = wgUi.costingDetailModal;
        if (!m) return;
        const usd = parseFloat(document.getElementById('ov-usd')?.value) || m.usdRate;
        const raw = parseFloat(document.getElementById('ov-raw')?.value) || 0;
        const st1 = parseFloat(document.getElementById('ov-st1')?.value) || 0;
        const dye = parseFloat(document.getElementById('ov-dye')?.value) || 0;
        const cut = parseFloat(document.getElementById('ov-cut')?.value) || 0;
        const fin = parseFloat(document.getElementById('ov-fin')?.value) || 0;
        const trd = parseFloat(document.getElementById('ov-trd')?.value) || 0;
        const notes = (document.getElementById('ov-notes')?.value || '').trim();
        const rec = {
            __backendId: m.resolved.manualEntry?.__backendId || `cost-${m.dayKey}`,
            type: 'costingEntry',
            dayKey: m.dayKey,
            dateLabel: E().toShortDayMonth(m.dayKey),
            usdRateUsed: usd,
            rawFabricPrice: raw,
            afterDyeingStage1Price: st1,
            afterDyeingPrice: dye,
            afterCuttingPrice: cut,
            finishedGarmentPrice: fin,
            traderSellingPrice: trd,
            notes,
            updatedAt: new Date().toISOString()
        };
        await persistRawPatch(list => {
            const idx = list.findIndex(x => x.type === 'costingEntry' && x.dayKey === m.dayKey);
            if (idx >= 0) list[idx] = { ...list[idx], ...rec };
            else list.push(rec);
            return list;
        });
        wgUi.costingDetailModal = null;
        showToast('تم حفظ تخصيص اليوم بنجاح', 'success');
        render();
    }

    async function deleteDailyCostOverride(dayKey) {
        await persistRawPatch(list => list.filter(x => !(x.type === 'costingEntry' && x.dayKey === dayKey)));
        wgUi.costingDetailModal = null;
        showToast('تم حذف التعديل وإرجاع اليوم للحساب التلقائي', 'info');
        render();
    }

    /* ── Override Bills List (Compact Cards + ⋮ Menu + Bottom-Left FAB) ── */
    window.renderBills = function () {
        const search = (wgUi.billSearch || '').trim().toLowerCase();
        const sorted = [...(appState.bills || [])]
            .sort((a, b) => new Date(b.billDate) - new Date(a.billDate))
            .filter(b => !search || (b.billNumber || '').toLowerCase().includes(search) || (b.billClientName || '').toLowerCase().includes(search));
        const totalSales = (appState.bills || []).reduce((s, b) => s + (Number(b.billTotal) || 0), 0);

        return `
            <div class="fade-in" style="display:flex; flex-direction:column; gap:12px;">
                ${renderTopHeader('الفواتير')}

                <!-- KPI Strip (Deep Charcoal Gradient) -->
                <div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px;">
                    <div class="wg-kpi-crimson">
                        <div style="font-size:12px; opacity:0.9;">عدد الفواتير</div>
                        <div class="wg-tabular" style="font-size:24px; font-weight:800;">${(appState.bills || []).length}</div>
                        <div style="font-size:11px; opacity:0.88;">${fmt().billsCount((appState.bills || []).length)}</div>
                    </div>
                    <div class="wg-kpi-ink">
                        <div style="font-size:12px; opacity:0.86;">إجمالي المبيعات</div>
                        <div class="wg-tabular" style="font-size:20px; font-weight:800; color:#FFD700; margin-top:4px;">${fmt().formatCurrency(totalSales)}</div>
                    </div>
                </div>

                <input type="text" class="wg-input" value="${esc(wgUi.billSearch)}" placeholder="بحث برقم الفاتورة أو اسم العميل..." oninput="wgUi.billSearch=this.value; render();" />

                ${sorted.length === 0 ? `
                    <div class="wg-card" style="padding:40px 20px; text-align:center;">
                        <div style="color:var(--wg-crimson); opacity:0.35; margin-bottom:10px;">${ic('bills', 48)}</div>
                        <div style="font-size:15px; font-weight:700; color:var(--wg-text-secondary);">لا توجد فواتير مطابقة</div>
                    </div>
                ` : `
                    <div style="display:flex; flex-direction:column; gap:8px;">
                        ${sorted.map(bill => {
                            const bid = esc(bill.__backendId);
                            const tags = [];
                            if (bill.billModelName) tags.push(`<span class="wg-badge wg-badge-neutral">${esc(bill.billModelName)}</span>`);
                            tags.push(`<span class="wg-badge wg-badge-crimson">${esc(getBillUnitLabel(getBillDisplayUnitSystem(bill)))}</span>`);
                            tags.push(`<span class="wg-badge wg-badge-neutral">${fmt().itemsCount((bill.items || []).length)}</span>`);
                            return `
                                <div class="wg-card-compact clickable" onclick="viewBill(appState.bills.find(b => b.__backendId === '${bid}'));">
                                    <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px;">
                                        <div style="min-width:0; flex:1;">
                                            <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                                                <span class="wg-ltr font-extrabold" style="font-size:15px;">${esc(bill.billNumber)}</span>
                                                <span class="wg-tabular font-extrabold" style="font-size:14px; color:var(--wg-emerald); white-space:nowrap;">${fmt().formatCurrency(bill.billTotal)}</span>
                                            </div>
                                            <div style="font-size:12px; color:var(--wg-text-secondary); margin-top:2px;">
                                                ${bill.billClientName ? `أ/ ${esc(bill.billClientName)} • ` : ''}<span class="wg-ltr wg-tabular">${esc(E().toDayKey(bill.billDate))}</span>
                                            </div>
                                            <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:8px;">${tags.join('')}</div>
                                        </div>
                                        ${renderOverflowMenu(`bill-${bid}`, [
                                            { label: 'عرض الفاتورة', icon: 'view', action: `viewBill(appState.bills.find(b => b.__backendId === '${bid}'));` },
                                            { label: 'حذف الفاتورة', icon: 'trash', cls: 'danger', action: `wgViews.confirmDeleteBill('${bid}');` }
                                        ])}
                                    </div>
                                </div>`;
                        }).join('')}
                    </div>
                `}
            </div>
            ${renderFab('فاتورة جديدة', 'plus', 'startNewBill();')}`;
    };

    async function confirmDeleteBill(bid) {
        const bill = (appState.bills || []).find(b => b.__backendId === bid);
        if (!bill) return;
        const res = await window.dataSdk.delete(bill);
        if (res?.isOk) showToast('تم حذف الفاتورة بنجاح', 'success');
    }

    /* ── Multi-Model Bill Editor Upgrades (Section Boxes + Reprice + Smart Sort + Auto-Centering Size Bar) ── */
    function scrollActiveSizeChipToCenter() {
        requestAnimationFrame(() => {
            const strip = document.getElementById('wg-bill-size-strip');
            const active = strip?.querySelector('.wg-size-chip.active');
            if (active && typeof active.scrollIntoView === 'function') {
                active.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
            }
        });
    }

    window.selectModelForBill = function (modelId) {
        const newModel = (appState.pricingModels || []).find(m => m.__backendId === modelId);
        if (!newModel) return;
        appState.selectedModel = newModel;
        const hasRows = (appState.billItems || []).length > 0;
        if (hasRows) {
            // Keep existing rows & current invoice unit system untouched! Jump straight to Step 4!
            appState.billStep = 'items';
            appState.lastBillInput = { ...(appState.lastBillInput || {}), category: newModel.data?.[0]?.name || '', size: getModelSizes(newModel)[0] || '' };
            showToast(`تم التبديل إلى ${newModel.pricingModelName} — الصفوف السابقة محفوظة`, 'info');
        } else {
            const matchedCustomer = (appState.customers || []).find(c => c.name === sanitizeClientNameInput(appState.currentBillClientName));
            const custUnit = (matchedCustomer?.defaultUnitSystem === 'package' || matchedCustomer?.defaultUnitSystem === 'piece') ? matchedCustomer.defaultUnitSystem : '';
            appState.billUnitSystem = custUnit || getModelUnitSystem(newModel);
            appState.billStep = 'selectUnitSystem';
        }
        render();
    };

    window.confirmBillUnitSystem = function () {
        const selected = document.getElementById('billUnitSystem')?.value;
        if (selected !== 'package' && selected !== 'piece') return showToast('الرجاء اختيار نظام حساب صحيح', 'error');
        const changed = appState.billUnitSystem !== selected;
        appState.billUnitSystem = selected;
        if (changed && (appState.billItems || []).length > 0) {
            // Convert mathematically so each row preserves its original model price and line total!
            appState.billItems = appState.billItems.map(item => {
                if (item.isCustom) return item;
                const factor = selected === 'piece' ? (1 / 12) : 12;
                const qtyFactor = selected === 'piece' ? 12 : (1 / 12);
                const unitPrice = Number(item.unitPrice) * factor;
                const quantity = Number(item.quantity) * qtyFactor;
                return { ...item, unitPrice, quantity, total: unitPrice * quantity };
            });
            showToast('تم تحويل الوحدات حسابياً مع الحفاظ على إجمالي كل بند', 'info');
        }
        appState.billStep = 'items';
        render();
    };

    window.confirmClientName = async function () {
        const raw = document.getElementById('billClientName')?.value ?? appState.currentBillClientName ?? '';
        const clean = sanitizeClientNameInput(raw);
        appState.currentBillClientName = clean;
        const hasRows = (appState.billItems || []).length > 0;
        if (clean && !hasRows) {
            const cust = (appState.customers || []).find(c => c.name === clean);
            if (cust) {
                const defModel = getCustomerDefaultModel(cust);
                const defUnit = (cust.defaultUnitSystem === 'package' || cust.defaultUnitSystem === 'piece') ? cust.defaultUnitSystem : '';
                if (defModel) appState.selectedModel = defModel;
                if (defUnit) appState.billUnitSystem = defUnit;
                if (defModel && defUnit) {
                    appState.billStep = 'items';
                    render();
                    return;
                }
            }
        }
        appState.billStep = 'selectModel';
        render();
    };

    function pickBillSize(sizeVal) {
        appState.lastBillInput = { ...(appState.lastBillInput || {}), size: parseInt(sizeVal, 10) || sizeVal };
        render();
        scrollActiveSizeChipToCenter();
    }

    window.addBillItem = function () {
        const category = document.getElementById('billCategory')?.value || appState.lastBillInput?.category || '';
        const isCustom = category === 'مخصص';
        const quantity = sanitizeNumericInput(document.getElementById(isCustom ? 'billQuantityCustom' : 'billQuantity')?.value, 0);
        if (!category || !quantity || quantity <= 0) return showToast('الرجاء تعبئة الفئة والكمية', 'error');

        let unitPrice, displayCategory, displaySize, srcModelId = '', srcModelName = '';
        if (isCustom) {
            const isDiscount = document.getElementById('billCustomOperation')?.value === 'discount';
            const customSize = document.getElementById('billCustomSize')?.value;
            const customPrice = sanitizeNumericInput(document.getElementById('billCustomPrice')?.value, 0);
            const customName = sanitizeTextInput(document.getElementById('billCustomName')?.value?.trim() || '');
            if (!customPrice || customPrice <= 0) return showToast('الرجاء إدخال السعر / قيمة الخصم', 'error');
            if (!customName) return showToast('الرجاء إدخال اسم البند', 'error');
            unitPrice = isDiscount ? -customPrice : customPrice;
            displayCategory = isDiscount ? `خصم - ${customName}` : customName;
            displaySize = isDiscount ? '—' : sanitizeTextInput(customSize || '—');
        } else {
            const size = parseInt(appState.lastBillInput?.size ?? document.getElementById('billSize')?.value, 10);
            if (!size) return showToast('الرجاء اختيار المقاس', 'error');
            const categoryData = (appState.selectedModel?.data || []).find(c => c.name === category);
            if (!categoryData) return showToast('الفئة غير موجودة في النموذج النشط', 'error');
            const priceData = (categoryData.prices || []).find(p => parseInt(p.size, 10) === size);
            unitPrice = E().PricingUtils.convertModelUnitPrice(priceData ? priceData.price : 0, getModelUnitSystem(appState.selectedModel), appState.billUnitSystem);
            displayCategory = sanitizeTextInput(category);
            displaySize = size;
            srcModelId = appState.selectedModel.__backendId;
            srcModelName = appState.selectedModel.pricingModelName;
        }

        const total = unitPrice * quantity;
        appState.billItems.push({
            category: displayCategory,
            size: displaySize,
            quantity,
            unitPrice,
            total,
            isCustom,
            sourceModelId: srcModelId,
            sourceModelName: srcModelName
        });

        // Auto smart-sort after every addition
        appState.billItems = E().PricingUtils.smartSortBillItems(appState.billItems, appState.allPricingModels || appState.pricingModels, appState.selectedModel);

        // Advance active size & auto-center strip
        let nextSize = displaySize;
        if (!isCustom && appState.selectedModel) {
            const modelSizes = getModelSizes(appState.selectedModel);
            const curIdx = modelSizes.indexOf(parseInt(displaySize, 10));
            if (curIdx >= 0 && curIdx < modelSizes.length - 1) nextSize = modelSizes[curIdx + 1];
        }
        appState.lastBillInput = {
            category,
            size: nextSize,
            quantity,
            customName: isCustom ? sanitizeTextInput(document.getElementById('billCustomName')?.value?.trim() || '') : '',
            customOperation: isCustom ? document.getElementById('billCustomOperation')?.value : undefined
        };
        render();
        scrollActiveSizeChipToCenter();
    };

    function runSmartSortBill() {
        appState.billItems = E().PricingUtils.smartSortBillItems(appState.billItems, appState.allPricingModels || appState.pricingModels, appState.selectedModel);
        showToast('تم الترتيب الذكي لبنود الفاتورة', 'info');
        render();
    }

    function openRepriceModal(scope, sectionModelId = '', sectionModelName = '') {
        wgUi.repriceModal = {
            scope, // 'section' | 'all'
            sectionModelId,
            sectionModelName,
            selectedModelId: appState.pricingModels?.[0]?.__backendId || '',
            showArchived: false
        };
        render();
    }

    function applyRepriceModal() {
        const m = wgUi.repriceModal;
        if (!m || !m.selectedModelId) return;
        const allModels = appState.allPricingModels || appState.pricingModels || [];
        const newModel = allModels.find(x => x.__backendId === m.selectedModelId);
        if (!newModel) return;

        const targetRows = [];
        const otherRows = [];
        (appState.billItems || []).forEach(it => {
            if (it.isCustom) { otherRows.push(it); return; }
            if (m.scope === 'all') targetRows.push(it);
            else {
                const itId = it.sourceModelId || appState.selectedModel?.__backendId || '';
                const itName = it.sourceModelName || appState.selectedModel?.pricingModelName || '';
                if ((m.sectionModelId && itId === m.sectionModelId) || (!m.sectionModelId && itName === m.sectionModelName)) {
                    targetRows.push(it);
                } else {
                    otherRows.push(it);
                }
            }
        });

        const preview = E().PricingUtils.previewReprice(targetRows, newModel, appState.billUnitSystem);
        if (preview.repricedCount === 0) return;

        const updatedTargets = preview.results.map(r => {
            if (r.matched) {
                return {
                    ...r.row,
                    category: r.matchedCategory,
                    unitPrice: r.newPrice,
                    total: r.newPrice * r.row.quantity,
                    sourceModelId: newModel.__backendId,
                    sourceModelName: newModel.pricingModelName
                };
            }
            return {
                ...r.row,
                sourceModelId: newModel.__backendId,
                sourceModelName: newModel.pricingModelName
            };
        });

        appState.billItems = E().PricingUtils.smartSortBillItems([...otherRows, ...updatedTargets], allModels, newModel);
        if (m.scope === 'all' || m.sectionModelId === appState.selectedModel?.__backendId) {
            appState.selectedModel = newModel;
        }
        wgUi.repriceModal = null;
        showToast(`تم إعادة تسعير ${fmt().itemsCount(preview.repricedCount)}`, 'success');
        render();
    }

    window.saveBill = async function () {
        if ((appState.billItems || []).length === 0) return showToast('الرجاء إضافة بنود للفاتورة', 'error');
        setLoading('saveBill', true);
        const sorted = E().PricingUtils.smartSortBillItems(appState.billItems, appState.allPricingModels || appState.pricingModels, appState.selectedModel);
        const billTotal = sorted.reduce((s, i) => s + (Number(i.total) || 0), 0);
        const firstModelRow = sorted.find(i => !i.isCustom);
        const primaryModel = firstModelRow
            ? E().PricingUtils.findModelForRow(firstModelRow, appState.allPricingModels || appState.pricingModels, appState.selectedModel)
            : appState.selectedModel;
        const primaryId = primaryModel?.__backendId || appState.selectedModel?.__backendId || '';
        const primaryName = primaryModel?.pricingModelName || appState.selectedModel?.pricingModelName || '';
        const compactItems = compactBillItems(sorted, primaryModel || appState.selectedModel);
        const cleanClient = sanitizeClientNameInput(appState.currentBillClientName);
        const now = new Date().toISOString();

        let res;
        if (appState.editingBillId) {
            const orig = (appState.bills || []).find(b => b.__backendId === appState.editingBillId);
            res = await window.dataSdk.update({
                ...orig,
                mn: primaryName, mi: primaryId, bi: compactItems, bt: billTotal,
                bc: cleanClient, unitSystem: appState.billUnitSystem,
                displayUnitSystem: orig?.displayUnitSystem || appState.billUnitSystem,
                updatedAt: now
            });
        } else {
            const billNumber = `INV-${Date.now()}`;
            res = await window.dataSdk.create({
                type: 'bill', bn: billNumber, bd: now,
                mn: primaryName, mi: primaryId, bi: compactItems, bt: billTotal,
                bc: cleanClient, unitSystem: appState.billUnitSystem,
                displayUnitSystem: appState.billUnitSystem, updatedAt: now
            });
        }
        setLoading('saveBill', false);
        if (res?.isOk) {
            showToast(appState.editingBillId ? 'تم تحديث الفاتورة بنجاح' : 'تم حفظ الفاتورة بنجاح', 'success');
            cancelNewBill();
        } else {
            showToast('حدث خطأ أثناء الحفظ', 'error');
        }
    };

    window.renderNewBill = function () {
        const lastInput = appState.lastBillInput || {};
        const isEditing = !!appState.editingBillId;
        const billSizes = appState.selectedModel ? getModelSizes(appState.selectedModel) : SIZES;
        const activeSize = lastInput.size && billSizes.includes(parseInt(lastInput.size, 10)) ? parseInt(lastInput.size, 10) : billSizes[0];
        const customSizeOptions = Array.from(new Set([...SIZES, ...billSizes])).sort((a, b) => a - b);

        const steps = [
            { id: 'clientName', label: 'العميل' },
            { id: 'selectModel', label: 'النموذج' },
            { id: 'selectUnitSystem', label: 'الوحدة' },
            { id: 'items', label: 'البنود' }
        ];
        const curIdx = steps.findIndex(s => s.id === appState.billStep);

        const stepsBar = `
            <div style="display:flex; align-items:center; justify-content:center; gap:6px; margin-bottom:16px;">
                ${steps.map((s, i) => `
                    <button type="button" onclick="goToBillStep('${s.id}');" style="display:flex; align-items:center; gap:6px; border:none; background:transparent; cursor:pointer; padding:4px;">
                        <span style="width:28px; height:28px; border-radius:99px; font-size:12px; font-weight:800; display:flex; align-items:center; justify-content:center; background:${i <= curIdx ? 'var(--wg-btn-primary-bg)' : 'var(--wg-surface-variant)'}; color:${i <= curIdx ? '#FFFFFF' : 'var(--wg-text-secondary)'}; border:1px solid ${i <= curIdx ? 'transparent' : 'var(--wg-outline)'};">${i + 1}</span>
                        <span style="font-size:12px; font-weight:700; color:${i === curIdx ? 'var(--wg-crimson)' : 'var(--wg-text-secondary)'};">${s.label}</span>
                    </button>
                    ${i < steps.length - 1 ? `<span style="width:18px; height:2px; background:${i < curIdx ? 'var(--wg-crimson)' : 'var(--wg-outline)'};"></span>` : ''}
                `).join('')}
            </div>`;

        let body = '';
        if (appState.billStep === 'clientName') {
            body = `
                <div class="wg-card" style="padding:20px; max-width:520px; margin:0 auto;">
                    <h2 style="font-size:19px; font-weight:800; margin:0 0 6px;">اختر أو أدخل اسم العميل</h2>
                    <p style="font-size:12px; color:var(--wg-text-secondary); margin:0 0 14px;">عند اختيار عميل محفوظ يتم تطبيق نموذجه ووحدته الافتراضية تلقائياً (فقط عند بدء فاتورة جديدة).</p>
                    <label class="wg-label">اسم العميل</label>
                    <input type="text" id="billClientName" list="customersList" value="${esc(appState.currentBillClientName)}" placeholder="أدخل اسم العميل (اختياري)" class="wg-input" onkeydown="if(event.key==='Enter') confirmClientName();" />
                    <datalist id="customersList">${(appState.customers || []).map(c => `<option value="${esc(c.name)}"></option>`).join('')}</datalist>
                    <div style="margin-top:16px;">
                        <button type="button" onclick="confirmClientName();" class="wg-btn wg-btn-primary" style="width:100%;">متابعة</button>
                    </div>
                </div>`;
        } else if (appState.billStep === 'selectModel') {
            const hasRows = (appState.billItems || []).length > 0;
            body = `
                <div class="wg-card" style="padding:16px;">
                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:12px;">
                        <h2 style="font-size:18px; font-weight:800; margin:0;">اختر نموذج التسعير</h2>
                        <button type="button" onclick="appState.billStep='${hasRows ? 'items' : 'clientName'}'; render();" class="wg-btn wg-btn-outlined wg-btn-sm">رجوع</button>
                    </div>
                    ${hasRows ? `
                        <div style="padding:10px 12px; border-radius:12px; background:var(--wg-gold-soft); border:1px solid var(--wg-gold-border); color:var(--wg-gold-text); font-size:12px; font-weight:700; margin-bottom:12px;">
                            لديك ${fmt().itemsCount(appState.billItems.length)} مضاف حالياً (${esc(getBillUnitLabel(appState.billUnitSystem))}). اختيار نموذج جديد سيضع بنوده في صندوق ملون منفصل دون تغيير أسعار البنود السابقة.
                        </div>` : ''}
                    <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(220px, 1fr)); gap:10px;">
                        ${(appState.pricingModels || []).map(m => {
                            const sel = appState.selectedModel?.__backendId === m.__backendId;
                            return `
                                <button type="button" onclick="selectModelForBill('${esc(m.__backendId)}');" class="wg-card-compact clickable" style="text-align:right; border-color:${sel ? 'var(--wg-crimson)' : 'var(--wg-outline)'}; background:${sel ? 'var(--wg-crimson-soft)' : 'var(--wg-surface)'};">
                                    <div style="font-size:16px; font-weight:800; margin-bottom:4px;">${esc(m.pricingModelName)}</div>
                                    <div style="display:flex; flex-wrap:wrap; gap:6px;">
                                        <span class="wg-badge wg-badge-neutral">${fmt().categoriesCount((m.data || []).length)}</span>
                                        <span class="wg-badge wg-badge-gold">${esc(getBillUnitLabel(getModelUnitSystem(m)))}</span>
                                    </div>
                                </button>`;
                        }).join('')}
                    </div>
                </div>`;
        } else if (appState.billStep === 'selectUnitSystem') {
            body = `
                <div class="wg-card" style="padding:20px; max-width:480px; margin:0 auto;">
                    <h2 style="font-size:18px; font-weight:800; margin:0 0 6px;">اختر نظام حساب الكمية</h2>
                    <p style="font-size:12px; color:var(--wg-text-secondary); margin:0 0 14px;">النموذج النشط: <strong>${esc(appState.selectedModel?.pricingModelName || '')}</strong></p>
                    <select id="billUnitSystem" class="wg-select">
                        <option value="package" ${appState.billUnitSystem === 'package' ? 'selected' : ''}>نظام الدستة (12 قطعة)</option>
                        <option value="piece" ${appState.billUnitSystem === 'piece' ? 'selected' : ''}>نظام القطعة مباشرة</option>
                    </select>
                    <div style="display:flex; gap:10px; margin-top:16px;">
                        <button type="button" onclick="appState.billStep='selectModel'; render();" class="wg-btn wg-btn-outlined" style="flex:1;">رجوع</button>
                        <button type="button" onclick="confirmBillUnitSystem();" class="wg-btn wg-btn-primary" style="flex:1;">متابعة</button>
                    </div>
                </div>`;
        } else {
            const { sections, customRows } = E().PricingUtils.groupBillSections(appState.billItems, appState.selectedModel);
            const totalSum = (appState.billItems || []).reduce((s, i) => s + (Number(i.total) || 0), 0);

            body = `
                <div style="display:flex; flex-direction:column; gap:12px;">
                    <!-- Context Bar -->
                    <div class="wg-card-compact" style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px;">
                        <div style="display:flex; flex-wrap:wrap; gap:6px;">
                            <button type="button" class="wg-chip" onclick="goToBillStep('clientName');">العميل: ${esc(appState.currentBillClientName || 'بدون اسم')}</button>
                            <button type="button" class="wg-chip active-crimson" onclick="goToBillStep('selectModel');">النموذج النشط: ${esc(appState.selectedModel?.pricingModelName || '—')}</button>
                            <button type="button" class="wg-chip active-gold" onclick="goToBillStep('selectUnitSystem');">${esc(getBillUnitLabel(appState.billUnitSystem))}</button>
                        </div>
                    </div>

                    <!-- Add Row Card -->
                    <div class="wg-card" style="padding:14px;">
                        <div style="display:flex; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
                            <div style="flex:1; min-width:160px;">
                                <label class="wg-label">الفئة</label>
                                <select id="billCategory" class="wg-select" onchange="appState.lastBillInput={...(appState.lastBillInput||{}), category:this.value}; render();">
                                    ${(appState.selectedModel?.data || []).map((c, idx) => `<option value="${esc(c.name)}" ${(lastInput.category === c.name || (!lastInput.category && idx === 0)) ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
                                    <option value="مخصص" ${lastInput.category === 'مخصص' ? 'selected' : ''}>مخصص / خصم</option>
                                </select>
                            </div>
                        </div>

                        ${lastInput.category === 'مخصص' ? `
                            <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(140px, 1fr)); gap:8px; margin-bottom:10px;">
                                <select id="billCustomOperation" class="wg-select" onchange="appState.lastBillInput={...(appState.lastBillInput||{}), customOperation:this.value}; render();">
                                    <option value="add" ${lastInput.customOperation !== 'discount' ? 'selected' : ''}>إضافة بند</option>
                                    <option value="discount" ${lastInput.customOperation === 'discount' ? 'selected' : ''}>خصم من الإجمالي</option>
                                </select>
                                ${lastInput.customOperation !== 'discount' ? `
                                    <select id="billCustomSize" class="wg-select">
                                        <option value="">بدون مقاس</option>
                                        ${customSizeOptions.map(s => `<option value="${s}">${esc(formatSizeLabel(s))}</option>`).join('')}
                                    </select>` : ''}
                                <input type="number" id="billQuantityCustom" min="0.01" step="0.01" placeholder="الكمية" value="${esc(lastInput.quantity || '')}" class="wg-input" />
                                <input type="number" id="billCustomPrice" min="0.01" step="0.01" placeholder="${lastInput.customOperation === 'discount' ? 'قيمة الخصم' : 'سعر الوحدة'}" class="wg-input" />
                            </div>
                            <div style="display:flex; gap:8px;">
                                <input type="text" id="billCustomName" placeholder="${lastInput.customOperation === 'discount' ? 'اسم الخصم' : 'اسم البند'}" value="${esc(lastInput.customName || '')}" class="wg-input" style="flex:1;" />
                                <button type="button" onclick="addBillItem();" class="wg-btn wg-btn-emerald">${ic('plus', 18)} إضافة</button>
                            </div>
                        ` : `
                            <label class="wg-label">المقاس (يتوسط تلقائياً)</label>
                            <div id="wg-bill-size-strip" class="wg-size-strip">
                                ${billSizes.map(s => `<button type="button" class="wg-size-chip ${Number(activeSize) === Number(s) ? 'active' : ''}" onclick="wgViews.pickBillSize(${s});">${esc(formatSizeLabel(s))}</button>`).join('')}
                            </div>
                            <input type="hidden" id="billSize" value="${activeSize}" />
                            <div style="display:flex; gap:8px; margin-top:8px;">
                                <input type="number" id="billQuantity" min="0.01" step="0.01" placeholder="الكمية" value="${esc(lastInput.quantity || '')}" class="wg-input" style="flex:1;" onkeydown="if(event.key==='Enter') addBillItem();" />
                                <button type="button" onclick="addBillItem();" class="wg-btn wg-btn-emerald">${ic('plus', 18)} إضافة بند</button>
                            </div>
                        `}
                    </div>

                    <!-- Multi-Model Quick Actions Bar -->
                    ${(appState.billItems || []).length > 0 ? `
                        <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px;">
                            <div style="font-size:14px; font-weight:800;">بنود الفاتورة (${fmt().itemsCount(appState.billItems.length)})</div>
                            <div style="display:flex; flex-wrap:wrap; gap:8px;">
                                <button type="button" class="wg-btn wg-btn-outlined wg-btn-sm" onclick="wgViews.runSmartSortBill();">${ic('sort', 15)} ترتيب ذكي</button>
                                ${sections.length > 1 ? `<button type="button" class="wg-btn wg-btn-amber wg-btn-sm" onclick="wgViews.openRepriceModal('all');">${ic('swap', 15)} تغيير الكل</button>` : ''}
                            </div>
                        </div>
                    ` : ''}

                    <!-- Editor-Only Color-Coded Section Boxes -->
                    ${sections.map(sec => `
                        <div class="wg-section-box sec-${sec.slotIndex}">
                            <div class="wg-sec-head">
                                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                                    <span class="wg-sec-badge" dir="ltr">${esc(sec.modelName)}</span>
                                    ${typeof getPackagingBadgeHtml === 'function' ? getPackagingBadgeHtml(sec.modelName, true) : ''}
                                    <span style="font-size:12px; font-weight:700; color:var(--wg-text-secondary);">${fmt().itemsCount(sec.rows.length)} • <span class="wg-tabular">${fmt().formatCurrency(sec.subtotal)}</span></span>
                                </div>
                                <div style="display:flex; flex-wrap:wrap; gap:6px;">
                                    ${(sections.length > 1 || appState.selectedModel?.__backendId !== sec.modelId) && sec.modelId ? `
                                        <button type="button" class="wg-btn wg-btn-outlined wg-btn-sm" onclick="selectModelForBill('${esc(sec.modelId)}');">+ إضافة</button>` : ''}
                                    <button type="button" class="wg-btn wg-btn-outlined wg-btn-sm" onclick="wgViews.openRepriceModal('section', '${esc(sec.modelId)}', '${esc(sec.modelName)}');">
                                        ${sections.length > 1 ? 'تغيير نموذج القسم' : 'تغيير نموذج الفاتورة'}
                                    </button>
                                </div>
                            </div>
                            <div style="overflow-x:auto; padding:0 8px 6px;">
                                <table class="wg-table">
                                    <thead>
                                        <tr><th>الفئة</th><th>المقاس</th><th>السعر</th><th>الكمية</th><th>الإجمالي</th><th></th></tr>
                                    </thead>
                                    <tbody>
                                        ${sec.rows.map(({ item, originalIndex }) => `
                                            <tr>
                                                <td class="font-bold">${esc(item.category)}</td>
                                                <td class="wg-tabular">${esc(formatSizeLabel(item.size))}</td>
                                                <td class="wg-tabular"><span class="wg-ltr">${fmt().formatNumber2(item.unitPrice)}</span></td>
                                                <td class="wg-tabular"><span class="wg-ltr">${item.quantity}</span></td>
                                                <td class="wg-tabular font-extrabold"><span class="wg-ltr">${fmt().formatNumber2(item.total)}</span></td>
                                                <td><button type="button" class="wg-icon-btn ghost" style="width:32px;height:32px;min-width:32px;min-height:32px;color:var(--wg-danger);" onclick="removeBillItem(${originalIndex});">${ic('trash', 15)}</button></td>
                                            </tr>`).join('')}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    `).join('')}

                    <!-- Custom & Discounts Box (always at bottom) -->
                    ${customRows.length > 0 ? `
                        <div class="wg-section-box" style="border-color:var(--wg-outline-strong);">
                            <div class="wg-sec-head" style="background:var(--wg-surface-variant); border-bottom:1px solid var(--wg-outline);">
                                <span style="font-size:13px; font-weight:800;">بنود مخصصة وخصومات (${customRows.length})</span>
                            </div>
                            <div style="overflow-x:auto; padding:0 8px 6px;">
                                <table class="wg-table">
                                    <tbody>
                                        ${customRows.map(({ item, originalIndex }) => {
                                            const neg = Number(item.unitPrice) < 0;
                                            return `
                                                <tr style="${neg ? 'background:var(--wg-danger-soft); color:var(--wg-danger);' : ''}">
                                                    <td class="font-bold">${esc(item.category)}</td>
                                                    <td>${esc(item.size)}</td>
                                                    <td class="wg-tabular"><span class="wg-ltr">${fmt().formatNumber2(item.unitPrice)}</span></td>
                                                    <td class="wg-tabular"><span class="wg-ltr">${item.quantity}</span></td>
                                                    <td class="wg-tabular font-extrabold"><span class="wg-ltr">${fmt().formatNumber2(item.total)}</span></td>
                                                    <td><button type="button" class="wg-icon-btn ghost" style="width:32px;height:32px;min-width:32px;min-height:32px;color:var(--wg-danger);" onclick="removeBillItem(${originalIndex});">${ic('trash', 15)}</button></td>
                                                </tr>`;
                                        }).join('')}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ` : ''}

                    <!-- Summary & Save Bar -->
                    ${(appState.billItems || []).length > 0 ? `
                        <div style="padding:14px 16px; border-radius:18px; background:var(--wg-crimson-soft); border:1.5px solid var(--wg-crimson-border); display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px;">
                            <div>
                                <div style="font-size:12px; color:var(--wg-crimson); font-weight:700;">الإجمالي الكلي</div>
                                <div class="wg-tabular" style="font-size:24px; font-weight:800; color:var(--wg-crimson);">${fmt().formatCurrency(totalSum)}</div>
                            </div>
                            <button type="button" onclick="saveBill();" ${isLoading('saveBill') ? 'disabled' : ''} class="wg-btn wg-btn-primary" style="min-width:160px;">
                                ${isLoading('saveBill') ? '<div class="loading-spinner" style="width:18px;height:18px;"></div>' : ic('save', 18)}
                                <span>حفظ الفاتورة</span>
                            </button>
                        </div>
                    ` : ''}
                </div>`;
        }

        return `
            <div class="fade-in">
                ${renderTopHeader(isEditing ? 'تعديل الفاتورة' : 'إنشاء فاتورة جديدة', { showBack: true, onBack: 'cancelNewBill();' })}
                ${stepsBar}
                ${body}
            </div>`;
    };

    /* ── Pricing Models + 3-Phase New Model Wizard + Drag-Handle Column Manager ── */
    function renderColumnManagerHtml(targetMode) {
        // targetMode: 'new' | 'edit'
        const list = targetMode === 'edit'
            ? (appState.editingModel?.data || []).map(c => c.name)
            : (appState.newModelHeaders || [...E().DEFAULT_CATEGORIES_LTR]);

        return `
            <div style="display:flex; flex-direction:column; gap:10px;">
                <div style="font-size:12px; color:var(--wg-text-secondary); font-weight:700;">معاينة ترتيب الأعمدة (من اليسار إلى اليمين — عمود المقاس ثابت على اليمين):</div>
                <div style="display:flex; flex-wrap:wrap; gap:6px; padding:8px; border-radius:12px; background:var(--wg-bg); border:1px solid var(--wg-outline);">
                    ${list.map(n => `<span class="wg-badge wg-badge-neutral">${esc(n)}</span>`).join('')}
                    <span class="wg-badge wg-badge-gold">المقاس (ثابت)</span>
                </div>

                <div style="display:flex; flex-direction:column; gap:6px;">
                    ${list.map((name, idx) => `
                        <div class="wg-col-mgr-row" draggable="true"
                            ondragstart="wgViews.onColDragStart(event, ${idx}, '${targetMode}');"
                            ondragover="event.preventDefault();"
                            ondrop="wgViews.onColDrop(event, ${idx}, '${targetMode}');">
                            <span style="color:var(--wg-text-secondary); display:inline-flex;">${ic('dragHandle', 18)}</span>
                            <input type="text" class="wg-input" style="min-height:36px; padding:4px 10px; flex:1;" value="${esc(name)}"
                                onchange="wgViews.renameCol(${idx}, this.value, '${targetMode}');" />
                            <button type="button" class="wg-icon-btn ghost" style="width:34px;height:34px;min-width:34px;min-height:34px;color:var(--wg-danger);" onclick="wgViews.removeCol(${idx}, '${targetMode}');">${ic('trash', 15)}</button>
                        </div>`).join('')}
                    <div class="wg-col-mgr-row pinned">
                        <span>${ic('lock', 16)}</span>
                        <span style="font-weight:800; flex:1;">المقاس (ثابت دائماً على اليمين)</span>
                    </div>
                </div>

                <div style="display:flex; gap:8px;">
                    <input type="text" id="wg-new-col-${targetMode}" placeholder="اسم عمود جديد..." class="wg-input" style="flex:1;" onkeydown="if(event.key==='Enter'){event.preventDefault(); wgViews.addCol('${targetMode}');}" />
                    <button type="button" class="wg-btn wg-btn-primary wg-btn-sm" onclick="wgViews.addCol('${targetMode}');">إضافة</button>
                </div>
            </div>`;
    }

    function onColDragStart(ev, idx) {
        wgUi.dragColIdx = idx;
        ev.currentTarget.classList.add('dragging');
        if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move';
    }

    function onColDrop(ev, toIdx, targetMode) {
        ev.preventDefault();
        const fromIdx = wgUi.dragColIdx;
        wgUi.dragColIdx = null;
        if (fromIdx === null || fromIdx === toIdx) return;
        if (targetMode === 'edit' && appState.editingModel?.data) {
            const arr = appState.editingModel.data;
            const [moved] = arr.splice(fromIdx, 1);
            arr.splice(toIdx, 0, moved);
        } else {
            if (!Array.isArray(appState.newModelHeaders)) appState.newModelHeaders = [...E().DEFAULT_CATEGORIES_LTR];
            const [moved] = appState.newModelHeaders.splice(fromIdx, 1);
            appState.newModelHeaders.splice(toIdx, 0, moved);
        }
        render();
    }

    function addCol(targetMode) {
        const inp = document.getElementById(`wg-new-col-${targetMode}`);
        const name = (inp?.value || '').trim();
        if (!name) return;
        if (targetMode === 'edit' && appState.editingModel) {
            const sizes = getModelSizes(appState.editingModel);
            appState.editingModel.data.push({ name, prices: sizes.map(s => ({ size: s, price: 0 })) });
        } else {
            if (!Array.isArray(appState.newModelHeaders)) appState.newModelHeaders = [...E().DEFAULT_CATEGORIES_LTR];
            appState.newModelHeaders.push(name);
        }
        render();
    }

    function renameCol(idx, value, targetMode) {
        const clean = String(value || '').trim();
        if (!clean) return;
        if (targetMode === 'edit' && appState.editingModel?.data[idx]) {
            appState.editingModel.data[idx].name = clean;
        } else if (Array.isArray(appState.newModelHeaders)) {
            appState.newModelHeaders[idx] = clean;
        }
        render();
    }

    function removeCol(idx, targetMode) {
        if (targetMode === 'edit' && appState.editingModel?.data) {
            appState.editingModel.data.splice(idx, 1);
        } else if (Array.isArray(appState.newModelHeaders)) {
            appState.newModelHeaders.splice(idx, 1);
        }
        render();
    }

    window.renderPricing = function () {
        if (!Array.isArray(appState.newModelHeaders) || appState.newModelHeaders.length === 0) {
            appState.newModelHeaders = [...E().DEFAULT_CATEGORIES_LTR];
        }

        // Edit Mode with 3-Field Auto Model Name Builder + Drag-Handle Column Manager
        if (appState.editingModel) {
            const editSizes = getModelSizes(appState.editingModel);
            return `
                <div class="fade-in" style="display:flex; flex-direction:column; gap:12px;">
                    ${renderTopHeader('تعديل نموذج', {
                        showBack: true, onBack: 'cancelEdit();',
                        rightExtra: `<button type="button" onclick="saveModelEdits();" class="wg-btn wg-btn-emerald wg-btn-sm">${ic('save', 16)} حفظ</button>`
                    })}
                    <div class="wg-card" style="padding:16px; display:flex; flex-direction:column; gap:14px;">
                        ${typeof renderModelNameBuilderHtml === 'function'
                            ? renderModelNameBuilderHtml('edit', 'edit-model', { hiddenId: 'editModelName' })
                            : `<div><label class="wg-label">اسم النموذج</label><input type="text" class="wg-input" value="${esc(appState.editingModel.pricingModelName || '')}" oninput="if(appState.editingModel) appState.editingModel.pricingModelName=this.value;" /></div>`}
                        <div style="max-width:280px;">
                            <label class="wg-label">الوحدة المرجعية</label>
                            <select class="wg-select" onchange="if(appState.editingModel) appState.editingModel.unitSystem=this.value;">
                                <option value="package" ${getModelUnitSystem(appState.editingModel) === 'package' ? 'selected' : ''}>دستة (12 قطعة)</option>
                                <option value="piece" ${getModelUnitSystem(appState.editingModel) === 'piece' ? 'selected' : ''}>قطعة</option>
                            </select>
                        </div>
                    </div>

                    <div class="wg-card" style="padding:14px;">
                        <h3 style="font-size:15px; font-weight:800; margin:0 0 10px;">مدير الأعمدة والترتيب (اسحب لإعادة الترتيب)</h3>
                        ${renderColumnManagerHtml('edit')}
                    </div>

                    <div class="wg-card" style="padding:14px; overflow-x:auto;">
                        <table class="wg-table">
                            <thead>
                                <tr>
                                    <th>الفئة</th>
                                    ${editSizes.map(s => `<th class="wg-tabular">${esc(formatSizeLabel(s))}</th>`).join('')}
                                </tr>
                            </thead>
                            <tbody>
                                ${(appState.editingModel.data || []).map((cat, cIdx) => `
                                    <tr>
                                        <td class="font-bold">${esc(cat.name)}</td>
                                        ${editSizes.map(sz => {
                                            const pr = (cat.prices || []).find(p => parseInt(p.size, 10) === parseInt(sz, 10));
                                            return `<td><input type="number" min="0" step="0.01" class="wg-input wg-tabular" style="min-height:36px; width:74px; padding:4px; text-align:center;" value="${pr ? pr.price : 0}" onchange="updatePriceBySize(${cIdx}, ${sz}, this.value);" /></td>`;
                                        }).join('')}
                                    </tr>`).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>`;
        }

        // 3-Phase Create New Model Wizard
        if (appState.pricingViewMode === 'create') {
            const step = wgUi.newModelStep || 1;
            const from = Math.min(appState.newModelSizeFrom || 22, appState.newModelSizeTo || 56);
            const to = Math.max(appState.newModelSizeFrom || 22, appState.newModelSizeTo || 56);
            const previewSizes = SIZES.filter(s => s >= from && s <= to);

            return `
                <div class="fade-in" style="display:flex; flex-direction:column; gap:14px;">
                    ${renderTopHeader('نموذج تسعير جديد', { showBack: true, onBack: 'wgUi.newModelStep=1; appState._newModelNameDraft=null; closeCreateModelView();' })}

                    <div class="wg-segmented">
                        <button type="button" class="wg-seg-btn ${step === 1 ? 'active' : ''}" onclick="wgUi.newModelStep=1; render();">1. البيانات</button>
                        <button type="button" class="wg-seg-btn ${step === 2 ? 'active' : ''}" onclick="wgUi.newModelStep=2; render();">2. المقاسات</button>
                        <button type="button" class="wg-seg-btn ${step === 3 ? 'active' : ''}" onclick="wgUi.newModelStep=3; render();">3. الأعمدة</button>
                    </div>

                    <form onsubmit="createPricingModel(event);" class="wg-card" style="padding:18px; display:flex; flex-direction:column; gap:14px;">
                        ${step === 1 ? `
                            ${typeof renderModelNameBuilderHtml === 'function'
                                ? renderModelNameBuilderHtml('new', 'new-model', { hiddenId: 'modelName' })
                                : `<div><label class="wg-label">اسم النموذج</label><input type="text" id="modelName" required value="${esc(appState.newModelName || '')}" oninput="appState.newModelName=this.value;" placeholder="مثال: A_25-10" class="wg-input" /></div>`}
                            <div>
                                <label class="wg-label">الوحدة الافتراضية</label>
                                <select id="newModelUnitSystem" class="wg-select" onchange="appState.newModelUnitSystem=this.value;">
                                    <option value="package" ${appState.newModelUnitSystem !== 'piece' ? 'selected' : ''}>نظام الدستة (12 قطعة)</option>
                                    <option value="piece" ${appState.newModelUnitSystem === 'piece' ? 'selected' : ''}>نظام القطعة مباشرة</option>
                                </select>
                            </div>
                            <button type="button" class="wg-btn wg-btn-primary" onclick="if(typeof syncModelNameBuilder==='function') syncModelNameBuilder('new','new-model'); const d=appState._newModelNameDraft; if(!(appState.newModelName||'').trim() || (d && !d.isLegacy && !String(d.date||'').trim())){showToast('اختر النوع وأدخل التاريخ (DD-MM)','error');return;} wgUi.newModelStep=2; render();">التالي: المقاسات</button>
                        ` : step === 2 ? `
                            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                                <div>
                                    <label class="wg-label">من مقاس</label>
                                    <select id="newModelSizeFrom" class="wg-select" onchange="appState.newModelSizeFrom=parseInt(this.value,10); render();">
                                        ${SIZES.map(s => `<option value="${s}" ${s === from ? 'selected' : ''}>${esc(formatSizeLabel(s))}</option>`).join('')}
                                    </select>
                                </div>
                                <div>
                                    <label class="wg-label">إلى مقاس</label>
                                    <select id="newModelSizeTo" class="wg-select" onchange="appState.newModelSizeTo=parseInt(this.value,10); render();">
                                        ${SIZES.map(s => `<option value="${s}" ${s === to ? 'selected' : ''}>${esc(formatSizeLabel(s))}</option>`).join('')}
                                    </select>
                                </div>
                            </div>
                            <div class="wg-card-nested" style="padding:12px;">
                                <div style="font-size:12px; font-weight:700; color:var(--wg-text-secondary); margin-bottom:6px;">معاينة (${fmt().sizesCount(previewSizes.length)}):</div>
                                <div style="display:flex; flex-wrap:wrap; gap:6px;">
                                    ${previewSizes.map(s => `<span class="wg-badge wg-badge-gold wg-tabular">${esc(formatSizeLabel(s))}</span>`).join('')}
                                </div>
                            </div>
                            <div style="display:flex; gap:10px;">
                                <button type="button" class="wg-btn wg-btn-outlined" style="flex:1;" onclick="wgUi.newModelStep=1; render();">السابق</button>
                                <button type="button" class="wg-btn wg-btn-primary" style="flex:1;" onclick="wgUi.newModelStep=3; render();">التالي: الأعمدة</button>
                            </div>
                        ` : `
                            ${renderColumnManagerHtml('new')}
                            <div style="display:flex; gap:10px;">
                                <button type="button" class="wg-btn wg-btn-outlined" style="flex:1;" onclick="wgUi.newModelStep=2; render();">السابق</button>
                                <button type="submit" class="wg-btn wg-btn-emerald" style="flex:1;">${ic('save', 18)} إنشاء النموذج</button>
                            </div>
                        `}
                    </form>
                </div>`;
        }

        const activeModels = appState.pricingModels || [];
        const archivedModels = appState.archivedPricingModels || [];
        const displayed = appState.pricingTab === 'archived' ? archivedModels : activeModels;

        return `
            <div class="fade-in" style="display:flex; flex-direction:column; gap:12px;">
                ${renderTopHeader('التسعير', {
                    rightExtra: `<span class="wg-badge wg-badge-gold">PNG: ${esc(PNG_EXPORT_QUALITIES[getPngExportQuality()]?.label || 'عالية')}</span>`
                })}

                <div style="display:flex; flex-wrap:wrap; gap:8px;">
                    <input type="file" id="excelFileInput" multiple accept=".xlsx, .xls" onchange="importFromExcel(event)" class="hidden">
                    <button type="button" class="wg-btn wg-btn-emerald wg-btn-sm" onclick="triggerFileInput();">${ic('excel', 15)} استيراد Excel</button>
                    <button type="button" class="wg-btn wg-btn-amber wg-btn-sm" onclick="openBulkAdjustModal();" ${activeModels.length === 0 ? 'disabled' : ''}>${ic('sliders', 15)} تعديل جماعي</button>
                </div>

                <div class="wg-segmented">
                    <button type="button" class="wg-seg-btn ${appState.pricingTab !== 'archived' ? 'active' : ''}" onclick="setPricingTab('active');">النشطة (${activeModels.length})</button>
                    <button type="button" class="wg-seg-btn ${appState.pricingTab === 'archived' ? 'active' : ''}" onclick="wgUi.archivedLoaded=true; setPricingTab('archived');">الأرشيف (${archivedModels.length})</button>
                </div>

                ${displayed.length === 0 ? `
                    <div class="wg-card" style="padding:40px 20px; text-align:center;">
                        <div style="color:var(--wg-crimson); opacity:0.35; margin-bottom:10px;">${ic('pricing', 48)}</div>
                        <div style="font-size:15px; font-weight:700; color:var(--wg-text-secondary);">${appState.pricingTab === 'archived' ? 'لا توجد نماذج مؤرشفة' : 'لا توجد نماذج تسعير نشطة'}</div>
                    </div>
                ` : `
                    <div style="display:flex; flex-direction:column; gap:8px;">
                        ${displayed.map(model => {
                            const mid = esc(model.__backendId);
                            const sizes = getModelSizes(model);
                            const isArch = !!(model.isDeleted || model.archived);
                            const totalPrices = (model.data || []).reduce((s, c) => s + (c.prices || []).filter(p => p.price > 0).length, 0);
                            const totalPoss = (model.data || []).length * sizes.length;
                            const pct = totalPoss > 0 ? Math.round((totalPrices / totalPoss) * 100) : 0;
                            const menuItems = isArch ? [
                                { label: 'عرض النموذج', icon: 'view', action: `viewModelDetails('${mid}');` },
                                { label: 'استعادة للنشيط', icon: 'restore', cls: 'emerald', action: `restorePricingModel('${mid}');` }
                            ] : [
                                { label: 'تعديل الأسعار', icon: 'edit', action: `editModel(appState.pricingModels.find(m=>m.__backendId==='${mid}'));` },
                                { label: 'تعديل متقدم', icon: 'sliders', action: `openAdjustModal('${mid}');` },
                                { label: 'نسخ النموذج', icon: 'copy', action: `duplicateModel('${mid}');` },
                                { label: 'تصدير Excel', icon: 'excel', action: `exportModelToExcel('${mid}');` },
                                { label: 'تصدير PNG', icon: 'image', action: `exportModelToImage('${mid}');` },
                                { label: 'أرشفة النموذج', icon: 'archive', cls: 'danger', action: `wgViews.archiveModel('${mid}');` }
                            ];
                            return `
                                <div class="wg-card-compact clickable" onclick="viewModelDetails('${mid}');">
                                    <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px;">
                                        <div style="min-width:0; flex:1;">
                                            <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px;">
                                                <h3 dir="ltr" class="wg-ltr" style="font-size:16px; font-weight:800; margin:0; color:var(--wg-text-primary);">${esc(model.pricingModelName)}</h3>
                                                ${typeof getPackagingBadgeHtml === 'function' ? getPackagingBadgeHtml(model.pricingModelName, true) : ''}
                                                ${isArch ? '<span class="wg-badge wg-badge-gold">مؤرشف</span>' : ''}
                                            </div>
                                            <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:6px;">
                                                <span class="wg-badge wg-badge-crimson">${esc(getBillUnitLabel(getModelUnitSystem(model)))}</span>
                                                <span class="wg-badge wg-badge-neutral">${fmt().categoriesCount((model.data || []).length)}</span>
                                                <span class="wg-badge wg-badge-neutral">${fmt().sizesCount(sizes.length)}</span>
                                            </div>
                                            <div style="display:flex; align-items:center; gap:8px; margin-top:8px;">
                                                <div style="flex:1; height:6px; border-radius:99px; background:var(--wg-surface-variant); overflow:hidden;">
                                                    <div style="width:${pct}%; height:100%; background:${isArch ? 'var(--wg-amber)' : 'var(--wg-emerald)'};"></div>
                                                </div>
                                                <span class="wg-tabular" style="font-size:11px; font-weight:700; color:var(--wg-text-secondary);">${totalPrices}/${totalPoss} (${pct}%)</span>
                                            </div>
                                        </div>
                                        ${renderOverflowMenu(`mod-${mid}`, menuItems)}
                                    </div>
                                </div>`;
                        }).join('')}
                    </div>
                `}
            </div>
            ${renderFab('نموذج جديد', 'plus', 'wgUi.newModelStep=1; appState.newModelName=""; appState._newModelNameDraft=null; appState.newModelHeaders=[...WGEngine.DEFAULT_CATEGORIES_LTR]; openCreateModelView();')}`;
    };

    async function archiveModel(mid) {
        const model = (appState.pricingModels || []).find(m => m.__backendId === mid);
        if (!model) return;
        const res = await window.dataSdk.delete(model);
        if (res?.isOk) showToast('تم أرشفة النموذج بنجاح', 'success');
    }

    /* ── Customers (Compact Cards + Conditional Wrapping Tags + ⋮ + FAB) ── */
    window.renderCustomers = function () {
        const sorted = [...(appState.customers || [])].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
        return `
            <div class="fade-in" style="display:flex; flex-direction:column; gap:12px;">
                ${renderTopHeader('العملاء')}
                <div class="wg-badge wg-badge-success" style="align-self:flex-start;">${fmt().customersCount(sorted.length)}</div>

                ${sorted.length === 0 ? `
                    <div class="wg-card" style="padding:40px 20px; text-align:center;">
                        <div style="color:var(--wg-crimson); opacity:0.35; margin-bottom:10px;">${ic('user', 48)}</div>
                        <div style="font-size:15px; font-weight:700; color:var(--wg-text-secondary);">لا يوجد عملاء بعد</div>
                    </div>
                ` : `
                    <div style="display:flex; flex-direction:column; gap:8px;">
                        ${sorted.map(c => {
                            const cid = esc(c.__backendId);
                            const defModel = getCustomerDefaultModel(c);
                            const defUnit = (c.defaultUnitSystem === 'package' || c.defaultUnitSystem === 'piece') ? getBillUnitLabel(c.defaultUnitSystem) : '';
                            const billCount = getCustomerBillCount(c.name);
                            const tags = [];
                            if (defModel) tags.push(`<span class="wg-badge wg-badge-gold">${esc(defModel.pricingModelName)}</span>`);
                            if (defUnit) tags.push(`<span class="wg-badge wg-badge-success">${esc(defUnit)}</span>`);
                            if (billCount > 0) tags.push(`<span class="wg-badge wg-badge-neutral">${fmt().billsCount(billCount)}</span>`);
                            const initial = (c.name || 'ع').trim().charAt(0);
                            return `
                                <div class="wg-card-compact clickable" onclick="openCustomerDetails('${cid}');">
                                    <div style="display:flex; align-items:flex-start; gap:12px;">
                                        <div style="width:42px; height:42px; border-radius:12px; background:var(--wg-crimson-soft); color:var(--wg-crimson); display:flex; align-items:center; justify-content:center; font-size:17px; font-weight:800; flex-shrink:0;">${esc(initial)}</div>
                                        <div style="min-width:0; flex:1;">
                                            <div style="font-size:15px; font-weight:800; color:var(--wg-text-primary);">${esc(c.name)}</div>
                                            ${c.phone ? `<div class="wg-ltr" style="font-size:12px; color:var(--wg-text-secondary);">${esc(c.phone)}</div>` : ''}
                                            ${tags.length > 0 ? `<div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:6px;">${tags.join('')}</div>` : ''}
                                        </div>
                                        ${renderOverflowMenu(`cust-${cid}`, [
                                            { label: 'تعديل العميل', icon: 'edit', action: `wgViews.openCustomerModal('${cid}');` },
                                            { label: 'حذف العميل', icon: 'trash', cls: 'danger', action: `deleteCustomer('${cid}');` }
                                        ])}
                                    </div>
                                </div>`;
                        }).join('')}
                    </div>
                `}
            </div>
            ${renderFab('عميل جديد', 'plus', 'wgViews.openCustomerModal(null);')}`;
    };

    function openCustomerModal(editingId = null) {
        wgUi.customerModal = { editingId };
        render();
    }

    async function saveCustomerModal(e) {
        e.preventDefault();
        const name = sanitizeClientNameInput(document.getElementById('cm-name')?.value || '');
        if (!name) return showToast('أدخل اسم العميل', 'error');
        const phone = (document.getElementById('cm-phone')?.value || '').trim();
        const address = (document.getElementById('cm-address')?.value || '').trim();
        const notes = (document.getElementById('cm-notes')?.value || '').trim();
        const defaultModelId = document.getElementById('cm-model')?.value || '';
        const model = (appState.pricingModels || []).find(m => m.__backendId === defaultModelId);
        const defaultUnitSystem = document.getElementById('cm-unit')?.value || '';
        const now = new Date().toISOString();

        if (wgUi.customerModal?.editingId) {
            const orig = (appState.customers || []).find(c => c.__backendId === wgUi.customerModal.editingId);
            await window.dataSdk.update({ ...orig, name, phone, address, notes, defaultModelId, defaultModelName: model?.pricingModelName || '', defaultUnitSystem, updatedAt: now });
            showToast('تم تحديث بيانات العميل', 'success');
        } else {
            await window.dataSdk.create({ type: 'customer', name, phone, address, notes, defaultModelId, defaultModelName: model?.pricingModelName || '', defaultUnitSystem, createdAt: now, updatedAt: now });
            showToast('تم إضافة العميل بنجاح', 'success');
        }
        wgUi.customerModal = null;
        render();
    }

    /* ── Storage Screen (Cloud Firestore Live Sync + One-Way Drive Backup + Safe JSON Import + Archive Restore) ── */
    window.renderStorage = function () {
        const fbStatus = window.WGFirebaseStatus || {};
        const isFirestore = appState.storageMode === 'firestore';
        const isPreview = !!wgUi.isPreviewMode;
        const driveBackup = window.WGDriveBackupStatus || {};
        const drivePrefs = E().DrivePrefsManager.get();
        const archivedModels = appState.archivedPricingModels || [];
        const backingUp = typeof isLoading === 'function' && isLoading('driveBackup');
        const importing = typeof isLoading === 'function' && isLoading('storageImport');

        const iconColor = isPreview
            ? 'var(--wg-amber)'
            : (isFirestore ? (fbStatus.fromCache ? 'var(--wg-amber)' : 'var(--wg-emerald)') : 'var(--wg-text-secondary)');
        const statusBg = isPreview
            ? 'var(--wg-gold-soft)'
            : (isFirestore ? (fbStatus.fromCache ? 'var(--wg-gold-soft)' : 'var(--wg-success-bg)') : 'var(--wg-surface-variant)');
        const statusBorder = isPreview
            ? 'var(--wg-gold-border)'
            : (isFirestore ? (fbStatus.fromCache ? 'var(--wg-gold-border)' : 'var(--wg-success-border)') : 'var(--wg-outline)');
        const statusLabel = isPreview
            ? 'وضع المعاينة المحلي (منفصل عن السحابة)'
            : (isFirestore
                ? (fbStatus.hasPendingWrites
                    ? 'جاري مزامنة التعديلات المعلقة...'
                    : (fbStatus.fromCache ? 'متصل (قراءة من الذاكرة المؤقتة دون إنترنت)' : 'متزامن لحظياً مع Cloud Firestore'))
                : 'غير متصل بحساب Google');
        const lastSyncText = fbStatus.lastSyncedAt
            ? new Date(fbStatus.lastSyncedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
            : '';

        return `
            <div class="fade-in" style="display:flex; flex-direction:column; gap:12px;">
                ${renderTopHeader('التخزين والنسخ الاحتياطي')}

                <!-- Primary Database: Cloud Firestore -->
                <section class="wg-card" style="padding:16px; display:flex; flex-direction:column; gap:12px;">
                    <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px; padding:12px; border-radius:14px; background:${statusBg}; border:1px solid ${statusBorder};">
                        <div style="display:flex; align-items:center; gap:10px; min-width:0;">
                            <span style="color:${iconColor}; display:flex;">${ic(isFirestore ? 'cloud' : 'cloudOff', 26, iconColor)}</span>
                            <div style="min-width:0;">
                                <div style="font-size:15px; font-weight:800; color:var(--wg-text-primary);">Cloud Firestore</div>
                                <div style="font-size:12px; font-weight:700; color:${iconColor};">${esc(statusLabel)}${lastSyncText ? ` • ${esc(lastSyncText)}` : ''}</div>
                                ${isFirestore && fbStatus.projectId ? `<div class="wg-ltr" style="font-size:11px; color:var(--wg-text-secondary); margin-top:2px;">${esc(fbStatus.projectId)}</div>` : ''}
                            </div>
                        </div>
                        ${isFirestore
                            ? `<button type="button" onclick="window.WGFirebase && window.WGFirebase.fetchFullUnifiedRaw().then(() => { showToast('تم تحديث البيانات من Cloud Firestore','success'); render(); });" class="wg-btn wg-btn-emerald wg-btn-sm">${ic('refresh', 16)} تحديث</button>`
                            : (!isPreview ? `<button type="button" onclick="signInWithGoogle();" class="wg-btn wg-btn-primary wg-btn-sm">تسجيل الدخول بـ Google</button>` : '')}
                    </div>
                </section>

                <!-- KPIs -->
                <div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px;">
                    <div class="wg-card-compact"><div style="font-size:12px; color:var(--wg-text-secondary);">نماذج نشطة</div><div class="wg-tabular font-extrabold" style="font-size:22px; color:var(--wg-crimson);">${(appState.pricingModels || []).length}</div></div>
                    <div class="wg-card-compact">
                        <div style="font-size:12px; color:var(--wg-text-secondary);">نماذج مؤرشفة</div>
                        <div style="display:flex; align-items:center; justify-content:space-between; gap:6px;">
                            <div class="wg-tabular font-extrabold" style="font-size:22px; color:var(--wg-amber);">${archivedModels.length}</div>
                            ${isFirestore && !fbStatus.archivedLoaded ? `<button type="button" class="wg-btn wg-btn-outlined wg-btn-sm" onclick="window.WGFirebase.loadArchivedModels({force:true});">عرض</button>` : ''}
                        </div>
                    </div>
                    <div class="wg-card-compact"><div style="font-size:12px; color:var(--wg-text-secondary);">الفواتير</div><div class="wg-tabular font-extrabold" style="font-size:22px; color:var(--wg-emerald);">${(appState.bills || []).length}</div></div>
                    <div class="wg-card-compact"><div style="font-size:12px; color:var(--wg-text-secondary);">العملاء</div><div class="wg-tabular font-extrabold" style="font-size:22px;">${(appState.customers || []).length}</div></div>
                </div>

                <!-- Optional One-Way Google Drive Backup -->
                <section class="wg-card" style="padding:16px; display:flex; flex-direction:column; gap:12px;">
                    <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px;">
                        <div>
                            <h2 style="font-size:15px; font-weight:800; margin:0;">Google Drive (نسخ احتياطي أحادي الاتجاه)</h2>
                            <p style="font-size:12px; color:var(--wg-text-secondary); margin:4px 0 0;">يتم رفع نسخة JSON كاملة (بما فيها الأرشيف وملفات التكلفة) إلى Drive فقط عند الضغط — لا تتم القراءة منه كقاعدة بيانات.</p>
                            ${driveBackup.lastBackupAt ? `<div style="font-size:11px; color:var(--wg-emerald); font-weight:700; margin-top:4px;">آخر نسخة مرفوعة: ${esc(new Date(driveBackup.lastBackupAt).toLocaleString('ar-EG'))}</div>` : ''}
                        </div>
                        <button type="button" ${!isFirestore || backingUp ? 'disabled' : ''} onclick="window.WGFirebase && window.WGFirebase.uploadOneWayDriveBackup();" class="wg-btn wg-btn-primary wg-btn-sm">
                            ${backingUp ? '<div class="loading-spinner" style="width:15px;height:15px;"></div>' : ic('upload', 16)}
                            <span>رفع نسخة إلى Drive</span>
                        </button>
                    </div>
                    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:10px;">
                        <div>
                            <label class="wg-label">معرّف ملف مخصص (اختياري)</label>
                            <input type="text" id="wg-drive-file-id" class="wg-input wg-ltr" value="${esc(drivePrefs.customFileId)}" placeholder="ID أو رابط الملف" />
                        </div>
                        <div>
                            <label class="wg-label">معرّف مجلد مخصص (اختياري)</label>
                            <input type="text" id="wg-drive-folder-id" class="wg-input wg-ltr" value="${esc(drivePrefs.customFolderId)}" placeholder="ID أو رابط المجلد" />
                        </div>
                    </div>
                    <button type="button" class="wg-btn wg-btn-outlined wg-btn-sm" style="align-self:flex-start;" onclick="wgViews.saveDriveIds();">حفظ معرّفات Drive</button>
                </section>

                <!-- Local JSON Backup & Safe One-Time Import -->
                <section class="wg-card" style="padding:16px;">
                    <h2 style="font-size:15px; font-weight:800; margin:0 0 6px;">النسخ الاحتياطي المحلي والاستيراد الآمن (JSON)</h2>
                    <p style="font-size:12px; color:var(--wg-text-secondary); margin:0 0 12px;">يعرض الاستيراد معاينة كاملة قبل الحفظ ولا يكتب فوق أي سجل أحدث محفوظ من تطبيق الأندرويد.</p>
                    <div style="display:flex; flex-wrap:wrap; gap:8px;">
                        <button type="button" class="wg-btn wg-btn-emerald" onclick="storageExportJSON();">${ic('download', 17)} تصدير white_gold_app_data.json</button>
                        <button type="button" ${importing ? 'disabled' : ''} class="wg-btn wg-btn-amber" onclick="storageImportJSON();">${ic('upload', 17)} ${importing ? 'جاري التحليل...' : 'استيراد نسخة JSON (معاينة أولاً)'}</button>
                    </div>
                </section>

                <!-- Archived Pricing Models (Lazy-loaded on demand) -->
                <section class="wg-card" style="padding:16px;">
                    <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px;">
                        <h2 style="font-size:15px; font-weight:800; margin:0;">أرشيف نماذج التسعير (${archivedModels.length})</h2>
                        ${isFirestore ? `<button type="button" class="wg-btn wg-btn-outlined wg-btn-sm" onclick="window.WGFirebase.loadArchivedModels({force:true}).then(() => showToast('تم تحميل النماذج المؤرشفة','success'));">${ic('refresh', 15)} ${fbStatus.archivedLoaded ? 'تحديث الأرشيف' : 'تحميل الأرشيف'}</button>` : ''}
                    </div>
                    ${archivedModels.length === 0 ? `<div style="font-size:13px; color:var(--wg-text-secondary);">${isFirestore && !fbStatus.archivedLoaded ? 'اضغط «تحميل الأرشيف» لعرض النماذج المؤرشفة.' : 'لا توجد نماذج مؤرشفة حالياً.'}</div>` : `
                        <div style="display:flex; flex-direction:column; gap:8px;">
                            ${archivedModels.map(m => {
                                const mid = esc(m.__backendId);
                                return `
                                    <div class="wg-card-compact" style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                                        <div>
                                            <div style="font-size:14px; font-weight:800;">${esc(m.pricingModelName)}</div>
                                            <span class="wg-badge wg-badge-gold" style="margin-top:4px;">مؤرشف</span>
                                        </div>
                                        ${renderOverflowMenu(`arch-${mid}`, [
                                            { label: 'استعادة للنشيط', icon: 'restore', cls: 'emerald', action: `restorePricingModel('${mid}');` },
                                            { label: 'عرض النموذج', icon: 'view', action: `viewModelDetails('${mid}');` }
                                        ])}
                                    </div>`;
                            }).join('')}
                        </div>`}
                </section>
            </div>`;
    };

    function saveDriveIds() {
        const rawFile = document.getElementById('wg-drive-file-id')?.value || '';
        const rawFolder = document.getElementById('wg-drive-folder-id')?.value || '';
        const customFileId = E().DrivePrefsManager.extractDriveId(rawFile);
        const customFolderId = E().DrivePrefsManager.extractDriveId(rawFolder);
        E().DrivePrefsManager.save({ customFileId, customFolderId });
        showToast('تم حفظ معرّفات Google Drive', 'success');
        render();
    }

    async function commitBackupImport() {
        const m = wgUi.backupImportModal;
        if (!m || m.committing || !window.WGFirebase?.importBackupJson) return;
        m.committing = true;
        render();
        try {
            const res = await window.WGFirebase.importBackupJson(m.rawData, { dryRun: false });
            wgUi.backupImportModal = null;
            showToast(`تم استيراد ${res.totalWrites} سجل بنجاح (تخطي ${res.skippedNewer} سجل أحدث)`, 'success');
            render();
        } catch (err) {
            console.error('Backup import commit failed:', err);
            m.committing = false;
            showToast(err?.message || 'حدث خطأ أثناء الاستيراد', 'error');
            render();
        }
    }

    function resolveAccountDisplay() {
        const isPreview = !!wgUi.isPreviewMode || appState.currentUser?.source === 'preview';
        const isFirestore = !isPreview && appState.storageMode === 'firestore';
        const fbStatus = window.WGFirebaseStatus || {};
        const rawEmail = String(appState.currentUser?.email || '').trim();
        const cachedProfile = !isPreview ? E().SessionManager.getProfile?.() : null;
        const email = isPreview
            ? 'preview@whitegold.local'
            : ((rawEmail && rawEmail !== 'preview@whitegold.local' ? rawEmail : '') || cachedProfile?.email || '');
        const rawName = String(appState.currentUser?.name || '').trim();
        const name = isPreview
            ? 'معاينة محلية'
            : ((rawName && rawName !== 'مدير النظام' && rawName !== 'معاينة محلية' ? rawName : '') || cachedProfile?.name || (isFirestore ? 'حساب Google' : 'حساب محلي'));
        const rawPhoto = isPreview
            ? ''
            : (String(appState.currentUser?.photoUrl || '').trim() || cachedProfile?.photoUrl || '');
        const photoUrl = /^https?:\/\//i.test(rawPhoto) ? rawPhoto : '';

        const initialsSource = (name && name !== 'حساب Google' && name !== 'حساب محلي' ? name : email) || 'WG';
        const parts = initialsSource.replace(/[@._-]+/g, ' ').trim().split(/\s+/).filter(Boolean);
        const initials = parts.length >= 2
            ? (Array.from(parts[0])[0] + Array.from(parts[1])[0]).toUpperCase()
            : Array.from(initialsSource).slice(0, 2).join('').toUpperCase();

        const isDrive = isFirestore;
        const driveExpired = false;
        let statusLabel = 'تخزين محلي';
        let statusBadgeClass = 'wg-badge-neutral';
        let statusIcon = 'cloudOff';
        if (isPreview) {
            statusLabel = 'وضع المعاينة المحلي';
            statusBadgeClass = 'wg-badge-gold';
            statusIcon = 'shield';
        } else if (isFirestore) {
            statusLabel = fbStatus.fromCache ? 'متصل (ذاكرة مؤقتة دون إنترنت)' : 'متزامن مع Cloud Firestore';
            statusBadgeClass = fbStatus.fromCache ? 'wg-badge-gold' : 'wg-badge-success';
            statusIcon = 'cloud';
        }

        const hubSubtitle = isPreview
            ? 'معاينة محلية (بيانات مؤقتة)'
            : (email || (isFirestore ? 'متصل بـ Cloud Firestore' : 'حساب محلي (غير متصل)'));

        return { isPreview, isDrive, isFirestore, driveExpired, email, name, photoUrl, initials, statusLabel, statusBadgeClass, statusIcon, hubSubtitle };
    }

    /* ── Settings Hub + Unified Costing & Production Profiles + Timelines + Wizards ── */
    window.renderSettings = function () {
        const sec = wgUi.settingsSection || 'HUB';
        const { fabric, sewing, fabList, sewList } = getActiveProfiles();

        if (sec === 'HUB') {
            const acct = resolveAccountDisplay();
            const email = acct.hubSubtitle;
            const modeLabel = E().ThemeManager.getMode() === 'dark' ? 'داكن' : E().ThemeManager.getMode() === 'light' ? 'فاتح' : 'تلقائي';
            const qLabel = PNG_EXPORT_QUALITIES[getPngExportQuality()]?.label || 'عالية (3x)';

            return `
                <div class="fade-in" style="display:flex; flex-direction:column; gap:10px;">
                    ${renderTopHeader('الإعدادات', { showBack: true, onBack: "appState.currentView='dashboard'; render();" })}

                    <button type="button" class="wg-hub-row" onclick="wgViews.pushSettingsSection('COSTING_PROFILES');">
                        <span class="wg-hub-icon" style="background:var(--wg-crimson-soft); color:var(--wg-crimson);">${ic('layers', 22)}</span>
                        <div style="flex:1; min-width:0;">
                            <div style="font-size:15px; font-weight:800;">ملفات التكلفة والإنتاج</div>
                            <div style="font-size:12px; color:var(--wg-text-secondary);">القماش والصباغة والخياطة والنقاط الزمنية</div>
                        </div>
                        ${ic('chevronLeft', 18, 'var(--wg-text-secondary)')}
                    </button>

                    <button type="button" class="wg-hub-row" onclick="wgViews.pushSettingsSection('APPEARANCE');">
                        <span class="wg-hub-icon" style="background:var(--wg-gold-soft); color:var(--wg-gold-text);">${ic('moon', 22)}</span>
                        <div style="flex:1; min-width:0;">
                            <div style="font-size:15px; font-weight:800;">مظهر التطبيق</div>
                            <div style="font-size:12px; color:var(--wg-text-secondary);">${esc(modeLabel)} • واجهة فقط دون التأثير على التصدير</div>
                        </div>
                        ${ic('chevronLeft', 18, 'var(--wg-text-secondary)')}
                    </button>

                    <button type="button" class="wg-hub-row" onclick="wgViews.pushSettingsSection('COMPANY');">
                        <span class="wg-hub-icon" style="background:var(--wg-surface-variant); color:var(--wg-text-primary);">${ic('factory', 22)}</span>
                        <div style="flex:1; min-width:0;">
                            <div style="font-size:15px; font-weight:800;">بيانات الشركة والشعار</div>
                            <div style="font-size:12px; color:var(--wg-text-secondary);">${esc(appState.companySettings.name)}</div>
                        </div>
                        ${ic('chevronLeft', 18, 'var(--wg-text-secondary)')}
                    </button>

                    <button type="button" class="wg-hub-row" onclick="wgViews.pushSettingsSection('PNG_QUALITY');">
                        <span class="wg-hub-icon" style="background:var(--wg-success-bg); color:var(--wg-emerald);">${ic('image', 22)}</span>
                        <div style="flex:1; min-width:0;">
                            <div style="font-size:15px; font-weight:800;">جودة تصدير PNG</div>
                            <div style="font-size:12px; color:var(--wg-text-secondary);">${esc(qLabel)}</div>
                        </div>
                        ${ic('chevronLeft', 18, 'var(--wg-text-secondary)')}
                    </button>

                    <button type="button" class="wg-hub-row" onclick="wgViews.pushSettingsSection('MODEL_COLORS');">
                        <span class="wg-hub-icon" style="background:var(--wg-crimson-soft); color:var(--wg-crimson);">${ic('palette', 22)}</span>
                        <div style="flex:1; min-width:0;">
                            <div style="font-size:15px; font-weight:800;">ألوان تصدير نماذج التسعير</div>
                            <div style="font-size:12px; color:var(--wg-text-secondary);">تخصيص A / B / C / D والافتراضي</div>
                        </div>
                        ${ic('chevronLeft', 18, 'var(--wg-text-secondary)')}
                    </button>

                    <button type="button" class="wg-hub-row" onclick="wgViews.pushSettingsSection('ACCOUNT');">
                        <span class="wg-hub-icon" style="background:var(--wg-surface-variant); color:var(--wg-text-primary);">${ic('shield', 22)}</span>
                        <div style="flex:1; min-width:0;">
                            <div style="font-size:15px; font-weight:800;">الحساب</div>
                            <div class="wg-ltr-block truncate" style="font-size:12px; color:var(--wg-text-secondary);">${esc(email)}</div>
                        </div>
                        ${ic('chevronLeft', 18, 'var(--wg-text-secondary)')}
                    </button>
                </div>`;
        }

        if (sec === 'COSTING_PROFILES') {
            return `
                <div class="fade-in" style="display:flex; flex-direction:column; gap:12px;">
                    ${renderTopHeader('ملفات التكلفة والإنتاج', { showBack: true, onBack: 'wgViews.goBackSettings();' })}

                    <!-- Active Fabric Summary Card -->
                    <div class="wg-card-compact clickable" onclick="wgViews.pushSettingsSection('FABRIC_PROFILES');">
                        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                            <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                                <span style="color:var(--wg-crimson); display:flex;">${ic('layers', 20)}</span>
                                <h3 style="font-size:15px; font-weight:800; margin:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(fabric.name)}</h3>
                            </div>
                            <span class="wg-badge wg-badge-success">نشط</span>
                        </div>
                        <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:8px;">
                            ${renderProfileTimelineBadge(fabric, 'fabric')}
                            <span class="wg-badge wg-badge-neutral">صباغة: ${fmt().formatNumber2(fabric.dyeingCostPerKg)}</span>
                        </div>
                        <div style="margin-top:8px; font-size:12px; font-weight:700; color:var(--wg-crimson);">إدارة قائمة مصانع القماش ←</div>
                    </div>

                    <!-- Active Sewing Summary Card -->
                    <div class="wg-card-compact clickable" onclick="wgViews.pushSettingsSection('SEWING_PROFILES');">
                        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                            <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                                <span style="color:var(--wg-amber); display:flex;">${ic('scissors', 20)}</span>
                                <h3 style="font-size:15px; font-weight:800; margin:0;">${esc(sewing.name)}</h3>
                            </div>
                            <span class="wg-badge wg-badge-success">نشط</span>
                        </div>
                        <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:8px;">
                            ${renderProfileTimelineBadge(sewing, 'sewing')}
                            <span class="wg-badge wg-badge-neutral">خياطة: ${fmt().formatNumber2(sewing.sewingCostPerKg)}</span>
                        </div>
                        <div style="margin-top:8px; font-size:12px; font-weight:700; color:var(--wg-crimson);">إدارة قائمة ملفات الخياطة ←</div>
                    </div>
                </div>`;
        }

        if (sec === 'FABRIC_PROFILES' || sec === 'SEWING_PROFILES') {
            const kind = sec === 'FABRIC_PROFILES' ? 'fabric' : 'sewing';
            const list = kind === 'fabric' ? (fabList.length ? fabList : [fabric]) : (sewList.length ? sewList : [sewing]);
            const activeId = kind === 'fabric' ? fabric.__backendId : sewing.__backendId;
            return `
                <div class="fade-in" style="display:flex; flex-direction:column; gap:10px;">
                    ${renderTopHeader(kind === 'fabric' ? 'ملفات مصانع القماش' : 'ملفات الخياطة والتشطيب', {
                        showBack: true, onBack: 'wgViews.goBackSettings();',
                        rightExtra: `<button type="button" class="wg-btn wg-btn-primary wg-btn-sm" onclick="wgViews.openProfileWizard('${kind}', 'profile', null, null);">${ic('plus', 15)} جديد</button>`
                    })}

                    ${list.map(p => {
                        const isActive = p.__backendId === activeId;
                        const pid = esc(p.__backendId);
                        return `
                            <div class="wg-card-compact clickable" style="border-color:${isActive ? 'var(--wg-success-border)' : 'var(--wg-outline)'};" onclick="wgViews.activateProfile('${kind}', '${pid}');">
                                <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px;">
                                    <div style="min-width:0; flex:1;">
                                        <div style="display:flex; align-items:center; gap:8px;">
                                            <span style="font-size:15px; font-weight:800;">${esc(p.name)}</span>
                                            ${isActive ? '<span class="wg-badge wg-badge-success">نشط</span>' : ''}
                                        </div>
                                        <div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:6px;">
                                            ${renderProfileTimelineBadge(p, kind)}
                                        </div>
                                    </div>
                                    ${renderOverflowMenu(`pf-${pid}`, [
                                        { label: 'النقاط الزمنية', icon: 'history', action: `wgViews.openProfileTimeline('${kind}', '${pid}');` },
                                        { label: 'تعديل آخر نقطة', icon: 'edit', action: `wgViews.openProfileWizard('${kind}', 'profile', '${pid}', null);` },
                                        { label: 'حذف الملف', icon: 'trash', cls: 'danger', action: `wgViews.deleteProfile('${kind}', '${pid}');` }
                                    ])}
                                </div>
                            </div>`;
                    }).join('')}
                </div>`;
        }

        if (sec === 'TIMELINE') {
            const kind = wgUi.timelineKind;
            const list = kind === 'fabric' ? (fabList.length ? fabList : [fabric]) : (sewList.length ? sewList : [sewing]);
            const profile = list.find(p => p.__backendId === wgUi.timelineProfileId) || (kind === 'fabric' ? fabric : sewing);
            const items = E().ProfileTimelineResolver.getDisplayedTimelinePoints(profile, kind, wgUi.timelineSort);

            return `
                <div class="fade-in" style="display:flex; flex-direction:column; gap:12px;">
                    ${renderTopHeader(`النقاط الزمنية: ${profile.name}`, {
                        showBack: true, onBack: 'wgViews.goBackSettings();',
                        rightExtra: `<button type="button" class="wg-btn wg-btn-primary wg-btn-sm" onclick="wgViews.openProfileWizard('${kind}', 'point', '${esc(profile.__backendId)}', null);">${ic('plus', 15)} نقطة</button>`
                    })}

                    <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
                        <span style="font-size:13px; font-weight:700; color:var(--wg-text-secondary);">${fmt().pointsCount(items.length)}</span>
                        <button type="button" class="wg-chip" onclick="wgUi.timelineSort = (wgUi.timelineSort === 'DESC' ? 'ASC' : 'DESC'); render();">
                            <span style="color:var(--wg-crimson);">${wgUi.timelineSort === 'DESC' ? '↓' : '↑'}</span>
                            <span>${wgUi.timelineSort === 'DESC' ? 'الأحدث أولاً' : 'الأقدم أولاً'}</span>
                        </button>
                    </div>

                    <div style="display:flex; flex-direction:column;">
                        ${items.map((item, idx) => {
                            const pt = item.point;
                            const isTop = idx === 0;
                            const isBottom = idx === items.length - 1;
                            const summary = kind === 'fabric'
                                ? (pt.rawInputMode === 'direct_egp' ? `خام مباشر: ${fmt().formatNumber2(pt.directRawPriceEgp)} • صباغة: ${fmt().formatNumber2(pt.dyeingCostPerKg)}` : `غزل: ${pt.yarnPriceUsd} دولار • صباغة: ${fmt().formatNumber2(pt.dyeingCostPerKg)}`)
                                : `قص: ${pt.cuttingLossPercent}% • خياطة: ${fmt().formatNumber2(pt.sewingCostPerKg)} • هامش: ${pt.traderMarginValue}`;
                            return `
                                <div class="wg-timeline-item">
                                    <div class="wg-timeline-rail">
                                        <div class="wg-timeline-line ${isTop ? 'hidden-seg' : ''}"></div>
                                        <div class="wg-timeline-dot ${item.isLatestActive ? 'active' : ''}"></div>
                                        <div class="wg-timeline-line ${isBottom ? 'hidden-seg' : ''}"></div>
                                    </div>
                                    <div class="wg-card-compact clickable" style="flex:1; margin-bottom:10px; border-color:${item.isLatestActive ? 'var(--wg-crimson-border)' : 'var(--wg-outline)'};"
                                        onclick="wgViews.openProfileWizard('${kind}', 'point', '${esc(profile.__backendId)}', '${esc(pt.id)}');">
                                        <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:8px;">
                                            <div style="min-width:0; flex:1;">
                                                ${item.isLatestActive ? `<span class="wg-badge wg-badge-crimson" style="margin-bottom:4px;">الأحدث • نشط</span>` : ''}
                                                <div class="wg-tabular" style="font-size:13px; font-weight:800;">
                                                    <span class="wg-ltr">${esc(pt.effectiveDate)}</span>
                                                    <span style="margin:0 4px;">←</span>
                                                    <span>${esc(item.endDateText)}</span>
                                                </div>
                                                <div style="font-size:12px; color:var(--wg-text-secondary); margin-top:4px;">${esc(summary)}</div>
                                                ${pt.note ? `<div style="font-size:11px; color:var(--wg-gold-text); margin-top:2px;">${esc(pt.note)}</div>` : ''}
                                            </div>
                                            ${renderOverflowMenu(`pt-${esc(pt.id)}`, [
                                                { label: 'تعديل النقطة', icon: 'edit', action: `wgViews.openProfileWizard('${kind}', 'point', '${esc(profile.__backendId)}', '${esc(pt.id)}');` },
                                                { label: 'حذف النقطة', icon: 'trash', cls: 'danger', action: `wgViews.deleteTimelinePoint('${kind}', '${esc(profile.__backendId)}', '${esc(pt.id)}');` }
                                            ])}
                                        </div>
                                    </div>
                                </div>`;
                        }).join('')}
                    </div>
                </div>`;
        }

        if (sec === 'WIZARD' && wgUi.wizard) {
            return renderProfileWizard();
        }

        if (sec === 'APPEARANCE') {
            const cur = E().ThemeManager.getMode();
            const opts = [
                { k: 'system', l: 'تلقائي (حسب النظام)', icon: 'monitor' },
                { k: 'light', l: 'فاتح (Light)', icon: 'sun' },
                { k: 'dark', l: 'داكن (Dark)', icon: 'moon' }
            ];
            return `
                <div class="fade-in" style="display:flex; flex-direction:column; gap:12px;">
                    ${renderTopHeader('مظهر التطبيق', { showBack: true, onBack: 'wgViews.goBackSettings();' })}
                    <div class="wg-card" style="padding:16px; display:flex; flex-direction:column; gap:10px;">
                        <p style="font-size:12px; color:var(--wg-text-secondary); margin:0;">يؤثر المظهر على شاشات التطبيق فقط — تبقى الفواتير وجداول التسعير المُصدَّرة (PNG / PDF / الطباعة) بالخلفية البيضاء القياسية دائماً.</p>
                        ${opts.map(o => `
                            <button type="button" class="wg-card-compact clickable" style="display:flex; align-items:center; justify-content:space-between; border-color:${cur === o.k ? 'var(--wg-crimson)' : 'var(--wg-outline)'}; background:${cur === o.k ? 'var(--wg-crimson-soft)' : 'var(--wg-surface)'};"
                                onclick="WGEngine.ThemeManager.setMode('${o.k}');">
                                <span style="display:flex; align-items:center; gap:10px; font-weight:800;">${ic(o.icon, 20)}<span>${o.l}</span></span>
                                ${cur === o.k ? `<span class="wg-badge wg-badge-crimson">مُفعّل</span>` : ''}
                            </button>`).join('')}
                    </div>
                </div>`;
        }

        if (sec === 'COMPANY') {
            return `
                <div class="fade-in" style="display:flex; flex-direction:column; gap:12px;">
                    ${renderTopHeader('بيانات الشركة والشعار', { showBack: true, onBack: 'wgViews.goBackSettings();' })}
                    <form onsubmit="saveSettings(event);" class="wg-card" style="padding:16px; display:flex; flex-direction:column; gap:12px;">
                        <div><label class="wg-label">اسم الشركة</label><input type="text" id="settingsName" value="${esc(appState.companySettings.name)}" required class="wg-input"></div>
                        <div><label class="wg-label">رقم الهاتف</label><input type="text" id="settingsPhone" value="${esc(appState.companySettings.phone)}" required class="wg-input wg-ltr"></div>
                        <div><label class="wg-label">العنوان</label><input type="text" id="settingsAddress" value="${esc(appState.companySettings.address)}" required class="wg-input"></div>
                        <div><label class="wg-label">نص التذييل</label><input type="text" id="settingsFooter" value="${esc(appState.companySettings.footer)}" required class="wg-input"></div>
                        <div>
                            <label class="wg-label">شعار الشركة</label>
                            <div style="display:flex; align-items:center; gap:12px;">
                                <div style="width:72px; height:72px; border-radius:14px; background:#FFFFFF; border:1.5px solid var(--wg-gold-border); padding:4px; display:flex; align-items:center; justify-content:center;">
                                    <img id="settingsLogoPreview" src="${getLogoSource()}" alt="Logo" style="width:100%; height:100%; object-fit:contain;" />
                                </div>
                                <div style="display:flex; flex-direction:column; gap:6px;">
                                    <input type="file" id="settingsLogo" accept="image/svg+xml,image/png,image/jpeg,image/jpg" onchange="handleLogoUpload(event)" class="hidden">
                                    <button type="button" onclick="document.getElementById('settingsLogo').click();" class="wg-btn wg-btn-primary wg-btn-sm">تغيير الشعار</button>
                                    ${appState.companySettings.logo ? `<button type="button" onclick="removeLogo();" class="wg-btn wg-btn-danger wg-btn-sm">إزالة الشعار</button>` : ''}
                                </div>
                            </div>
                        </div>
                        <button type="submit" class="wg-btn wg-btn-emerald">${ic('save', 18)} حفظ بيانات الشركة</button>
                    </form>
                </div>`;
        }

        if (sec === 'PNG_QUALITY') {
            const cur = getPngExportQuality();
            return `
                <div class="fade-in" style="display:flex; flex-direction:column; gap:12px;">
                    ${renderTopHeader('جودة تصدير PNG', { showBack: true, onBack: 'wgViews.goBackSettings();' })}
                    <div class="wg-card" style="padding:16px; display:flex; flex-direction:column; gap:10px;">
                        ${Object.entries(PNG_EXPORT_QUALITIES).map(([k, info]) => `
                            <button type="button" class="wg-card-compact clickable" style="display:flex; align-items:center; justify-content:space-between; border-color:${cur === k ? 'var(--wg-crimson)' : 'var(--wg-outline)'}; background:${cur === k ? 'var(--wg-crimson-soft)' : 'var(--wg-surface)'};"
                                onclick="setPngExportQuality('${k}'); render();">
                                <span style="font-weight:800;">${esc(info.label)}</span>
                                ${cur === k ? '<span class="wg-badge wg-badge-crimson">نشط</span>' : ''}
                            </button>`).join('')}
                    </div>
                </div>`;
        }

        if (sec === 'MODEL_COLORS') {
            return `
                <div class="fade-in" style="display:flex; flex-direction:column; gap:12px;">
                    ${renderTopHeader('ألوان تصدير نماذج التسعير', { showBack: true, onBack: 'wgViews.goBackSettings();' })}
                    ${renderModelThemeSettings()}
                </div>`;
        }

        if (sec === 'ACCOUNT') {
            const acct = resolveAccountDisplay();
            const sess = E().SessionManager.get();
            const remDays = E().SessionManager.remainingDays();
            const remPct = Math.round(E().SessionManager.remainingFraction() * 100);
            const emailHtml = acct.email
                ? `<div class="wg-ltr-block wg-account-email truncate">${esc(acct.email)}</div>`
                : `<div class="wg-account-email">${acct.isDrive ? 'لم يتم جلب البريد الإلكتروني بعد' : 'غير متصل بحساب Google'}</div>`;
            const avatarHtml = acct.photoUrl
                ? `<img src="${esc(acct.photoUrl)}" alt="${esc(acct.name)}" referrerpolicy="no-referrer" onerror="this.style.display='none'; if(this.nextElementSibling) this.nextElementSibling.style.display='flex';" /><span class="wg-account-avatar-initials" style="display:none;">${esc(acct.initials)}</span>`
                : `<span class="wg-account-avatar-initials">${esc(acct.initials)}</span>`;
            const secondaryActionHtml = acct.isFirestore
                ? `<button type="button" class="wg-btn wg-btn-outlined wg-btn-sm" onclick="window.fetchGoogleDriveProfile && window.fetchGoogleDriveProfile({ showFeedback: true });">${ic('refresh', 16)}<span>تحديث بيانات الحساب</span></button>`
                : (!acct.isPreview
                    ? `<button type="button" class="wg-btn wg-btn-emerald wg-btn-sm" onclick="signInWithGoogle();">${ic('cloud', 16)}<span>تسجيل الدخول بـ Google</span></button>`
                    : '');
            return `
                <div class="fade-in" style="display:flex; flex-direction:column; gap:12px;">
                    ${renderTopHeader('الحساب والجلسة', { showBack: true, onBack: 'wgViews.goBackSettings();' })}
                    <div class="wg-card" style="padding:16px; display:flex; flex-direction:column; gap:14px;">
                        <div class="wg-account-header">
                            <div class="wg-account-avatar">${avatarHtml}</div>
                            <div class="wg-account-meta">
                                <div class="wg-account-name truncate">${esc(acct.name)}</div>
                                ${emailHtml}
                                <div style="margin-top:4px; display:flex; flex-wrap:wrap; align-items:center; gap:8px;">
                                    <span class="wg-badge ${acct.statusBadgeClass}" style="gap:5px;">
                                        ${ic(acct.statusIcon, 14)}
                                        <span>${esc(acct.statusLabel)}</span>
                                    </span>
                                </div>
                            </div>
                        </div>

                        ${secondaryActionHtml ? `<div style="display:flex; flex-wrap:wrap; gap:8px;">${secondaryActionHtml}</div>` : ''}

                        <div class="wg-card-nested" style="padding:12px;">
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                                <span style="font-size:13px; font-weight:800;">جلسة الـ 90 يوماً</span>
                                <span class="wg-badge wg-badge-gold wg-tabular">${fmt().daysCount(remDays)} متبقية</span>
                            </div>
                            <div style="height:8px; border-radius:99px; background:var(--wg-surface); border:1px solid var(--wg-outline); overflow:hidden;">
                                <div style="width:${remPct}%; height:100%; background:var(--wg-btn-primary-bg);"></div>
                            </div>
                            <div style="display:flex; flex-wrap:wrap; gap:8px; margin-top:10px;">
                                <button type="button" class="wg-btn wg-btn-emerald wg-btn-sm" onclick="WGEngine.SessionManager.startOrRenew(); showToast('تم تجديد الجلسة لمدة 90 يوماً','success'); render();">تجديد الجلسة (90 يوماً)</button>
                            </div>
                        </div>

                        <div style="display:flex; align-items:center; justify-content:space-between;">
                            <span style="font-size:13px; font-weight:700;">حفظ الجلسة لمدة 90 يوماً</span>
                            <input type="checkbox" ${sess.keepSignedIn90d ? 'checked' : ''} onchange="WGEngine.SessionManager.setKeepSignedIn(this.checked); render();" style="width:20px; height:20px; accent-color:var(--wg-btn-primary-bg);" />
                        </div>

                        <button type="button" class="wg-btn wg-btn-danger" onclick="${acct.isPreview ? 'wgViews.exitPreviewMode();' : 'logout();'}">
                            ${ic('logout', 18)}
                            <span>${acct.isPreview ? 'الخروج من وضع المعاينة' : 'تسجيل الخروج'}</span>
                        </button>
                    </div>
                </div>`;
        }

        return '';
    };

    /* ── 3-Step Costing Profile / Point Wizard ── */
    function openProfileWizard(kind, mode, profileId, pointId) {
        const { fabric, sewing, fabList, sewList } = getActiveProfiles();
        const list = kind === 'fabric' ? fabList : sewList;
        const prof = profileId ? list.find(p => p.__backendId === profileId) : null;
        let data;
        if (pointId && prof) {
            const pts = E().ProfileTimelineResolver.getSortedPoints(prof, kind);
            const pt = pts.find(x => x.id === pointId) || pts[pts.length - 1];
            data = { name: prof.name, ...pt };
        } else if (prof) {
            const pts = E().ProfileTimelineResolver.getSortedPoints(prof, kind);
            const latest = pts[pts.length - 1] || prof;
            data = {
                name: prof.name,
                effectiveDate: mode === 'point' ? E().toDayKey(new Date()) : (latest.effectiveDate || E().toDayKey(new Date())),
                note: mode === 'point' ? '' : (latest.note || ''),
                ...latest
            };
        } else if (kind === 'fabric') {
            data = {
                name: '', effectiveDate: E().toDayKey(new Date()), note: '',
                rawInputMode: 'usd_formula', yarnPriceUsd: 3.85, weavingCostEgp: 40, directRawPriceEgp: 0,
                weightLossPercent: 6, lossCalcMode: 'yield_loss', dyeingCostPerKg: 35,
                stageTwoPercent: 4, stageTwoFixedEgp: 8, stageTwoCalcMode: 'yield_loss'
            };
        } else {
            data = {
                name: '', effectiveDate: E().toDayKey(new Date()), note: '',
                cuttingLossPercent: 7, cuttingCalcMode: 'yield_loss', sewingCostPerKg: 95,
                traderMarginMode: 'fixed', traderMarginValue: 18
            };
        }
        wgUi.wizard = { kind, mode, step: 1, profileId: profileId || null, pointId: pointId || null, data };
        pushSettingsSection('WIZARD');
    }

    function renderProfileWizard() {
        const w = wgUi.wizard;
        const d = w.data;
        const isFab = w.kind === 'fabric';
        const title = w.mode === 'point' ? (w.pointId ? 'تعديل نقطة زمنية' : 'إضافة نقطة زمنية') : (w.profileId ? 'تعديل الملف' : (isFab ? 'مصنع قماش جديد' : 'ملف خياطة جديد'));
        return `
            <div class="fade-in" style="display:flex; flex-direction:column; gap:12px;">
                ${renderTopHeader(title, { showBack: true, onBack: 'wgViews.goBackSettings();' })}
                <div class="wg-segmented">
                    <button type="button" class="wg-seg-btn ${w.step === 1 ? 'active' : ''}" onclick="wgUi.wizard.step=1; render();">${isFab ? '1. الخام' : '1. القص'}</button>
                    <button type="button" class="wg-seg-btn ${w.step === 2 ? 'active' : ''}" onclick="wgUi.wizard.step=2; render();">${isFab ? '2. الصباغة' : '2. الخياطة'}</button>
                    <button type="button" class="wg-seg-btn ${w.step === 3 ? 'active' : ''}" onclick="wgUi.wizard.step=3; render();">${isFab ? '3. الإنهاء' : '3. التاجر'}</button>
                </div>
                <form onsubmit="wgViews.saveProfileWizard(event);" class="wg-card" style="padding:16px; display:flex; flex-direction:column; gap:12px;">
                    ${w.step === 1 ? `
                        ${w.mode === 'profile' ? `<div><label class="wg-label">اسم الملف</label><input type="text" class="wg-input" required value="${esc(d.name)}" oninput="wgUi.wizard.data.name=this.value;" /></div>` : ''}
                        <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                            <div><label class="wg-label">تاريخ السريان</label><input type="date" class="wg-input wg-ltr" required value="${esc(d.effectiveDate)}" onchange="wgUi.wizard.data.effectiveDate=this.value;" /></div>
                            <div><label class="wg-label">ملاحظة</label><input type="text" class="wg-input" value="${esc(d.note || '')}" oninput="wgUi.wizard.data.note=this.value;" placeholder="اختياري" /></div>
                        </div>
                        ${isFab ? `
                            <div><label class="wg-label">طريقة حساب الخام</label>
                                <select class="wg-select" onchange="wgUi.wizard.data.rawInputMode=this.value; render();">
                                    <option value="usd_formula" ${d.rawInputMode !== 'direct_egp' ? 'selected' : ''}>معادلة الدولار (غزل × دولار + نسيج)</option>
                                    <option value="direct_egp" ${d.rawInputMode === 'direct_egp' ? 'selected' : ''}>سعر خام مباشر بالجنيه</option>
                                </select>
                            </div>
                            ${d.rawInputMode === 'direct_egp' ? `
                                <div><label class="wg-label">سعر الخام المباشر (ج.م)</label><input type="number" step="0.01" class="wg-input wg-tabular" value="${d.directRawPriceEgp}" oninput="wgUi.wizard.data.directRawPriceEgp=parseFloat(this.value)||0;" /></div>
                            ` : `
                                <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                                    <div><label class="wg-label">سعر الغزل (دولار)</label><input type="number" step="0.01" class="wg-input wg-tabular" value="${d.yarnPriceUsd}" oninput="wgUi.wizard.data.yarnPriceUsd=parseFloat(this.value)||0;" /></div>
                                    <div><label class="wg-label">تكلفة النسيج (ج.م)</label><input type="number" step="0.01" class="wg-input wg-tabular" value="${d.weavingCostEgp}" oninput="wgUi.wizard.data.weavingCostEgp=parseFloat(this.value)||0;" /></div>
                                </div>`}
                        ` : `
                            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                                <div><label class="wg-label">نسبة هالك القص (%)</label><input type="number" step="0.1" class="wg-input wg-tabular" value="${d.cuttingLossPercent}" oninput="wgUi.wizard.data.cuttingLossPercent=parseFloat(this.value)||0;" /></div>
                                <div><label class="wg-label">طريقة الهالك</label>
                                    <select class="wg-select" onchange="wgUi.wizard.data.cuttingCalcMode=this.value;">
                                        <option value="yield_loss" ${d.cuttingCalcMode !== 'markup' ? 'selected' : ''}>فاقد صافي (yield_loss)</option>
                                        <option value="markup" ${d.cuttingCalcMode === 'markup' ? 'selected' : ''}>إضافة مباشرة (markup)</option>
                                    </select>
                                </div>
                            </div>`}
                        <button type="button" class="wg-btn wg-btn-primary" onclick="wgUi.wizard.step=2; render();">التالي</button>
                    ` : w.step === 2 ? `
                        ${isFab ? `
                            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                                <div><label class="wg-label">نسبة الهالك (%)</label><input type="number" step="0.1" class="wg-input wg-tabular" value="${d.weightLossPercent}" oninput="wgUi.wizard.data.weightLossPercent=parseFloat(this.value)||0;" /></div>
                                <div><label class="wg-label">تكلفة الصباغة/كجم</label><input type="number" step="0.01" class="wg-input wg-tabular" value="${d.dyeingCostPerKg}" oninput="wgUi.wizard.data.dyeingCostPerKg=parseFloat(this.value)||0;" /></div>
                            </div>
                        ` : `
                            <div><label class="wg-label">تكلفة الخياطة والتشطيب/كجم (ج.م)</label><input type="number" step="0.01" class="wg-input wg-tabular" value="${d.sewingCostPerKg}" oninput="wgUi.wizard.data.sewingCostPerKg=parseFloat(this.value)||0;" /></div>
                        `}
                        <div style="display:flex; gap:10px;">
                            <button type="button" class="wg-btn wg-btn-outlined" style="flex:1;" onclick="wgUi.wizard.step=1; render();">السابق</button>
                            <button type="button" class="wg-btn wg-btn-primary" style="flex:1;" onclick="wgUi.wizard.step=3; render();">التالي</button>
                        </div>
                    ` : `
                        ${isFab ? `
                            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                                <div><label class="wg-label">نسبة الإنهاء (%)</label><input type="number" step="0.1" class="wg-input wg-tabular" value="${d.stageTwoPercent}" oninput="wgUi.wizard.data.stageTwoPercent=parseFloat(this.value)||0;" /></div>
                                <div><label class="wg-label">إضافة ثابتة (ج.م)</label><input type="number" step="0.01" class="wg-input wg-tabular" value="${d.stageTwoFixedEgp}" oninput="wgUi.wizard.data.stageTwoFixedEgp=parseFloat(this.value)||0;" /></div>
                            </div>
                        ` : `
                            <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                                <div><label class="wg-label">نوع هامش التاجر</label>
                                    <select class="wg-select" onchange="wgUi.wizard.data.traderMarginMode=this.value;">
                                        <option value="fixed" ${d.traderMarginMode !== 'percent' ? 'selected' : ''}>مبلغ ثابت (ج.م)</option>
                                        <option value="percent" ${d.traderMarginMode === 'percent' ? 'selected' : ''}>نسبة مئوية (%)</option>
                                    </select>
                                </div>
                                <div><label class="wg-label">قيمة الهامش</label><input type="number" step="0.01" class="wg-input wg-tabular" value="${d.traderMarginValue}" oninput="wgUi.wizard.data.traderMarginValue=parseFloat(this.value)||0;" /></div>
                            </div>`}
                        <div style="display:flex; gap:10px;">
                            <button type="button" class="wg-btn wg-btn-outlined" style="flex:1;" onclick="wgUi.wizard.step=2; render();">السابق</button>
                            <button type="submit" class="wg-btn wg-btn-emerald" style="flex:1;">${ic('save', 18)} حفظ</button>
                        </div>
                    `}
                </form>
            </div>`;
    }

    async function saveProfileWizard(e) {
        e.preventDefault();
        const w = wgUi.wizard;
        if (!w) return;
        const typeKey = w.kind === 'fabric' ? 'fabricProfile' : 'sewingProfile';
        const nowIso = new Date().toISOString();
        const point = { ...w.data, id: w.pointId || `pt-${Date.now()}` };
        delete point.name;

        await persistRawPatch(list => {
            const idx = w.profileId ? list.findIndex(x => x.type === typeKey && x.__backendId === w.profileId) : -1;
            if (idx >= 0) {
                const orig = { ...list[idx] };
                const pts = E().ProfileTimelineResolver.getSortedPoints(orig, w.kind);
                const pIdx = w.pointId ? pts.findIndex(x => x.id === w.pointId) : (w.mode === 'profile' ? pts.length - 1 : -1);
                if (pIdx >= 0) pts[pIdx] = point;
                else pts.push(point);
                if (w.mode === 'profile' && w.data.name) orig.name = w.data.name;
                orig.effectivePoints = pts;
                orig.updatedAt = nowIso;
                list[idx] = E().ProfileTimelineResolver.syncTopLevelFromLatest(orig, w.kind);
            } else {
                const hasAny = list.some(x => x.type === typeKey);
                const created = {
                    __backendId: `${w.kind}-${Date.now()}`,
                    type: typeKey,
                    name: w.data.name || (w.kind === 'fabric' ? 'مصنع قماش جديد' : 'ملف خياطة جديد'),
                    defaultProfile: !hasAny,
                    effectivePoints: [point],
                    createdAt: nowIso,
                    updatedAt: nowIso
                };
                list.push(E().ProfileTimelineResolver.syncTopLevelFromLatest(created, w.kind));
            }
            return list;
        });
        showToast('تم الحفظ بنجاح', 'success');
        goBackSettings();
    }

    async function activateProfile(kind, pid) {
        const typeKey = kind === 'fabric' ? 'fabricProfile' : 'sewingProfile';
        await persistRawPatch(list => list.map(x => x.type === typeKey ? { ...x, defaultProfile: x.__backendId === pid } : x));
        showToast('تم تفعيل الملف', 'success');
        render();
    }

    async function deleteProfile(kind, pid) {
        const typeKey = kind === 'fabric' ? 'fabricProfile' : 'sewingProfile';
        await persistRawPatch(list => list.filter(x => !(x.type === typeKey && x.__backendId === pid)));
        showToast('تم حذف الملف', 'info');
        render();
    }

    function openProfileTimeline(kind, pid) {
        wgUi.timelineKind = kind;
        wgUi.timelineProfileId = pid;
        pushSettingsSection('TIMELINE');
    }

    async function deleteTimelinePoint(kind, pid, pointId) {
        const typeKey = kind === 'fabric' ? 'fabricProfile' : 'sewingProfile';
        await persistRawPatch(list => {
            const idx = list.findIndex(x => x.type === typeKey && x.__backendId === pid);
            if (idx < 0) return list;
            const orig = { ...list[idx] };
            const pts = E().ProfileTimelineResolver.getSortedPoints(orig, kind).filter(p => p.id !== pointId);
            if (pts.length === 0) {
                showToast('يجب الإبقاء على نقطة واحدة على الأقل', 'error');
                return list;
            }
            orig.effectivePoints = pts;
            list[idx] = E().ProfileTimelineResolver.syncTopLevelFromLatest(orig, kind);
            return list;
        });
        render();
    }

    /* ── Global Modals (Costing Detail/Override, Period Breakdown, Reprice, Customer) ── */
    function renderGlobalModals() {
        let html = '';

        // 1. Daily Costing Detail / Override Modal
        if (wgUi.costingDetailModal) {
            const m = wgUi.costingDetailModal;
            const ent = m.resolved?.entry;
            const hasManual = !!m.resolved?.isManual;
            html += `
                <div class="wg-modal-backdrop" onclick="wgUi.costingDetailModal=null; render();">
                    <div class="wg-modal-card" onclick="event.stopPropagation();">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                            <h3 style="font-size:17px; font-weight:800; margin:0;">تفاصيل تكلفة الإنتاج</h3>
                            <span class="wg-badge wg-badge-gold wg-ltr wg-tabular">${esc(m.dayKey)}</span>
                        </div>
                        ${m.editing ? `
                            <form onsubmit="wgViews.saveDailyCostOverride(event);" style="display:flex; flex-direction:column; gap:10px;">
                                <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                                    <div><label class="wg-label">سعر الدولار (4 أرقام)</label><input id="ov-usd" type="number" step="0.0001" class="wg-input wg-tabular wg-ltr" value="${m.usdRate}" /></div>
                                    <div><label class="wg-label">سعر الخام</label><input id="ov-raw" type="number" step="0.01" class="wg-input wg-tabular" value="${ent?.rawFabricPrice || 0}" /></div>
                                    <div><label class="wg-label">صباغة مرحلة 1</label><input id="ov-st1" type="number" step="0.01" class="wg-input wg-tabular" value="${ent?.afterDyeingStage1Price || 0}" /></div>
                                    <div><label class="wg-label">بعد الصباغة والإنهاء</label><input id="ov-dye" type="number" step="0.01" class="wg-input wg-tabular" value="${ent?.afterDyeingPrice || 0}" /></div>
                                    <div><label class="wg-label">بعد القص</label><input id="ov-cut" type="number" step="0.01" class="wg-input wg-tabular" value="${ent?.afterCuttingPrice || 0}" /></div>
                                    <div><label class="wg-label">الجاهز / الخياطة</label><input id="ov-fin" type="number" step="0.01" class="wg-input wg-tabular" value="${ent?.finishedGarmentPrice || 0}" /></div>
                                </div>
                                <div><label class="wg-label">السعر النهائي للتاجر</label><input id="ov-trd" type="number" step="0.01" class="wg-input wg-tabular" value="${ent?.traderSellingPrice || 0}" /></div>
                                <div><label class="wg-label">ملاحظة</label><input id="ov-notes" type="text" class="wg-input" value="${esc(ent?.notes || '')}" /></div>
                                <div style="display:flex; gap:8px; margin-top:4px;">
                                    <button type="button" class="wg-btn wg-btn-outlined" style="flex:1;" onclick="wgUi.costingDetailModal.editing=false; render();">إلغاء</button>
                                    <button type="submit" class="wg-btn wg-btn-emerald" style="flex:1;">حفظ التخصيص</button>
                                </div>
                            </form>
                        ` : `
                            <div class="wg-card-nested" style="padding:12px; margin-bottom:10px; display:flex; justify-content:space-between; align-items:center;">
                                <span style="font-size:13px; font-weight:700;">سعر الدولار</span>
                                <span class="wg-tabular wg-ltr font-extrabold" style="color:var(--wg-crimson);">${fmt().formatRate4(m.usdRate)}</span>
                            </div>
                            ${!ent ? `
                                <div style="padding:10px 12px; border-radius:12px; background:var(--wg-gold-soft); border:1px solid var(--wg-gold-border); color:var(--wg-gold-text); font-size:12px; font-weight:700; margin-bottom:12px;">
                                    هذا اليوم يسبق تاريخ أول نقطة فعّالة في أحد الملفات المطبّقة. يمكنك تخصيص اليوم يدوياً أو تعديل تاريخ النقطة الأولى.
                                </div>
                            ` : `
                                <div style="display:flex; flex-direction:column; gap:6px; margin-bottom:12px;">
                                    ${[
                                        ['سعر القماش الخام', ent.rawFabricPrice],
                                        ['بعد الهالك والصباغة (1)', ent.afterDyeingStage1Price],
                                        ['بعد الصباغة والإنهاء', ent.afterDyeingPrice],
                                        ['بعد القص', ent.afterCuttingPrice],
                                        ['الجاهز / الخياطة', ent.finishedGarmentPrice],
                                        ['السعر النهائي للتاجر', ent.traderSellingPrice]
                                    ].map(([lbl, val], i) => `
                                        <div style="display:flex; justify-content:space-between; padding:8px 10px; border-radius:10px; background:${i === 5 ? 'var(--wg-crimson-soft)' : 'var(--wg-surface-variant)'};">
                                            <span style="font-size:13px; font-weight:${i === 5 ? '800' : '600'};">${lbl}</span>
                                            <span class="wg-tabular font-extrabold" style="color:${i === 5 ? 'var(--wg-crimson)' : 'var(--wg-text-primary)'};">${fmt().formatCurrency(val)}</span>
                                        </div>`).join('')}
                                </div>
                            `}
                            <div style="display:flex; flex-wrap:wrap; gap:8px;">
                                <button type="button" class="wg-btn wg-btn-amber" style="flex:1;" onclick="wgUi.costingDetailModal.editing=true; render();">تخصيص اليوم</button>
                                ${hasManual ? `<button type="button" class="wg-btn wg-btn-danger" style="flex:1;" onclick="wgViews.deleteDailyCostOverride('${esc(m.dayKey)}');">حذف التعديل</button>` : ''}
                                <button type="button" class="wg-btn wg-btn-outlined" style="flex:1;" onclick="wgUi.costingDetailModal=null; render();">إغلاق</button>
                            </div>
                        `}
                    </div>
                </div>`;
        }

        // 2. Period Breakdown Modal
        if (wgUi.periodDetailModal) {
            const { row, granularity } = wgUi.periodDetailModal;
            const title = granularity === 'YEARLY' ? 'ملخص متوسط السنة' : granularity === 'MONTHLY' ? 'ملخص متوسط الشهر' : 'ملخص متوسط الأسبوع';
            html += `
                <div class="wg-modal-backdrop" onclick="wgUi.periodDetailModal=null; render();">
                    <div class="wg-modal-card" onclick="event.stopPropagation();">
                        <h3 style="font-size:17px; font-weight:800; margin:0 0 6px;">${title}</h3>
                        <div style="font-size:13px; color:var(--wg-text-secondary); margin-bottom:12px;">${esc(row.title)} • ${row.activeDays}/${row.totalDays} يوم محسوب</div>
                        <div class="wg-card-nested" style="padding:10px 12px; margin-bottom:10px; font-size:12px; display:flex; justify-content:space-between;">
                            <span>نطاق الدولار:</span>
                            <span class="wg-ltr wg-tabular font-bold">${fmt().formatRate4(row.minUsd)} — ${fmt().formatRate4(row.maxUsd)}</span>
                        </div>
                        <div style="display:flex; flex-direction:column; gap:6px; margin-bottom:12px;">
                            ${[
                                ['متوسط الخام', row.avgRawFabric],
                                ['متوسط الصباغة (1)', row.avgStage1],
                                ['متوسط بعد الصباغة', row.avgAfterDyeing],
                                ['متوسط بعد القص', row.avgAfterCutting],
                                ['متوسط الجاهز', row.avgFinished],
                                ['متوسط السعر النهائي', row.avgTraderSelling]
                            ].map(([l, v], i) => `
                                <div style="display:flex; justify-content:space-between; padding:8px 10px; border-radius:10px; background:${i === 5 ? 'var(--wg-crimson-soft)' : 'var(--wg-surface-variant)'};">
                                    <span style="font-size:13px; font-weight:700;">${l}</span>
                                    <span class="wg-tabular font-extrabold">${v !== null ? fmt().formatCurrency(v) : '—'}</span>
                                </div>`).join('')}
                        </div>
                        <button type="button" class="wg-btn wg-btn-outlined" style="width:100%;" onclick="wgUi.periodDetailModal=null; render();">إغلاق</button>
                    </div>
                </div>`;
        }

        // 3. Reprice / Change Model Modal (Section or Whole Bill)
        if (wgUi.repriceModal) {
            const m = wgUi.repriceModal;
            const candidates = m.showArchived ? (appState.allPricingModels || appState.pricingModels || []) : (appState.pricingModels || []);
            const targetRows = (appState.billItems || []).filter(it => !it.isCustom && (m.scope === 'all' || (m.sectionModelId ? it.sourceModelId === m.sectionModelId : it.sourceModelName === m.sectionModelName)));
            const selModel = candidates.find(x => x.__backendId === m.selectedModelId) || candidates[0];
            if (selModel && !m.selectedModelId) m.selectedModelId = selModel.__backendId;
            const preview = selModel ? E().PricingUtils.previewReprice(targetRows, selModel, appState.billUnitSystem) : { repricedCount: 0, unmatchedCount: 0 };

            html += `
                <div class="wg-modal-backdrop" onclick="wgUi.repriceModal=null; render();">
                    <div class="wg-modal-card" onclick="event.stopPropagation();">
                        <h3 style="font-size:17px; font-weight:800; margin:0 0 10px;">${m.scope === 'all' ? 'تغيير نموذج الفاتورة بالكامل' : `تغيير نموذج القسم (${esc(m.sectionModelName)})`}</h3>
                        <label class="wg-chip ${m.showArchived ? 'active-gold' : ''}" style="margin-bottom:10px;">
                            <input type="checkbox" ${m.showArchived ? 'checked' : ''} onchange="wgUi.repriceModal.showArchived=this.checked; render();" style="display:none;" />
                            <span>إظهار النماذج المؤرشفة (${(appState.archivedPricingModels || []).length})</span>
                        </label>
                        <select class="wg-select" onchange="wgUi.repriceModal.selectedModelId=this.value; render();">
                            ${candidates.map(c => `<option value="${esc(c.__backendId)}" ${c.__backendId === selModel?.__backendId ? 'selected' : ''}>${esc(c.pricingModelName)}${c.isDeleted ? ' (مؤرشف)' : ''}</option>`).join('')}
                        </select>
                        <div class="wg-card-nested" style="padding:10px 12px; margin:12px 0; font-size:13px; font-weight:700;">
                            <div>سيتم إعادة تسعير ${fmt().itemsCount(preview.repricedCount)} بنظام (${esc(getBillUnitLabel(appState.billUnitSystem))})</div>
                            ${preview.unmatchedCount > 0 ? `<div style="color:var(--wg-amber); margin-top:4px;">• ${fmt().itemsCount(preview.unmatchedCount)} غير مطابق سيحتفظ بسعره السابق.</div>` : ''}
                        </div>
                        <div style="display:flex; gap:8px;">
                            <button type="button" class="wg-btn wg-btn-outlined" style="flex:1;" onclick="wgUi.repriceModal=null; render();">إلغاء</button>
                            <button type="button" class="wg-btn wg-btn-primary" style="flex:1;" ${preview.repricedCount === 0 ? 'disabled' : ''} onclick="wgViews.applyRepriceModal();">إعادة التسعير</button>
                        </div>
                    </div>
                </div>`;
        }

        // 4. Customer Add/Edit Modal
        if (wgUi.customerModal) {
            const ed = wgUi.customerModal.editingId ? (appState.customers || []).find(c => c.__backendId === wgUi.customerModal.editingId) : null;
            html += `
                <div class="wg-modal-backdrop" onclick="wgUi.customerModal=null; render();">
                    <div class="wg-modal-card" onclick="event.stopPropagation();">
                        <h3 style="font-size:17px; font-weight:800; margin:0 0 12px;">${ed ? 'تعديل العميل' : 'عميل جديد'}</h3>
                        <form onsubmit="wgViews.saveCustomerModal(event);" style="display:flex; flex-direction:column; gap:10px;">
                            <div><label class="wg-label">الاسم</label><input id="cm-name" type="text" required class="wg-input" value="${esc(ed?.name || '')}" /></div>
                            <div><label class="wg-label">رقم الهاتف</label><input id="cm-phone" type="text" class="wg-input wg-ltr" value="${esc(ed?.phone || '')}" /></div>
                            <div><label class="wg-label">العنوان</label><input id="cm-address" type="text" class="wg-input" value="${esc(ed?.address || '')}" /></div>
                            <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
                                <div><label class="wg-label">النموذج الافتراضي</label>
                                    <select id="cm-model" class="wg-select">
                                        <option value="">بدون</option>
                                        ${(appState.pricingModels || []).map(m => `<option value="${esc(m.__backendId)}" ${ed?.defaultModelId === m.__backendId ? 'selected' : ''}>${esc(m.pricingModelName)}</option>`).join('')}
                                    </select>
                                </div>
                                <div><label class="wg-label">الوحدة الافتراضية</label>
                                    <select id="cm-unit" class="wg-select">
                                        <option value="">بدون</option>
                                        <option value="package" ${ed?.defaultUnitSystem === 'package' ? 'selected' : ''}>دستة</option>
                                        <option value="piece" ${ed?.defaultUnitSystem === 'piece' ? 'selected' : ''}>قطعة</option>
                                    </select>
                                </div>
                            </div>
                            <div><label class="wg-label">ملاحظات</label><input id="cm-notes" type="text" class="wg-input" value="${esc(ed?.notes || '')}" /></div>
                            <div style="display:flex; gap:8px; margin-top:4px;">
                                <button type="button" class="wg-btn wg-btn-outlined" style="flex:1;" onclick="wgUi.customerModal=null; render();">إلغاء</button>
                                <button type="submit" class="wg-btn wg-btn-emerald" style="flex:1;">حفظ العميل</button>
                            </div>
                        </form>
                    </div>
                </div>`;
        }

        // 5. Global Pricing Modals (always mounted on top of ANY active screen, including Model View)
        if (appState._adjustModalOpen && typeof renderAdjustModal === 'function') {
            html += renderAdjustModal();
        }
        if (appState.bulkAdjust?.open && typeof renderBulkAdjustModal === 'function') {
            html += renderBulkAdjustModal();
        }
        if (appState.excelImport?.open && typeof renderExcelImportModal === 'function') {
            html += renderExcelImportModal();
        }

        // 6. One-Time Backup JSON Import Preview Modal
        if (wgUi.backupImportModal) {
            const m = wgUi.backupImportModal;
            const p = m.preview || {};
            html += `
                <div class="wg-modal-backdrop" onclick="if(!wgUi.backupImportModal?.committing){wgUi.backupImportModal=null; render();}">
                    <div class="wg-modal-card" onclick="event.stopPropagation();" style="max-width:480px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:10px;">
                            <h3 style="font-size:17px; font-weight:800; margin:0;">معاينة استيراد النسخة الاحتياطية</h3>
                            <button type="button" class="wg-btn wg-btn-outlined wg-btn-sm" ${m.committing ? 'disabled' : ''} onclick="wgUi.backupImportModal=null; render();">إغلاق</button>
                        </div>
                        <div class="wg-ltr" style="font-size:12px; color:var(--wg-text-secondary); margin-bottom:12px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${esc(m.fileName || '')}</div>
                        <div style="display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:8px; margin-bottom:12px;">
                            <div class="wg-card-compact"><div style="font-size:11px; color:var(--wg-text-secondary);">نماذج نشطة</div><div class="wg-tabular font-extrabold" style="font-size:18px; color:var(--wg-crimson);">${p.activeModels || 0}</div></div>
                            <div class="wg-card-compact"><div style="font-size:11px; color:var(--wg-text-secondary);">نماذج مؤرشفة</div><div class="wg-tabular font-extrabold" style="font-size:18px; color:var(--wg-amber);">${p.archivedModels || 0}</div></div>
                            <div class="wg-card-compact"><div style="font-size:11px; color:var(--wg-text-secondary);">الفواتير</div><div class="wg-tabular font-extrabold" style="font-size:18px; color:var(--wg-emerald);">${p.bills || 0}</div></div>
                            <div class="wg-card-compact"><div style="font-size:11px; color:var(--wg-text-secondary);">العملاء</div><div class="wg-tabular font-extrabold" style="font-size:18px;">${p.customers || 0}</div></div>
                        </div>
                        <div class="wg-card-nested" style="padding:10px; font-size:12px; display:flex; flex-direction:column; gap:4px; margin-bottom:14px;">
                            <div>إعدادات الشركة: <strong>${p.settings || 0}</strong> • ملفات قماش/خياطة: <strong>${(p.fabricProfiles || 0) + (p.sewingProfiles || 0)}</strong></div>
                            <div>سجلات تم تصحيح إجماليها تلقائياً (bt): <strong>${p.staleTotalsFixed || 0}</strong></div>
                            <div>سجلات سيتم تخطيها (أحدث في Firestore): <strong>${p.skippedNewer || 0}</strong></div>
                            <div>إجمالي عمليات الدمج الآمن: <strong>${p.totalWrites || 0}</strong></div>
                        </div>
                        <div style="display:flex; gap:8px;">
                            <button type="button" class="wg-btn wg-btn-outlined" style="flex:1;" ${m.committing ? 'disabled' : ''} onclick="wgUi.backupImportModal=null; render();">إلغاء</button>
                            <button type="button" class="wg-btn wg-btn-emerald" style="flex:1;" ${m.committing || !p.totalWrites ? 'disabled' : ''} onclick="wgViews.commitBackupImport();">
                                ${m.committing ? '<div class="loading-spinner" style="width:16px;height:16px;"></div> جاري الاستيراد...' : 'بدء الاستيراد الآمن'}
                            </button>
                        </div>
                    </div>
                </div>`;
        }

        return html;
    }

    /* ── Public Helpers ── */
    window.wgViews = {
        enterPreviewMode,
        exitPreviewMode,
        refreshExchangeRates,
        openExchangeHistory() { appState.currentView = 'exchangeHistory'; render(); },
        openCostingHistory() { appState.currentView = 'costingHistory'; render(); },
        openCostingDetail,
        openCostingRow,
        saveDailyCostOverride,
        deleteDailyCostOverride,
        confirmDeleteBill,
        pickBillSize,
        runSmartSortBill,
        openRepriceModal,
        applyRepriceModal,
        onColDragStart,
        onColDrop,
        addCol,
        renameCol,
        removeCol,
        archiveModel,
        openCustomerModal,
        saveCustomerModal,
        saveDriveIds,
        commitBackupImport,
        openSettingsHub,
        pushSettingsSection,
        goBackSettings,
        openProfileWizard,
        saveProfileWizard,
        activateProfile,
        deleteProfile,
        openProfileTimeline,
        deleteTimelinePoint
    };
    window.openSettingsHub = openSettingsHub;
})();

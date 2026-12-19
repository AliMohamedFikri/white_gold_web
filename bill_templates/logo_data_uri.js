window.__WHITE_GOLD_LOGO_DATA_URI__ = 'assets/Logo%20white%20gold-Final-2.svg';

// ============================================================
// Customers (العملاء) runtime module — appended to this file
// ============================================================
// Managed customer directory for the billing app. Ships as a
// runtime companion so the main index.html stays untouched:
//
//   1. Invoice client-name picker: datalist + quick-pick chips on
//      the client-name step (new names or pick from the list).
//   2. Auto-save: saving a bill whose client name is not managed
//      yet creates the customer automatically (Drive/local
//      storage — same place as bills, so it follows the account).
//   3. Customers screen (overlay): add / edit / delete customers,
//      live search, invoice count + purchases per customer.
//   4. "العملاء" entry injected into the sidebar navigation.
//
// Integration is done exclusively through public seams:
//   - window.dataSdk (wrapped via defineProperty, survives SDK
//     rebuilds and null-ing on logout)
//   - window._dataHandler.onDataChanged (wrapped the same way)
//   - DOM injection guarded by data-* markers + MutationObserver
// ============================================================
(function () {
    'use strict';
    if (window.__WG_CUSTOMERS_MODULE__) return;
    window.__WG_CUSTOMERS_MODULE__ = true;

    try {
        // ---------- state ----------
        let customers = [];   // raw customer records from the data file
        let bills = [];       // raw bill records (compact: bc = client name, bt = total)
        let overlayOpen = false;
        let formVisible = false;
        let editingId = null;
        let pendingBillCustomerName = null;
        let deleteArmed = {};  // __backendId -> timeout id (two-step delete)

        // ---------- helpers ----------
        const normalize = (n) => String(n || '').replace(/\s+/g, ' ').trim();
        const esc = (s) => String(s === undefined || s === null ? '' : s)
            .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        const sanitizeText = (s) => String(s || '').replace(/[<>]/g, '').trim();
        const fmtMoney = (n) => (parseFloat(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

        function findCustomer(name) {
            const target = normalize(name);
            if (!target) return null;
            return customers.find((c) => normalize(c.customerName) === target) || null;
        }

        function customerStats(name) {
            const target = normalize(name);
            let count = 0, total = 0;
            bills.forEach((b) => {
                if (normalize(b.bc || b.billClientName) === target) {
                    count++;
                    total += parseFloat(b.bt) || parseFloat(b.billTotal) || 0;
                }
            });
            return { count, total };
        }

        function sortedCustomers() {
            return customers.slice().sort((a, b) =>
                new Date(b.createdAt || b.updatedAt || 0) - new Date(a.createdAt || a.updatedAt || 0));
        }

        // Managed customers first (newest first), then client names found on
        // past invoices (newest first), deduplicated.
        function suggestions() {
            const seen = new Set();
            const out = [];
            const push = (n) => {
                const clean = normalize(n);
                if (clean && !seen.has(clean)) { seen.add(clean); out.push(clean); }
            };
            sortedCustomers().forEach((c) => push(c.customerName));
            bills.slice().reverse().forEach((b) => push(b.bc || b.billClientName));
            return out;
        }

        // ---------- toast ----------
        let toastTimer = null;
        function toast(msg, kind) {
            let el = document.getElementById('wgCustomersToast');
            if (!el) {
                el = document.createElement('div');
                el.id = 'wgCustomersToast';
                el.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:9999;' +
                    'padding:10px 18px;border-radius:12px;color:#fff;font-weight:600;font-size:14px;' +
                    'box-shadow:0 8px 24px rgba(0,0,0,.25);transition:opacity .25s;opacity:0;pointer-events:none;';
                document.body && document.body.appendChild(el);
            }
            el.style.background = kind === 'error' ? '#dc2626' : (kind === 'info' ? '#334155' : '#059669');
            el.textContent = msg;
            el.style.opacity = '1';
            clearTimeout(toastTimer);
            toastTimer = setTimeout(() => { el.style.opacity = '0'; }, 2600);
        }

        // ---------- data integration ----------
        function syncFromRaw(data) {
            if (!Array.isArray(data)) return;
            customers = data.filter((d) => d && d.type === 'customer' && !d.isDeleted);
            bills = data.filter((d) => d && d.type === 'bill');
            if (overlayOpen) renderOverlayBody();
            enhanceClientNameStep();
        }

        async function createCustomerRecord(name, phone) {
            const sdk = window.dataSdk;
            if (!sdk || !sdk.__wgOrigCreate) throw new Error('dataSdk unavailable');
            return sdk.__wgOrigCreate({
                type: 'customer',
                customerName: normalize(name),
                customerPhone: sanitizeText(phone),
                createdAt: new Date().toISOString()
            });
        }

        function wrapSdk(sdk) {
            if (!sdk || sdk.__wgWrapped) return sdk;
            const origCreate = sdk.create.bind(sdk);
            const origUpdate = sdk.update ? sdk.update.bind(sdk) : null;
            sdk.__wgOrigCreate = origCreate;

            const autoSaveFromBill = async (item) => {
                const name = normalize(item && (item.bc || item.billClientName));
                if (!name || findCustomer(name)) return;
                try {
                    await origCreate({
                        type: 'customer',
                        customerName: name,
                        customerPhone: '',
                        createdAt: new Date().toISOString()
                    });
                    toast('تم حفظ العميل "' + name + '" في قائمة العملاء تلقائياً', 'success');
                } catch (e) {
                    console.warn('[customers] auto-save skipped:', e);
                }
            };

            sdk.create = async function (item) {
                const result = await origCreate(item);
                try {
                    if (result && result.isOk && item && item.type === 'bill') await autoSaveFromBill(item);
                } catch (e) { console.warn('[customers] hook error:', e); }
                return result;
            };
            if (origUpdate) {
                sdk.update = async function (item) {
                    const result = await origUpdate(item);
                    try {
                        if (result && result.isOk && item && item.type === 'bill') await autoSaveFromBill(item);
                    } catch (e) { console.warn('[customers] hook error:', e); }
                    return result;
                };
            }
            sdk.__wgWrapped = true;
            return sdk;
        }

        function wrapHandler(handler) {
            if (!handler || handler.__wgWrapped) return handler;
            const orig = handler.onDataChanged && handler.onDataChanged.bind(handler);
            if (orig) {
                handler.onDataChanged = function (data) {
                    const r = orig(data);
                    try { syncFromRaw(data); } catch (e) { console.warn('[customers] sync error:', e); }
                    return r;
                };
            }
            handler.__wgWrapped = true;
            return handler;
        }

        // Traps survive later assignments (SDK rebuild on login, null on logout).
        let _sdkRef = null;
        try {
            Object.defineProperty(window, 'dataSdk', {
                configurable: true,
                get: () => _sdkRef,
                set: (v) => {
                    _sdkRef = v ? wrapSdk(v) : null;
                    if (_sdkRef && typeof _sdkRef.getRawData === 'function') {
                        _sdkRef.getRawData().then((d) => syncFromRaw(d)).catch(() => { });
                    }
                }
            });
        } catch (e) { console.warn('[customers] dataSdk trap failed:', e); }

        let _handlerRef = null;
        try {
            Object.defineProperty(window, '_dataHandler', {
                configurable: true,
                get: () => _handlerRef,
                set: (v) => { _handlerRef = v ? wrapHandler(v) : null; }
            });
        } catch (e) { console.warn('[customers] handler trap failed:', e); }

        // ---------- sidebar nav injection ----------
        function ensureNavButton() {
            const billsBtn = Array.from(document.querySelectorAll('nav button'))
                .find((b) => (b.getAttribute('onclick') || '').includes("currentView = 'bills'"));
            if (!billsBtn) return;
            const nav = billsBtn.closest('nav');
            if (!nav || nav.querySelector('[data-wg-customers-nav]')) return;
            const btn = document.createElement('button');
            btn.setAttribute('data-wg-customers-nav', '');
            btn.className = 'w-full text-right px-4 py-3 rounded-xl font-semibold transition-all flex items-center gap-3 text-white hover:bg-white/15';
            btn.innerHTML = '<span class="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white/10">' +
                (window.WGIcon ? window.WGIcon('user', 18, 'white') : '') + '</span><span>العملاء</span>';
            btn.addEventListener('click', openOverlay);
            billsBtn.after(btn);
        }

        // ---------- invoice client-name step ----------
        function enhanceClientNameStep() {
            const input = document.getElementById('billClientName');
            if (!input || !input.isConnected) return;
            const host = input.closest('div');
            if (!host) return;

            let dl = document.getElementById('billCustomerList');
            if (!dl) {
                dl = document.createElement('datalist');
                dl.id = 'billCustomerList';
                host.appendChild(dl);
            }
            dl.innerHTML = suggestions().map((n) => '<option value="' + esc(n) + '"></option>').join('');
            input.setAttribute('list', 'billCustomerList');

            let extra = host.querySelector('[data-wg-customers-extra]');
            if (!extra) {
                extra = document.createElement('div');
                extra.setAttribute('data-wg-customers-extra', '');
                host.appendChild(extra);
            }
            const chips = suggestions().slice(0, 10);
            extra.innerHTML =
                (chips.length ? '<p class="text-xs font-semibold text-slate-500 mt-3 mb-2">عملاء سابقون — اضغط للاختيار السريع</p>' +
                    '<div class="flex flex-wrap gap-2" data-wg-chips>' +
                    chips.map((n, i) => '<button type="button" data-wg-chip="' + i + '" class="px-3 py-1.5 rounded-full text-sm font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors">' + esc(n) + '</button>').join('') +
                    '</div>' : '') +
                '<p class="text-xs opacity-75 mt-3">الأسماء الجديدة تُحفظ تلقائياً في قائمة العملاء عند حفظ الفاتورة</p>' +
                '<button type="button" data-wg-manage class="mt-3 w-full text-sm font-semibold text-indigo-600 hover:text-indigo-800 flex items-center justify-center gap-2">إدارة قائمة العملاء</button>';

            extra.querySelectorAll('[data-wg-chip]').forEach((chip) => {
                chip.addEventListener('click', () => {
                    const name = chips[parseInt(chip.getAttribute('data-wg-chip'), 10)];
                    if (name !== undefined) { input.value = name; input.focus(); }
                });
            });
            const manageBtn = extra.querySelector('[data-wg-manage]');
            if (manageBtn) manageBtn.addEventListener('click', openOverlay);
        }

        function consumePendingName() {
            if (!pendingBillCustomerName) return;
            const input = document.getElementById('billClientName');
            if (input && input.isConnected && !input.value) {
                input.value = pendingBillCustomerName;
                pendingBillCustomerName = null;
                input.focus();
            }
        }

        // ---------- customers overlay screen ----------
        function ensureOverlay() {
            let root = document.getElementById('wgCustomersOverlay');
            if (!root) {
                root = document.createElement('div');
                root.id = 'wgCustomersOverlay';
                root.className = 'fixed inset-0 overflow-y-auto';
                root.style.cssText = 'z-index:9000;background:rgba(15,23,42,.55);backdrop-filter:blur(4px);';
                root.addEventListener('click', (e) => { if (e.target === root) closeOverlay(); });
                document.body.appendChild(root);
            }
            return root;
        }

        function closeOverlay() {
            overlayOpen = false;
            formVisible = false;
            editingId = null;
            const root = document.getElementById('wgCustomersOverlay');
            if (root) root.remove();
        }

        function openOverlay() {
            overlayOpen = true;
            renderOverlayShell();
            renderOverlayBody();
            // Close the mobile sidebar drawer if it is currently visible.
            const tgl = Array.from(document.querySelectorAll('button'))
                .find((b) => (b.getAttribute('onclick') || '') === 'toggleSidebar()' && b.offsetParent);
            if (tgl) { try { if (window.toggleSidebar) window.toggleSidebar(); } catch (e) { /* noop */ } }
        }

        function renderOverlayShell() {
            const root = ensureOverlay();
            root.innerHTML =
                '<div class="min-h-full p-4 md:p-8"><div class="max-w-6xl mx-auto">' +
                '<div class="card-shadow rounded-2xl p-6 bg-white mb-6 flex flex-col md:flex-row justify-between md:items-center gap-4">' +
                '<div><h1 class="text-3xl font-bold text-slate-800 flex items-center gap-3">' +
                '<span class="w-11 h-11 rounded-xl inline-flex items-center justify-center" style="background:linear-gradient(135deg,rgba(14,165,233,.12),rgba(2,132,199,.08));">' + (window.WGIcon ? window.WGIcon('user', 22, '#0ea5e9') : '') + '</span>' +
                'العملاء</h1>' +
                '<p class="text-sm text-slate-500 mt-1" data-wg-subtitle></p></div>' +
                '<div class="flex items-center gap-3">' +
                '<button type="button" data-wg-close class="px-4 py-2.5 rounded-xl font-semibold bg-gray-100 text-slate-700 hover:bg-gray-200 transition-colors">إغلاق</button>' +
                '<button type="button" data-wg-add class="px-6 py-3 rounded-xl font-semibold text-white flex items-center gap-2" style="background:linear-gradient(135deg,#0ea5e9,#0284c7);">+ إضافة عميل</button>' +
                '</div></div>' +
                '<div data-wg-body></div>' +
                '</div></div>';
            root.querySelector('[data-wg-close]').addEventListener('click', closeOverlay);
            root.querySelector('[data-wg-add]').addEventListener('click', () => {
                formVisible = true; editingId = null; renderOverlayBody();
            });
        }

        function renderOverlayBody() {
            const root = document.getElementById('wgCustomersOverlay');
            if (!root || !overlayOpen) return;
            const body = root.querySelector('[data-wg-body]');
            const sub = root.querySelector('[data-wg-subtitle]');
            if (sub) sub.textContent = customers.length + ' عميل مسجّل — تُضاف الأسماء الجديدة تلقائياً عند حفظ فاتورة باسم عميل';

            const list = sortedCustomers();
            const editing = editingId ? customers.find((c) => c.__backendId === editingId) : null;

            let html = '';

            if (formVisible) {
                html +=
                    '<div class="card-shadow rounded-xl p-6 bg-white mb-6 max-w-2xl">' +
                    '<h2 class="text-xl font-bold mb-5 text-slate-800">' + (editing ? 'تعديل بيانات العميل' : 'إضافة عميل جديد') + '</h2>' +
                    '<form data-wg-form class="space-y-4">' +
                    '<div><label class="block text-sm font-semibold mb-2 text-slate-700">اسم العميل</label>' +
                    '<input type="text" id="customerNameInput" required class="w-full px-4 py-3 border-2 rounded-lg" style="border-color:#0ea5e9;" value="' + esc(editing ? editing.customerName : '') + '" placeholder="مثال: أحمد محمد"></div>' +
                    '<div><label class="block text-sm font-semibold mb-2 text-slate-700">رقم الهاتف (اختياري)</label>' +
                    '<input type="tel" id="customerPhoneInput" class="w-full px-4 py-3 border-2 rounded-lg" style="border-color:#0ea5e9;" value="' + esc(editing ? editing.customerPhone || '' : '') + '" placeholder="مثال: 01012345678"></div>' +
                    '<div class="flex gap-3 pt-2">' +
                    '<button type="button" data-wg-cancel class="flex-1 px-6 py-3 bg-gray-300 rounded-lg font-semibold hover:bg-gray-400">إلغاء</button>' +
                    '<button type="submit" data-wg-save class="flex-1 px-6 py-3 rounded-lg font-bold text-white" style="background:#0ea5e9;">' + (editing ? 'حفظ التعديلات' : 'إضافة العميل') + '</button>' +
                    '</div></form></div>';
            }

            if (list.length === 0) {
                html +=
                    '<div class="card-shadow rounded-xl p-12 bg-white text-center">' +
                    '<h3 class="text-2xl font-bold mb-2 text-slate-800">لا يوجد عملاء في القائمة بعد</h3>' +
                    '<p class="text-lg opacity-75 mb-6">أضف عميلاً يدوياً من هنا، أو اكتب اسم العميل عند إنشاء فاتورة وسيُحفظ تلقائياً في هذه القائمة</p>' +
                    '<button type="button" data-wg-add-empty class="px-8 py-3 rounded-lg font-semibold text-white" style="background:linear-gradient(135deg,#0ea5e9,#0284c7);">إضافة أول عميل</button>' +
                    '</div>';
            } else {
                html +=
                    '<div class="mb-5 max-w-md"><input type="text" data-wg-search placeholder="ابحث بالاسم أو رقم الهاتف..." class="w-full px-4 py-3 border-2 rounded-lg" style="border-color:#0ea5e9;"></div>' +
                    '<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" data-wg-cards>' +
                    list.map((c) => {
                        const st = customerStats(c.customerName);
                        const hay = esc((normalize(c.customerName) + ' ' + normalize(c.customerPhone)).toLowerCase());
                        return '<div data-wg-card="' + hay + '" class="card-shadow rounded-xl p-5 bg-white flex flex-col gap-3">' +
                            '<div class="flex items-start gap-3">' +
                            '<div class="w-11 h-11 rounded-full shrink-0 inline-flex items-center justify-center" style="background:linear-gradient(135deg,rgba(14,165,233,.12),rgba(2,132,199,.08));">' + (window.WGIcon ? window.WGIcon('user', 20, '#0ea5e9') : '') + '</div>' +
                            '<div class="min-w-0 flex-1"><h3 class="text-lg font-bold text-slate-800 break-words">' + esc(c.customerName) + '</h3>' +
                            '<p class="text-sm text-slate-500 mt-1">' + (c.customerPhone ? esc(c.customerPhone) : 'بدون رقم هاتف') + '</p></div></div>' +
                            '<div class="grid grid-cols-2 gap-2 text-center">' +
                            '<div class="rounded-lg py-2" style="background:rgba(124,58,237,.06);"><p class="text-xs text-slate-500">عدد الفواتير</p><p class="font-bold text-purple-700">' + st.count + '</p></div>' +
                            '<div class="rounded-lg py-2" style="background:rgba(245,158,11,.08);"><p class="text-xs text-slate-500">إجمالي المشتريات</p><p class="font-bold text-amber-700">' + fmtMoney(st.total) + ' ج.م</p></div></div>' +
                            '<div class="flex flex-wrap gap-2 pt-2 border-t border-gray-100">' +
                            '<button type="button" data-act="newbill" data-id="' + esc(c.__backendId) + '" class="px-3 py-2 rounded-lg text-xs font-bold text-white" style="background:#0ea5e9;">فاتورة جديدة</button>' +
                            '<button type="button" data-act="edit" data-id="' + esc(c.__backendId) + '" class="px-3 py-2 rounded-lg text-xs font-bold bg-indigo-100 text-indigo-700 hover:bg-indigo-200 transition-colors">تعديل</button>' +
                            '<button type="button" data-act="delete" data-id="' + esc(c.__backendId) + '" class="px-3 py-2 rounded-lg text-xs font-bold bg-red-100 text-red-700 hover:bg-red-200 transition-colors">حذف</button>' +
                            '<button type="button" data-act="confirm-delete" data-id="' + esc(c.__backendId) + '" style="display:none;" class="px-3 py-2 rounded-lg text-xs font-bold bg-red-600 text-white">تأكيد الحذف؟</button>' +
                            '</div></div>';
                    }).join('') +
                    '</div>';
            }

            body.innerHTML = html;

            // ---- wire events ----
            const cancelBtn = body.querySelector('[data-wg-cancel]');
            if (cancelBtn) cancelBtn.addEventListener('click', () => { formVisible = false; editingId = null; renderOverlayBody(); });

            const addEmpty = body.querySelector('[data-wg-add-empty]');
            if (addEmpty) addEmpty.addEventListener('click', () => { formVisible = true; editingId = null; renderOverlayBody(); });

            const form = body.querySelector('[data-wg-form]');
            if (form) form.addEventListener('submit', onFormSubmit);

            const search = body.querySelector('[data-wg-search]');
            if (search) search.addEventListener('input', () => {
                const term = normalize(search.value).toLowerCase();
                body.querySelectorAll('[data-wg-card]').forEach((card) => {
                    const hay = card.getAttribute('data-wg-card') || '';
                    card.style.display = (!term || hay.includes(term)) ? '' : 'none';
                });
            });

            body.querySelectorAll('[data-act]').forEach((btn) => {
                btn.addEventListener('click', () => onCardAction(btn.getAttribute('data-act'), btn.getAttribute('data-id'), btn));
            });
        }

        async function onFormSubmit(e) {
            e.preventDefault();
            const sdk = window.dataSdk;
            if (!sdk) { toast('لا يوجد اتصال بالتخزين — سجّل الدخول أولاً', 'error'); return; }
            const nameInput = document.getElementById('customerNameInput');
            const phoneInput = document.getElementById('customerPhoneInput');
            const name = normalize(nameInput && nameInput.value);
            const phone = sanitizeText(phoneInput && phoneInput.value);
            if (!name) { toast('الرجاء إدخال اسم العميل', 'error'); return; }
            if (customers.some((c) => c.__backendId !== editingId && normalize(c.customerName) === name)) {
                toast('عميل بهذا الاسم موجود بالفعل في القائمة', 'error'); return;
            }
            const saveBtn = document.querySelector('#wgCustomersOverlay [data-wg-save]');
            if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'جارٍ الحفظ...'; }
            try {
                let result;
                if (editingId) {
                    const original = customers.find((c) => c.__backendId === editingId);
                    if (!original) { toast('لم يتم العثور على العميل', 'error'); return; }
                    result = await sdk.update(Object.assign({}, original, { customerName: name, customerPhone: phone, updatedAt: new Date().toISOString() }));
                    toast(result && result.isOk ? 'تم تحديث بيانات العميل' : 'حدث خطأ أثناء التحديث', result && result.isOk ? 'success' : 'error');
                } else {
                    result = await createCustomerRecord(name, phone);
                    toast(result && result.isOk ? 'تم إضافة العميل إلى القائمة' : 'حدث خطأ أثناء الإضافة', result && result.isOk ? 'success' : 'error');
                }
                if (result && result.isOk) { formVisible = false; editingId = null; renderOverlayBody(); }
                else if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = editingId ? 'حفظ التعديلات' : 'إضافة العميل'; }
            } catch (err) {
                console.warn('[customers] save failed:', err);
                toast('حدث خطأ أثناء الحفظ', 'error');
                if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = editingId ? 'حفظ التعديلات' : 'إضافة العميل'; }
            }
        }

        async function onCardAction(act, id, btn) {
            const sdk = window.dataSdk;
            const customer = customers.find((c) => c.__backendId === id);

            if (act === 'edit') {
                editingId = id; formVisible = true; renderOverlayBody();
                return;
            }
            if (act === 'newbill') {
                if (!customer) return;
                pendingBillCustomerName = normalize(customer.customerName);
                closeOverlay();
                try {
                    if (typeof window.startNewBill === 'function') window.startNewBill();
                    else {
                        const newBillBtn = document.querySelector('button[onclick*="startNewBill"]');
                        if (newBillBtn) newBillBtn.click();
                    }
                } catch (e) { console.warn('[customers] startNewBill fallback:', e); }
                setTimeout(consumePendingName, 300);
                return;
            }
            if (act === 'delete') {
                // two-step confirm
                const card = btn.closest('[data-wg-card]');
                const confirmBtn = card && card.querySelector('[data-act="confirm-delete"]');
                if (confirmBtn && confirmBtn.style.display !== 'none') return; // handled by its own button
                if (confirmBtn) {
                    confirmBtn.style.display = '';
                    clearTimeout(deleteArmed[id]);
                    deleteArmed[id] = setTimeout(() => { confirmBtn.style.display = 'none'; }, 3000);
                }
                return;
            }
            if (act === 'confirm-delete') {
                if (!sdk) { toast('لا يوجد اتصال بالتخزين', 'error'); return; }
                if (!customer) { toast('لم يتم العثور على العميل', 'error'); return; }
                btn.disabled = true; btn.textContent = 'جارٍ الحذف...';
                try {
                    const result = await sdk.delete(customer);
                    if (result && result.isOk) {
                        toast('تم حذف العميل من القائمة (الفواتير المحفوظة لم تتأثر)', 'success');
                        renderOverlayBody();
                    } else {
                        toast('حدث خطأ أثناء الحذف', 'error');
                        btn.disabled = false; btn.textContent = 'تأكيد الحذف؟';
                    }
                } catch (err) {
                    console.warn('[customers] delete failed:', err);
                    toast('حدث خطأ أثناء الحذف', 'error');
                    btn.disabled = false; btn.textContent = 'تأكيد الحذف؟';
                }
            }
        }

        // ---------- boot ----------
        function scan() {
            try { ensureNavButton(); } catch (e) { /* noop */ }
            try { enhanceClientNameStep(); } catch (e) { /* noop */ }
            try { consumePendingName(); } catch (e) { /* noop */ }
        }

        let scanTimer = null;
        const debouncedScan = () => {
            if (scanTimer) return;
            scanTimer = setTimeout(() => { scanTimer = null; scan(); }, 120);
        };

        if (document.body) scan();
        document.addEventListener('DOMContentLoaded', scan);
        window.addEventListener('load', scan);
        const mo = new MutationObserver(debouncedScan);
        mo.observe(document.documentElement, { childList: true, subtree: true });

        // Debug/testing handle
        window.WGCustomers = {
            open: openOverlay,
            close: closeOverlay,
            state: () => ({ customers: customers.length, bills: bills.length, connected: !!window.dataSdk })
        };
    } catch (e) {
        // Never let this module break logo/app loading.
        try { console.warn('[customers] module disabled:', e); } catch (_) { }
    }
})();

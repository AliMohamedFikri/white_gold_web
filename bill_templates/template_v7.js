(function () {
    const styles = `
.bill-wrapper { background: #ffffff; color: #1b1b1d; position: relative; }
.bill-accent-bar { height: 6px; width: 100%; border-radius: 3px 3px 0 0; }
.bill-header { display: grid; grid-template-columns: 1fr; gap: 1.5rem; align-items: start; }
@media (min-width: 270px) { .bill-header { grid-template-columns: auto 1fr auto; gap: 1rem; align-items: center; } }
.bill-logo-frame { display: inline-flex; align-items: center; justify-content: center; }
.bill-logo-image { display: block; width: 100%; height: 100%; object-fit: contain; }
.bill-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.bill-table thead th { background: #f8fafc; font-weight: 700; font-size: 0.8rem; letter-spacing: 0; padding: 10px 8px; border-bottom: 2px solid #e2e8f0; vertical-align: middle; }
.bill-table tbody td { padding: 10px 8px; border-bottom: 1px solid #f1f5f9; font-size: 0.9rem; vertical-align: middle; }
.bill-table tbody tr.bill-row-even { background: #ffffff; }
.bill-table tbody tr.bill-row-odd { background: #eef2ff; }
.bill-table tbody tr.bill-row-even:hover { background: #f8fafc; }
.bill-table tbody tr.bill-row-odd:hover { background: #e0e7ff; }
.bill-ltr { direction: ltr; unicode-bidi: isolate; display: inline-block; white-space: nowrap; }
.bill-table tfoot td { padding: 14px 12px; }
.bill-total-box {
    position: relative;
    background: linear-gradient(135deg, #f8fafc 0%, #eef2ff 100%);
    border: 1.5px solid #c7d2fe;
    border-radius: 14px;
    padding: 16px 20px;
}
.bill-total-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
}
.bill-total-label {
    font-size: 1.3rem;
    line-height: 1.35;
    font-weight: 800;
    color: #1e293b;
    margin: 0;
    white-space: nowrap;
    flex-shrink: 0;
}
.bill-total-amount-group {
    text-align: left;
    min-width: 0;
}
.bill-total-value {
    font-size: 2.6rem;
    line-height: 1.08;
    font-weight: 800;
    color: #0f172a;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
    direction: ltr;
    display: inline-block;
    margin: 0;
}
.bill-total-currency {
    font-size: 0.9rem;
    line-height: 1.3;
    font-weight: 700;
    color: #475569;
    margin: 6px 0 0;
}
@media (max-width: 400px) {
    .bill-total-box { padding: 14px 16px; }
    .bill-total-row { gap: 12px; }
    .bill-total-label { font-size: 1.15rem; }
    .bill-total-value { font-size: 2.15rem; }
    .bill-total-currency { font-size: 0.85rem; }
}
.bill-footer-line { border-top: 2px dashed #e2e8f0; }
.bill-watermark { position: absolute; top: 20%; left: 20%; transform: translate(10%, 100px) rotate(-30deg); font-size: 4rem; opacity: 0.05; pointer-events: none; font-weight: 999; }

@media print {
    .no-print { display: none !important; }
    .print-only { display: block !important; }
    #printable-bill { display: block !important; height: auto !important; overflow: visible !important; position: static !important; background: white !important; color: #1b1b1d !important; box-shadow: none !important; max-width: 100% !important; margin: 0 8rem !important; padding: 0 !important; }
    body { background: white; }
    html, body, #app, .h-full, .min-h-screen { height: auto !important; overflow: visible !important; position: static !important; }
    .flex-1, .overflow-auto, .overflow-hidden { overflow: visible !important; height: auto !important; display: block !important; }
    .fixed.inset-y-0 { display: none !important; }
    .bill-wrapper { box-shadow: none !important; border-radius: 0 !important; }
}

.pdf-capture-mode #printable-bill {
    position: fixed !important;
    top: 0 !important;
    left: 0 !important;
    right: 0 !important;
    z-index: 99999 !important;
    height: auto !important;
    overflow: visible !important;
    display: block !important;
    background: white !important;
    box-shadow: none !important;
    border-radius: 0 !important;
    max-width: 100% !important;
    margin: 0 !important;
    padding: 16px !important;
    width: 210mm !important;
}
.pdf-capture-mode .bill-header { grid-template-columns: auto 1fr auto !important; gap: 1rem !important; align-items: center !important; }
.pdf-capture-mode .bill-watermark { display: none; }
.pdf-capture-mode .bill-total-box { padding: 18px 22px !important; box-shadow: none !important; }
.pdf-capture-mode .bill-total-label { font-size: 1.35rem !important; }
.pdf-capture-mode .bill-total-value { font-size: 2.75rem !important; line-height: 1.08 !important; }
.pdf-capture-mode .bill-total-currency { font-size: 0.95rem !important; margin-top: 8px !important; }
`;

    // Logo resolution: settings logo → preloaded logoDataUri → centralized global → resolved file path → inline fallback
    const LOGO_PATH = 'assets/Logo%20white%20gold-Final-2.svg';
    const FALLBACK_LOGO_DATA_URI = "data:image/svg+xml;charset=UTF-8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 256 256'%3E%3Crect width='256' height='256' rx='32' fill='%23ffffff'/%3E%3Ccircle cx='128' cy='104' r='62' fill='%23d4af37'/%3E%3Ccircle cx='128' cy='104' r='46' fill='none' stroke='%23222222' stroke-width='10'/%3E%3Ctext x='128' y='119' text-anchor='middle' font-size='44' font-weight='700' font-family='Arial, sans-serif' fill='%23000000'%3EWG%3C/text%3E%3Crect x='54' y='188' width='148' height='16' rx='8' fill='%231f2937'/%3E%3C/svg%3E";

    function getResolvedLogoPath() {
        try {
            return new URL(LOGO_PATH, window.location.href).href;
        } catch (error) {
            return LOGO_PATH;
        }
    }

    async function preloadAssets(appState) {
        if (appState.logoDataUri) {
            return;
        }

        if (window.location.protocol === 'file:') {
            appState.logoDataUri = window.__WHITE_GOLD_LOGO_DATA_URI__ || FALLBACK_LOGO_DATA_URI;
            return;
        }

        try {
            const res = await fetch(getResolvedLogoPath());
            if (!res.ok) {
                appState.logoDataUri = FALLBACK_LOGO_DATA_URI;
                return;
            }

            const svgText = await res.text();
            appState.logoDataUri = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgText)));
        } catch (error) {
            appState.logoDataUri = FALLBACK_LOGO_DATA_URI;
        }
    }

    function getLogoSource(appState) {
        return appState.companySettings?.logo || appState.logoDataUri || window.__WHITE_GOLD_LOGO_DATA_URI__ || getResolvedLogoPath();
    }

    function renderViewBill(context) {
        const { appState, config, isLoading, escapeHtml } = context;
        const bill = appState.currentBill;
        if (!bill) {
            appState.currentView = 'bills';
            return '';
        }

        const clientName = bill.billClientName || '';
        const formattedDate = window.WGEngine?.UiFormatters?.formatBillExportDate
            ? window.WGEngine.UiFormatters.formatBillExportDate(bill.billDate)
            : new Date(bill.billDate).toLocaleDateString('ar-EG-u-ca-gregory-nu-arab', {
                month: 'long',
                day: 'numeric'
            });
        const billNumberHtml = escapeHtml(String(bill.billNumber || '').trim());
        const logoSrc = getLogoSource(appState);

        const qualitySelectHtml = typeof context.renderPngQualitySelect === 'function'
            ? context.renderPngQualitySelect('bill-v7-png-quality')
            : (typeof renderPngQualitySelect === 'function' ? renderPngQualitySelect('bill-v7-png-quality') : '');

        return `
            <div class="fade-in">
                <div class="wg-page-header no-print">
                    <div class="wg-page-header-right">
                        <button type="button" onclick="typeof goBackFromBillView === 'function' ? goBackFromBillView() : (appState.currentView = 'bills', render());" class="wg-btn wg-btn-outlined wg-btn-sm">
                            ${WGIcon('back', 16, 'currentColor')}
                            <span>${appState.viewBillReturnTo?.view === 'viewCustomer' ? 'رجوع للعميل' : 'رجوع'}</span>
                        </button>
                        <h1 class="wg-screen-title" style="margin:0;">عرض الفاتورة</h1>
                    </div>
                    <div class="wg-page-actions">
                        <button type="button" onclick="printBill();" class="wg-btn wg-btn-outlined wg-btn-sm">${WGIcon('print', 16, 'currentColor')} <span>طباعة</span></button>
                        <button type="button" onclick="downloadBillPDF();" ${isLoading('downloading') ? 'disabled' : ''} class="wg-btn wg-btn-emerald wg-btn-sm">${isLoading('downloading') ? '<div class="loading-spinner"></div>' : WGIcon('download', 16, 'currentColor')} <span>${isLoading('downloading') ? 'جاري التحميل...' : 'تنزيل PDF'}</span></button>
                        <button type="button" onclick="shareBillImage();" ${isLoading('sharingImage') ? 'disabled' : ''} class="wg-btn wg-btn-primary wg-btn-sm">${isLoading('sharingImage') ? '<div class="loading-spinner"></div>' : WGIcon('image', 16, 'currentColor')} <span>${isLoading('sharingImage') ? 'جاري التحضير...' : 'مشاركة صورة'}</span></button>
                        <details class="wg-more-menu">
                            <summary class="wg-btn wg-btn-outlined wg-btn-sm">${WGIcon('moreVertical', 16, 'currentColor')} <span>المزيد</span></summary>
                            <div class="wg-more-panel">
                                <button type="button" onclick="editBill();" class="wg-btn wg-btn-amber wg-btn-sm" style="width:100%; justify-content:flex-start;">${WGIcon('edit', 15, 'currentColor')} <span>تعديل الفاتورة</span></button>
                                <button type="button" onclick="changeBillUnitSystem();" ${isLoading('changeBillUnitSystem') ? 'disabled' : ''} class="wg-btn wg-btn-outlined wg-btn-sm" style="width:100%; justify-content:flex-start;">${isLoading('changeBillUnitSystem') ? '<div class="loading-spinner"></div>' : WGIcon('swap', 15, 'currentColor')} <span>${getBillDisplayUnitSystem(bill) === 'package' ? 'عرض بالقطعة' : 'عرض بالدستة'}</span></button>
                                <button type="button" onclick="shareBill();" ${isLoading('sharing') ? 'disabled' : ''} class="wg-btn wg-btn-outlined wg-btn-sm" style="width:100%; justify-content:flex-start;">${isLoading('sharing') ? '<div class="loading-spinner"></div>' : WGIcon('share', 15, 'currentColor')} <span>${isLoading('sharing') ? 'جاري التحضير...' : 'مشاركة PDF'}</span></button>
                                <div class="wg-more-divider"></div>
                                ${qualitySelectHtml}
                            </div>
                        </details>
                    </div>
                </div>

                <div id="view-bill-container" class="w-full wg-export-isolated" style="padding:16px; border-radius:16px;">
                    <div id="printable-bill" class="bill-wrapper card-shadow rounded-2xl overflow-hidden max-w-md mx-auto">
                        <div class="bill-accent-bar" style="background: linear-gradient(135deg, ${config.primary_color} 0%, ${config.secondary_color} 100%);"></div>

                        <div class="p-2 md:p-5 relative">
                            <div class="bill-watermark">الذهب الأبيض</div>

                            <div class="bill-header mb-2">
                                <div class="bill-logo-frame h-24 md:h-32 w-24 md:w-32 shrink-0 bg-white rounded-xl shadow-sm">
                                    <img src="${logoSrc}" alt="Logo" class="bill-logo-image" />
                                </div>

                                <div class="text-right">
                                    <h2 class="text-sm md:text-sm font-extrabold leading-tight" style="color: ${config.text_color};">${escapeHtml(appState.companySettings.name)}</h2>
                                    <!-- Change 'flex-wrap' to 'flex-col' -->
                                    <div class="flex flex-col gap-y-1 mt-3 text-xs md:text-sm" style="color: #64748b;">
                                        <span>${WGIcon('phone')} <span class="bill-ltr">${escapeHtml(appState.companySettings.phone)}</span></span>
                                        <span>${WGIcon('location')} ${escapeHtml(appState.companySettings.address)}</span>
                                    </div>
                                </div>

                                <div class="text-left bg-gray-50 rounded-xl p-4 md:p-5 border" style="border-color: #e2e8f0; background:#f8fafc;">
                                    <div class="mb-3">
                                        <p class="text-[10px] md:text-xs font-semibold mb-1" style="color: #64748b;">رقم الفاتورة</p>
                                        <p dir="ltr" class="text-xs md:text-md font-extrabold bill-ltr" style="color: ${config.primary_color}; line-height: 1.3; text-align: left; white-space: nowrap; unicode-bidi: isolate;">${billNumberHtml}</p>
                                    </div>
                                    <div>
                                        <p class="text-[10px] md:text-xs font-semibold mb-1" style="color: #64748b;">التاريخ: ${escapeHtml(formattedDate)}</p>
                                    </div>
                                </div>
                            </div>

                            ${clientName ? `
                            <div class="mb-2 flex items-center gap-3 px-5 py-4 rounded-xl" style="background: linear-gradient(135deg, ${config.primary_color}08 0%, ${config.secondary_color}08 100%); border: 1px solid ${config.primary_color}20;">
                                <div>
                                    <p class="text-[10px] md:text-xs font-semibold" style="color: #94a3b8;">العميل</p>
                                    <p class="text-lg md:text-xl font-bold" style="color: ${config.primary_color};">أ/ ${escapeHtml(clientName)}</p>
                                </div>
                            </div>` : ''}

                            <div class="mb-2 overflow-x-auto rounded-xl border" style="border-color: #e2e8f0;">
                                <table class="bill-table min-w-[250px]">
                                    <thead>
                                        <tr>
                                            <th class="text-center" style="width: 20%; color: ${config.text_color};">الإجمالي</th>
                                            <th class="text-center" style="width: 16%; color: ${config.text_color};">الكمية</th>
                                            <th class="text-center" style="width: 20%; color: ${config.text_color};">${getBillUnitPriceLabel(getBillDisplayUnitSystem(bill))}</th>
                                            <th class="text-center" style="width: 24%; color: ${config.text_color};">الفئة</th>
                                            <th class="text-center" style="width: 20%; color: ${config.text_color};">المقاس</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${bill.items.map((item, index) => `
                                            <tr class="${index % 2 === 0 ? 'bill-row-even' : 'bill-row-odd'}">
                                                <td class="text-center font-bold" style="color: ${config.accent_color}; font-variant-numeric: tabular-nums;"><span dir="ltr" class="bill-ltr">${formatBillNumber(item.total)}</span></td>
                                                <td class="text-center font-bold" style="font-variant-numeric: tabular-nums;"><span dir="ltr" class="bill-ltr">${formatBillNumber(item.quantity)}</span></td>
                                                <td class="text-center font-bold" style="font-variant-numeric: tabular-nums;"><span dir="ltr" class="bill-ltr">${formatBillUnitPrice(item.unitPrice, bill.unitSystem)}</span></td>
                                                <td class="text-center">
                                                    <span class="inline-block px-1 rounded-md text-base font-bold" style="color: ${config.primary_color};">${escapeHtml(item.category)}</span>
                                                </td>
                                                <td class="text-center font-bold" style="vertical-align: middle;">${formatSizeBadge(item.size)}</td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                            </div>

                            <div class="bill-total-box">
                                <div class="bill-total-row">
                                    <div class="relative z-10">
                                        <h3 class="bill-total-label">الإجمالي الكلي</h3>
                                    </div>
                                    <div class="bill-total-amount-group relative z-10">
                                        <p class="bill-total-value"><span dir="ltr" class="bill-ltr">${formatBillNumber(bill.billTotal)}</span></p>
                                        <p class="bill-total-currency">جنيه مصري</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>`;
    }

    window.billTemplateRegistry = window.billTemplateRegistry || {};
    window.billTemplateRegistry.v7 = {
        styles,
        preloadAssets,
        renderViewBill
    };
})();
(function () {
    const styles = `
.bill-wrapper { background: #ffffff; position: relative; }
.bill-accent-bar { height: 6px; width: 100%; border-radius: 3px 3px 0 0; }
.bill-header { display: grid; grid-template-columns: 1fr; gap: 1.5rem; align-items: start; }
@media (min-width: 270px) { .bill-header { grid-template-columns: auto 1fr auto; gap: 1rem; align-items: center; } }
.bill-logo-frame { display: inline-flex; align-items: center; justify-content: center; }
.bill-logo-image { display: block; width: 100%; height: 100%; object-fit: contain; }
.bill-table { width: 100%; border-collapse: collapse; }
.bill-table thead th { background: #f8fafc; font-weight: 700; font-size: 0.8rem; letter-spacing: 0; padding: 10px 12px; border-bottom: 2px solid #e2e8f0; }
.bill-table tbody td { padding: 10px 12px; border-bottom: 1px solid #f1f5f9; font-size: 0.9rem; }
.bill-table tbody tr.bill-row-even { background: #ffffff; }
.bill-table tbody tr.bill-row-odd { background: #eef2ff; }
.bill-table tbody tr.bill-row-even:hover { background: #f8fafc; }
.bill-table tbody tr.bill-row-odd:hover { background: #e0e7ff; }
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
    #printable-bill { display: block !important; height: auto !important; overflow: visible !important; position: static !important; background: white !important; box-shadow: none !important; max-width: 100% !important; margin: 0 8rem; !important; padding: 0 !important; }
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
        const formattedDate = new Date(bill.billDate).toLocaleDateString('ar-SA', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
        const logoSrc = getLogoSource(appState);

        const qualitySelectHtml = typeof context.renderPngQualitySelect === 'function'
            ? context.renderPngQualitySelect('bill-v7-png-quality')
            : (typeof renderPngQualitySelect === 'function' ? renderPngQualitySelect('bill-v7-png-quality') : '');

        return `
            <div class="fade-in">
                <div class="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4 no-print">
                    <h1 class="text-3xl md:text-4xl font-bold" style="color: ${config.text_color};">عرض الفاتورة</h1>
                    <div class="flex flex-wrap items-center gap-2 md:gap-3">
                        <button onclick="typeof goBackFromBillView === 'function' ? goBackFromBillView() : (appState.currentView = 'bills', render());" class="px-4 md:px-5 py-2.5 bg-gray-200 hover:bg-gray-300 rounded-xl font-semibold text-sm md:text-base transition-colors">${appState.viewBillReturnTo?.view === 'viewCustomer' ? 'رجوع لصفحة العميل' : 'رجوع'}</button>
                        <button onclick="editBill();" class="px-4 md:px-5 py-2.5 rounded-xl font-semibold text-white flex items-center gap-2 text-sm md:text-base transition-all hover:opacity-90" style="background-color: #f59e0b;">${WGIcon('edit')} تعديل</button>
                        <button onclick="changeBillUnitSystem();" ${isLoading('changeBillUnitSystem') ? 'disabled' : ''} class="px-4 md:px-5 py-2.5 rounded-xl font-semibold text-white flex items-center gap-2 text-sm md:text-base transition-all hover:opacity-90" style="background-color: #0f766e;">${isLoading('changeBillUnitSystem') ? '<div class="loading-spinner"></div>' : ''}${getBillDisplayUnitSystem(bill) === 'package' ? 'عرض بالقطعة' : 'عرض بالدستة'}</button>
                        <button onclick="printBill();" class="px-4 md:px-5 py-2.5 rounded-xl font-semibold text-white flex items-center gap-2 text-sm md:text-base transition-all hover:opacity-90" style="background-color: ${config.secondary_color};">${WGIcon('print')} طباعة</button>
                        <button onclick="shareBill();" ${isLoading('sharing') ? 'disabled' : ''} class="px-4 md:px-5 py-2.5 bg-blue-500 rounded-xl font-semibold text-white flex items-center gap-2 text-sm md:text-base">${isLoading('sharing') ? '<div class="loading-spinner"></div>' : WGIcon('share')} ${isLoading('sharing') ? 'جاري التحضير...' : 'مشاركة PDF'}</button>
                        <button onclick="downloadBillPDF();" ${isLoading('downloading') ? 'disabled' : ''} class="px-4 md:px-5 py-2.5 bg-green-600 rounded-xl font-semibold text-white flex items-center gap-2 text-sm md:text-base">${isLoading('downloading') ? '<div class="loading-spinner"></div>' : WGIcon('download')} ${isLoading('downloading') ? 'جاري التحميل...' : 'تنزيل PDF'}</button>
                        ${qualitySelectHtml}
                        <button onclick="shareBillImage();" ${isLoading('sharingImage') ? 'disabled' : ''} class="px-4 md:px-5 py-2.5 rounded-xl font-semibold text-white flex items-center gap-2 text-sm md:text-base transition-all hover:opacity-90" style="background: linear-gradient(135deg, #8b5cf6, #7c3aed);">${isLoading('sharingImage') ? '<div class="loading-spinner"></div>' : WGIcon('image')} ${isLoading('sharingImage') ? 'جاري التحضير...' : 'مشاركة صورة'}</button>
                    </div>
                </div>

                <div id="view-bill-container" class="w-full">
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
                                        <span>${WGIcon('phone')} ${escapeHtml(appState.companySettings.phone)}</span>
                                        <span>${WGIcon('location')} ${escapeHtml(appState.companySettings.address)}</span>
                                    </div>
                                </div>

                                <div class="text-left bg-gray-50 rounded-xl p-4 md:p-5 border" style="border-color: #e2e8f0;">
                                    <div class="mb-3">
                                        <p class="text-[10px] md:text-xs font-semibold mb-1" style="color: #94a3b8;">رقم الفاتورة</p>
                                        <p class="text-xs md:text-md font-extrabold" style="color: ${config.primary_color};">${bill.billNumber}</p>
                                    </div>
                                    <div>
                                        <p class="text-[10px] md:text-xs font-semibold mb-1" style="color: #94a3b8;">التاريخ: ${formattedDate}</p>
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
                                            <th class="text-center" style="color: ${config.text_color};">الإجمالي</th>
                                            <th class="text-center" style="color: ${config.text_color};">الكمية (${getBillUnitLabel(getBillDisplayUnitSystem(bill))})</th>
                                            <th class="text-center" style="color: ${config.text_color};">${getBillUnitPriceLabel(getBillDisplayUnitSystem(bill))}</th>
                                            <th class="text-center" style="color: ${config.text_color};">الفئة</th>
                                            <th class="text-center" style="color: ${config.text_color};">المقاس</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${bill.items.map((item, index) => `
                                            <tr class="${index % 2 === 0 ? 'bill-row-even' : 'bill-row-odd'}">
                                                <td class="text-center font-bold" style="color: ${config.accent_color};">${formatBillNumber(item.total)}</td>
                                                <td class="text-center font-bold">${formatBillNumber(item.quantity)}</td>
                                                <td class="text-center font-bold">${formatBillUnitPrice(item.unitPrice, bill.unitSystem)}</td>
                                                <td class="text-center">
                                                    <span class="inline-block px-1 rounded-md text-base font-bold" style="color: ${config.primary_color};">${escapeHtml(item.category)}</span>
                                                </td>
                                                <td class="text-center font-bold">${formatSizeBadge(item.size)}</td>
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
                                        <p class="bill-total-value">${formatBillNumber(bill.billTotal)}</p>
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
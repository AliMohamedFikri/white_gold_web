(function () {
    // Logo resolution: settings logo → preloaded logoDataUri → centralized global → file path fallback
    const LOGO_PATH = 'assets/Logo%20white%20gold-Final-2.svg';

    function getLogoSource(appState) {
        return appState.companySettings?.logo || appState.logoDataUri || window.__WHITE_GOLD_LOGO_DATA_URI__ || LOGO_PATH;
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
            ? context.renderPngQualitySelect('bill-fb-png-quality')
            : (typeof renderPngQualitySelect === 'function' ? renderPngQualitySelect('bill-fb-png-quality') : '');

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
                    <div id="printable-bill" class="card-shadow rounded-xl p-4 md:p-8 bg-white max-w-4xl mx-auto" style="background:#ffffff; color:#1b1b1d;">
                        <div class="border-b-2 pb-6 mb-6" style="border-color: ${config.primary_color};">
                            <div class="print-header-grid">
                                <div class="print-company text-right">
                                    <div class="flex items-center gap-3 mb-2">
                                        <div class="h-12 md:h-16 flex items-center justify-center shrink-0 p-1 bg-white rounded-lg" style="border: 2px solid ${config.primary_color};">
                                            <img src="${logoSrc}" alt="Logo" class="h-full w-auto object-contain" />
                                        </div>
                                        <div>
                                            <h2 class="text-xl md:text-3xl font-bold">${escapeHtml(appState.companySettings.name)}</h2>
                                            <p class="opacity-75 text-xs md:text-sm">فاتورة مبيعات</p>
                                        </div>
                                    </div>
                                    <div class="space-y-1 text-sm md:text-base mt-2">
                                        <p>${WGIcon('phone')} <span style="direction:ltr; unicode-bidi:isolate; display:inline-block;">${escapeHtml(appState.companySettings.phone)}</span></p>
                                        <p>${WGIcon('location')} ${escapeHtml(appState.companySettings.address)}</p>
                                    </div>
                                    ${clientName ? `
                                    <div class="mt-4 pt-3 border-t border-dashed" style="border-color: ${config.primary_color}; border-opacity: 0.3;">
                                        <p class="text-xs opacity-60 mb-1">العميل</p>
                                        <p class="text-xl md:text-2xl font-bold" style="color: ${config.primary_color};">أ/ ${escapeHtml(clientName)}</p>
                                    </div>` : ''}
                                </div>

                                <div class="print-invoice text-left">
                                    <div class="mb-4">
                                        <p class="text-xs md:text-sm opacity-75 mb-1">رقم الفاتورة</p>
                                        <p dir="ltr" class="text-2xl md:text-3xl font-bold" style="color: ${config.primary_color}; direction:ltr; unicode-bidi:isolate; display:inline-block; text-align:left; line-height:1.25; white-space:nowrap;">${billNumberHtml}</p>
                                    </div>
                                    <div>
                                        <p class="text-xs md:text-sm opacity-75 mb-1">التاريخ</p>
                                        <p class="text-base md:text-lg font-semibold">${escapeHtml(formattedDate)}</p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div class="mb-8 overflow-x-auto">
                            <table class="mt-8 w-full min-w-[250px]" style="table-layout:fixed;">
                                <thead>
                                    <tr class="border-b-2" style="border-color: ${config.primary_color};">
                                        <th class="text-center py-2 px-2 font-bold" style="width:20%;">الإجمالي</th>
                                        <th class="text-center py-2 px-2 font-bold" style="width:16%;">الكمية</th>
                                        <th class="text-center py-2 px-2 font-bold" style="width:20%;">${getBillUnitPriceLabel(getBillDisplayUnitSystem(bill))}</th>
                                        <th class="text-center py-2 px-2 font-bold" style="width:24%;">الفئة</th>
                                        <th class="text-center py-2 px-2 font-bold" style="width:20%;">المقاس</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${bill.items.map((item, index) => `
                                        <tr class="border-b" style="background: ${index % 2 === 0 ? '#ffffff' : '#eef2ff'};">
                                            <td class="py-2 px-2 text-center font-semibold" style="vertical-align:middle; font-variant-numeric:tabular-nums;"><span dir="ltr" style="direction:ltr; unicode-bidi:isolate; display:inline-block;">${formatBillNumber(item.total)}</span></td>
                                            <td class="py-2 px-2 text-center" style="vertical-align:middle; font-variant-numeric:tabular-nums;"><span dir="ltr" style="direction:ltr; unicode-bidi:isolate; display:inline-block;">${formatBillNumber(item.quantity)}</span></td>
                                            <td class="py-2 px-2 text-center" style="vertical-align:middle; font-variant-numeric:tabular-nums;"><span dir="ltr" style="direction:ltr; unicode-bidi:isolate; display:inline-block;">${formatBillUnitPrice(item.unitPrice, bill.unitSystem)}</span></td>
                                            <td class="py-2 px-2 text-center" style="vertical-align:middle;">${escapeHtml(item.category)}</td>
                                            <td class="py-2 px-2 text-center" style="vertical-align:middle;">${formatSizeBadge(item.size)}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>

                        <div class="border-t-2 pt-6" style="border-color: ${config.primary_color};">
                            <div class="flex justify-between items-center">
                                <span class="text-xl md:text-2xl font-bold">الإجمالي الكلي</span>
                                <span class="text-3xl md:text-4xl font-bold" style="color: ${config.accent_color};"><span dir="ltr" style="direction:ltr; unicode-bidi:isolate; display:inline-block;">${formatBillNumber(bill.billTotal)}</span> جنية</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>`;
    }

    window.billTemplateRegistry = window.billTemplateRegistry || {};
    window.billTemplateRegistry.fallback = {
        renderViewBill
    };
})();
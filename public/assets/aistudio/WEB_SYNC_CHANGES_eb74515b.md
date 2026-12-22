# Changes to Port to the Web Version (`WEB_SYNC_CHANGES.md`)

This guide lists every feature, UX improvement, export fix, and brand update currently in the **White Gold (الذهب الأبيض)** Android app that is **not** in the old web version yet—so you can apply the same updates cleanly to your website.

> **Important:** All bill-editor improvements below stay **strictly inside the editor UI**. The saved JSON / Firestore `Bill` format (`items: BillItem[]`) stays 100% unchanged and fully compatible between Android and Web.
>
> **Related Docs:** [User Guide (`README.md`)](./README.md) · [Technical Docs (`TECHNICAL.md`)](./TECHNICAL.md) · [Design System (`DESIGN.md`)](./DESIGN.md) · [Security Policy (`SECURITY.md`)](./SECURITY.md)

---

## Quick Checklist

- [ ] **Multi-model bill creation** (stop overwriting existing row prices on model switch)
- [ ] **Color-coded model section boxes** inside the bill editor only (+ custom rows box at bottom)
- [ ] **Reprice / change model** for a single section box or the whole bill (with match preview)
- [ ] **Smart sort for bill rows** (by model group → model column index → numeric size asc → custom at bottom)
- [ ] **Auto-centering horizontal size menu** in bill editor (smoothly scroll active size to center as it advances)
- [ ] **Bill PNG export fixes** (`"الكمية"` header, column widths, `"٢٠ ديسمبر"` date, LTR bidi fix, size tag vertical centering, full Arabic Cairo weights)
- [ ] **Pricing model preview/PNG empty row trimming** (omit completely empty rows anywhere in the table; keep Edit mode & Excel export intact)
- [ ] **Official White Gold logo palette + crisp stone borders & tinted inputs** (from `DESIGN.md`, keeping exports isolated)
- [ ] **UI-only Light / Dark / System mode** (local preference only, zero impact on exports or saved JSON)
- [ ] **Responsive button/chip wrapping & dark-mode filled button contrast** (min-height buttons, wrapping chip rows, deeper filled button backgrounds with `#FFFFFF` ink)
- [ ] **Compact list cards with conditional wrapping tags & 3-dot (`⋮`) overflow menu** (whole-card tap to view; remove inline eye/edit/delete icon rows)
- [ ] **5-tab bottom navigation with Settings gear in top header & bottom-left FABs** (keep bottom nav uncrowded; pin primary Add buttons at bottom-left in RTL with `96px` bottom scroll padding on Customers, Pricing, and Bills)
- [ ] **Global Arabic pluralization & 2-decimal currency formatting** (`1 فاتورة`, `فاتورتان`, `4 فواتير`, `17 فاتورة` and `50,847.00 ج.م`, UI-only; exports untouched)
- [ ] **Settings Hub with unified Costing & Production Profiles hub** (`ملفات التكلفة والإنتاج` showing both active Fabric & Sewing profiles and linking to each list + 3-step wizard, plus Appearance, Company Profile & Logo, PNG Quality, Model Export Colors, Account)
- [ ] **3-phase New Model creation wizard & drag-handle column ordering** (Basic Info → Size Range → Drag-handle `=` Column Manager + fixed `المقاس` reference row, defaulting `حماله` right next to `المقاس`, synced across Edit, Preview, PNG, and Excel)
- [ ] **Lazy-loaded archive** (load archived pricing models on demand only; keep Drive JSON unchanged)
- [ ] **Archived model compatibility** (`archived` + `isDeleted` sync rule)
- [ ] **Custom Google Drive File ID / Folder ID inputs** (optional, for reliable cross-device file matching)
- [ ] **Home Hero Exchange Rate Card + Table-Only 10-Day Summary** (Uncluttered `"لوحة التحكم"` header with no analysis chip, prominent hero rate, isolated LTR `1 دولار = 53.8743 ج.م` equation, daily change badge, last update, **no charts & no active profile bar on Home**, concise 2-line `"اضغط على أي يوم للتفاصيل"` hint, aligned 4-column `التاريخ` / `سعر الصرف` / `سعر الخام` / `السعر النهائي` table with `عرض السجل الكامل` link)
- [ ] **Dedicated 3-Year History Screens (Tables Only — 1Y/2Y/3Y Ranges + Daily / Weekly / Monthly / Yearly Averages + Sort Toggle)** (`ExchangeRateHistoryScreen` & `CostingHistoryScreen` backed by 1,095-day `Frankfurter v2` + recorded live closes, `سنة | سنتان | 3 سنوات` range chips, Saturday-start weekly rollups, Western-digit Gregorian Arabic months, yearly buckets, range-matched KPI tiles, live 3-provider comparison, period breakdown dialog, and interactive `الفترة` table header sort toggle switching newest-first `↓` default vs. oldest-first `↑` post-aggregation)
- [ ] **Arabic RTL / BiDi, Single-Line Badges & Tabular Numeric Hygiene** (Replace `"USD"` with `"دولار"`, Western digits `0–9`, `tnum`, Arabic RTL equation `1 دولار = 53.8743 ج.م` with `1 دولار` on right, clean `dir="ltr"` ellipsis-safe email on the Settings `الحساب` row with no mixed RTL suffix, `white-space: nowrap; flex-shrink: 0;` on all status badges/pills globally, tokenized `4 نقاط • من <span dir="ltr">2024-12-01</span>` metadata badges & full `YYYY-MM-DD` dates everywhere except compact `dd/MM` in 10-day Home rows, subtle header sync dot, muted gray Drive icon when `"غير متصل"`, no truncated tabs/chips)
- [ ] **Time-Based Effective-Date Profile Points (`effectivePoints`)** (Independent dated timelines on both Fabric & Sewing profiles, max 60 sorted ISO `yyyy-MM-dd` points, editable Point 0 seeded from `createdAt`, blank dashes `—` before both profiles are active, active-days-only partial-period averaging with `X/Y يوم محسوب` label, vertical timeline UI defaulting to **newest first (`الأحدث أولاً ↓`)** with a compact sort pill above unnumbered cards, date picker, `⋮` overflow menus on Fabric/Sewing/Timeline cards, and additive JSON sync)

---

## 1. Multi-Model Bill Creation (Stop Overwriting Existing Prices)

### Problem on Old Web / Previous Android
When building a bill with multiple pricing models (e.g., 12 rows from Model A, then going back to Step 2 to pick Model B), switching models either replaced prices on earlier rows or switched the bill's unit system silently.

### What to Implement on Web
1. **Keep existing rows intact on model switch:**
   - Changing `selectedModel` in Step 2 (or via a quick **"تغيير النموذج"** button in Step 4) must **never** reprice or erase already-added rows.
   - Show a yellow/gold info banner in Step 2 when `rows.length > 0`:
     > `"لديك X بند مضاف حالياً (وحدة الفاتورة). اختيار نموذج جديد سيضع بنوده في صندوق ملون منفصل دون تغيير أسعار البنود السابقة."`
2. **Keep a single consistent bill unit system when items already exist:**
   - When `rows.length === 0`, selecting a model sets `unitSystem = model.unitSystem` and proceeds to Step 3 (`selectUnit`).
   - When `rows.length > 0`, selecting a new model **keeps the bill's current `unitSystem`** and jumps directly to Step 4 (`items`). Prices of newly added rows from Model B are converted automatically using:
     ```js
     function convertModelUnitPrice(price, modelUnitSystem, invoiceUnitSystem) {
       if (modelUnitSystem === invoiceUnitSystem) return price;
       return modelUnitSystem === "package" ? price / 12 : price * 12;
     }
     ```
3. **If the user explicitly changes unit system in Step 3 (`selectUnit`) with existing rows:**
   - Do **not** look up prices from `selectedModel`.
   - Convert **non-custom** items mathematically so each row keeps its original model price and exact line total:
     - `package` → `piece`: `unitPrice = unitPrice / 12`, `quantity = quantity * 12`, `total = unitPrice * quantity`
     - `piece` → `package`: `unitPrice = unitPrice * 12`, `quantity = quantity / 12`, `total = unitPrice * quantity`
   - Leave custom/discount rows untouched.
4. **Guard Step 1 (`clientName`) "Next" button:**
   - Only apply the customer's default model/unit automatically when `rows.length === 0`, so going back to fix a client name never disturbs an in-progress multi-model bill.
5. **Primary model reference on save:**
   - Keep `bill.modelId` and `bill.modelName` pointing to a real model (the first non-custom model used in the bill) so existing sync and customer lookups stay compatible.
6. **Auto-centering horizontal size menu:**
   - When adding a model item automatically advances `selectedSize` to the next size (or when tapping a size chip), smoothly scroll the horizontal **size menu only** so the active size chip stays **centered** in the viewport (e.g., `scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" })`). Leave the category row untouched.

---

## 2. Editor-Only Color-Coded Model Section Boxes

### Behavior
Inside the **bill editor screen only** (never on the saved bill view or PNG/PDF exports):
- Wrap each model's rows in its own rounded, color-coded container box.
- Display in the box header:
  - Colored model badge (`modelName`)
  - Row count (`X بند`) and section subtotal (`X ج.م`)
  - Action button:
    - Single model in bill: **`تغيير نموذج الفاتورة`**
    - Multiple models in bill: **`تغيير نموذج القسم`**
  - Quick **`+ إضافة`** button (shown when there are multiple sections or when that section's model isn't currently active) to jump straight back to adding rows for that model.
- Group **custom products & discounts** in a neutral stone box at the **bottom** labeled **`بنود مخصصة وخصومات (X)`** (negative/discount rows highlighted in soft red `#FEF2F2` / `#DC2626`).
- On save, flatten all sections in smart-sorted order into the standard `bill.items` array—no extra editor metadata saved to Firestore or Drive JSON.

### Editor-Only Section Box Palette (Assign by Section Index)
Using index-based slots guarantees two versions of the same letter (e.g. `A_20-12` and `A_01-11`) still get visually distinct boxes:

| Slot | Container | Header Bg | Border | Accent / Badge Bg |
|---|---|---|---|---|
| 0 (Crimson) | `#FFFBF8` | `#FDECEC` | `#DF8B8E` | `#A6181E` |
| 1 (Emerald) | `#F5FAF7` | `#E1F3E8` | `#6AB389` | `#15803D` |
| 2 (Blue) | `#F4F8FE` | `#DDEAFE` | `#6DA0E1` | `#1D4ED8` |
| 3 (Gold) | `#FFFCF0` | `#FEF0BF` | `#E0B43E` | `#925E00` |
| 4 (Plum) | `#FAF5FF` | `#EDE0FC` | `#A782D6` | `#6D28D9` |

*(Cycle `sectionIndex % 5` if more than 5 models appear in one bill.)*

### Quick Multi-Model Bar Above the Boxes
- **`ترتيب ذكي`** button/chip to re-run smart sorting anytime.
- **`تغيير الكل`** button/chip (shown when `modelSections.length > 1`) to reprice **all** non-custom rows across the whole bill to one chosen model.

---

## 3. Reprice / Change Model Dialog (Section or Whole Bill)

Useful when a bill (or one section) was entered using the wrong pricing model—recalculates prices without deleting and re-adding rows.

### Requirements
1. **Scope:**
   - **Single-model bill:** updates all non-custom rows.
   - **Multi-model bill, section button:** updates **only** the rows inside that section.
   - **Multi-model bill, `تغيير الكل` button:** updates all non-custom rows.
2. **Candidate list:**
   - Show active models by default.
   - Include a toggle chip **`إظهار النماذج المؤرشفة`** (shows count `(X)` once loaded) that lazily loads archived models on demand—with inline loading and retry states—in case the user needs to switch to an archived version.
3. **Live match preview before confirming:**
   - For each target row, match by category name (exact first, then normalized Arabic key—see Section 4) and numeric size (`price > 0`).
   - Display:
     > `"سيتم إعادة تسعير X بند بنظام (دستة / قطعة)"`
     > If any rows don't match: `"• Y بند غير مطابق سيحتفظ بسعره السابق."`
   - Disable the **`إعادة التسعير`** button if `repricedCount === 0`.
4. **On confirm:**
   - Update `unitPrice` (converted from `newModel.unitSystem` to `bill.unitSystem`) and `total = unitPrice * quantity` for matched rows.
   - Unmatched rows **keep their previous price** so nothing is ever silently zeroed out.
   - Move the repriced rows under the new model's section metadata (if that model already has a box, they merge cleanly into one box!).
   - Re-run smart sort automatically.
   - If the whole bill or the active/primary model was replaced, update `primaryModel` / `selectedModel`.

---

## 4. Smart Sort for Bill Rows

Run smart sort automatically whenever a row is added, after repricing, when clicking **`ترتيب ذكي`**, and right before saving so saved bills & PNG/PDF exports come out cleanly ordered.

### Exact Sort Order
1. **Group non-custom rows by model section** (keep first-seen section order).
2. **Inside each model section:**
   - **Primary key:** category column position reading **right-to-left starting from the column next to `المقاس`** (`(categories.length - 1) - index`, so **حمالة / حماله** beside `المقاس` sorts first → نصف كم → كم → كلسون → شورت → سليب).
     - Fallback order if the model isn't found: `["حماله", "نصف كم", "كم", "كلسون", "شورت", "سليب"]` (ranked after matched model columns).
     - Unmatched custom category names sort last within that section.
   - **Secondary key:** category name (tie-breaker for identical fallback rank).
   - **Tertiary key:** numeric size **ascending** (`42 < 44 < 46 < ... < 56`; non-numeric sizes sort after numeric ones).
3. **Custom & discount rows always at the bottom** (preserving their order).

### Arabic Category Normalization Helper
So `"حمالة"` matches `"حماله"` and minor hamza/whitespace differences never break sorting or repricing:
```js
function normalizeArabicCategoryKey(raw) {
  return raw
    .trim()
    .replace(/\s+/g, " ")
    .replace(/ة/g, "ه")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي");
}
```

---

## 5. Bill PNG Export Refinements

Match these updates in the web bill PNG/PDF export renderer:

1. **Quantity column header:** Always display simply **`الكمية`** for **both** unit systems (`package` / dozen and `piece`). The adjacent price header (`سعر الدستة` / `سعر القطعة`) already identifies the unit.
2. **Table column widths (Left → Right in PNG layout):**
   - `المقاس`: `20%`
   - `الفئة`: `24%`
   - `سعر الدستة` / `سعر القطعة`: `20%` (fits cleanly on one line)
   - `الكمية`: `16%`
   - `الإجمالي`: `20%`
3. **Consistent Arabic Gregorian date format:** Always render day + Arabic month name with **Eastern Arabic digits** (e.g., **`٢٠ ديسمبر`**)—not slashes or Hijri:
   ```js
   new Intl.DateTimeFormat("ar-EG-u-ca-gregory-nu-arab", {
     day: "numeric",
     month: "long",
   }).format(new Date(billDateMillis));
   ```
4. **Fix RTL/LTR reversal on bill number & phone number:**
   - Wrap Latin/numeric identifiers in Unicode LTR isolates (`\u2066...\u2069` or `dir="ltr"` / `unicode-bidi: isolate`) so `INV-2026-101` never renders as `-INV` and `+201212813475` keeps the leading `+` on the left.
   - If a bill number contains `-` and is longer than 10 characters, split across two LTR-isolated lines right after the first `-`.
5. **Cairo Arabic font weights:** Make sure **all** static Arabic + Latin weights of `Cairo` (`400`, `600`, `700`, `800`) load cleanly in both the UI and canvas exports (no Latin-only subset fallback).
6. **Size tag vertical centering (bill PNG only):** Center the size tag (`S`–`5XL`) vertically with the numeric size (`cy`, no upward offset). Do **not** alter pricing model sheet exports.
7. **Pricing model sheet PNG export — Empty Row Trimming:** Before measuring column widths/canvas height and drawing a pricing model sheet (preview & PNG export **only**), omit all completely empty size rows anywhere in the table where no category has `price > 0` (fall back to the full sorted sizes list if every row is blank). Keep Edit mode, `.xlsx` export, Firestore records, and `white_gold_app_data.json` completely untouched.
8. **Pricing model creation wizard, column order (`حماله` beside `المقاس`), and drag-handle Column Manager:**
   - Replace the tall create-model popup with a **3-phase wizard** (1. Name & Unit → 2. Size Range + live preview → 3. Category Columns & Order).
   - Order default model categories left-to-right as `["سليب", "شورت", "كلسون", "كم", "نصف كم", "حماله"]` so `حماله` sits immediately adjacent to the fixed `المقاس` column on the far right across **Preview, PNG export, Excel (`.xlsx`) export, and Edit mode** (round-tripping identically on `.xlsx` import).
   - Provide a shared Column Manager in both Create Wizard Step 3 and Edit mode with a two-line drag handle (`=`) for press-and-drag reordering, a pinned non-draggable **`المقاس`** reference row, live header preview, rename, add, and delete (keeping prices keyed by stable column IDs in Edit mode).

---

## 6. Brand Visual System, Crisp Borders & Dark Mode (UI Only — Exports Isolated)

Apply the official White Gold logo palette documented in `DESIGN.md` to web UI screens (keep PNG/PDF/printing/Excel export themes separate and strictly light print-ready):

- **Light Mode (Warm Cotton & Balanced Crisp Stone Borders):**
  - Canvas `#F3EEE8`, cards/dialogs/nav `#FFFFFF` with soft `2.dp` shadow, nested fill `#EEE7DF`, unfocused input tint `#F8F4EF`
  - Borders: `#B8ACA2` cards/chips/nav dividers, `#8D8076` inputs & outlined buttons (WCAG ≥ 3:1), `#CBBFB4` row dividers
  - Brand: Crimson `#A6181E` (soft `#FDECEC`, border `#E8A4A7`), Gold `#D9A300` / `#FFD700` (soft `#FFF8DB`, border `#E6C547`, text `#6B4700`), Ink `#1B1B1D` / `#2B2425`
- **Dark Mode (Warm Espresso-Charcoal — UI Only):**
  - Canvas `#141211`, elevated cards/dialogs/nav `#211E1C` (subtle `1px`–`1dp` elevation), nested fill / focused dark input `#2C2825`, lifted unfocused input/search tint `#26221F`
  - Borders: faint `rgba(255,255,255,0.08)` (`0x14FFFFFF`) cards/inputs/nav dividers, `rgba(255,255,255,0.14)` (`0x24FFFFFF`) strong controls, `rgba(255,255,255,0.07)` (`0x12FFFFFF`) row dividers
  - Brand: Crimson `#E04F55` (soft `#3B1A1D`, border `#7A2B30`), Gold `#FFD700` (soft `#332912`, border `#7A5E14`, text `#FFE47A`), Primary text `#F5F0EB`
- **Theme Switcher:** Add a local-only **System / Light / Dark** selector (`تلقائي` / `فاتح` / `داكن`) in Settings (`localStorage` on web; DataStore on Android). Never sync it in `white_gold_app_data.json` and never let it alter exports.
- **Bills KPI card gradient:** Use fixed deep charcoal (`#342C28 → #1B1918`) so white numeric text stays legible in Dark Mode.
- **Semantic card text/icon accents:** Emerald `#15803D` / `#4ADE80`, Amber `#B45309` / `#FBBF24`, Danger `#DC2626` / `#F87171` (use bright dark-mode hues for text/icons/borders only).
- **Dark-mode filled button contrast:** Keep solid colored action buttons rich and WCAG-readable with `#FFFFFF` text/icons (`#C62828` primary crimson, `#15803D` emerald, `#B91C1C` danger, `#B45309` amber) instead of filling buttons with bright dark-mode accent tokens.
- **Responsive controls:** Use min-height buttons (`min-height: 48px`, never hard-clamped heights), allow compact Arabic button labels to wrap onto 2 centered lines, and let crowded header/chip rows wrap cleanly on narrow screens.
- **Global UI/UX Layout Polish (UI Only — Exports Untouched):**
  - **Compact tappable cards:** Whole card opens details (or activates Fabric/Sewing profiles; timeline inside `⋮`); remove inline eye/history/edit/delete icon rows and use a single `⋮` overflow menu button across list, **Fabric**, **Sewing**, and **Timeline** cards; tighten vertical padding (`8px` gap); place dynamic tags in a dedicated `flex-wrap` row directly under the title and enforce `white-space: nowrap; flex-shrink: 0;` on all badges, tags, and pills globally so none collapse vertically next to long titles.
  - **5-tab bottom navigation & unified Settings Hub:** Limit bottom nav to `الرئيسية`, `التسعير`, `الفواتير`, `العملاء`, `التخزين`, and open **الإعدادات** from a header gear button as a **Settings Hub** linking to a unified **`ملفات التكلفة والإنتاج`** screen (displaying active Fabric & Sewing profile summary cards with navigation links to each list + 3-step wizard), plus Appearance, Company Profile & Logo, PNG Quality, Model Export Colors, and Account (showing only the clean `dir="ltr"` email address with ellipsis overflow on the hub row, keeping 90-day session details inside Account Settings) with clean back navigation. On Storage, keep the Google Drive cloud icon muted gray (`#5D5250` / `#B8ADA5`) while `"غير متصل"` and green only when `"متصل"`.
  - **Bottom-left FABs in RTL:** Pin primary create buttons (`فاتورة جديدة`, `عميل جديد`, `نموذج جديد`) as floating action buttons at the bottom-left above the bottom nav bar, with `96px` bottom scroll padding across Customers, Pricing, and Bills so the last card clears the FAB cleanly.
  - **Arabic pluralization, `"دولار"` label, Western digits & BiDi hygiene (UI only):** Use proper Arabic plural forms (`0 -> "0 فواتير"`, `1 -> "1 فاتورة"`, `2 -> "فاتورتان"`, `3–10 -> "4 فواتير"`, `11–99 -> "17 فاتورة"`), replace `"USD"` with **`"دولار"`**, standardize **Western digits (`0–9`)**, apply **`font-variant-numeric: tabular-nums`**, keep the Dashboard equation in natural **Arabic RTL order** (`1 دولار = 53.8743 ج.م` with `1 دولار` on the right and only numbers wrapped in `dir="ltr"`), tokenize metadata pills (`4 نقاط • من <span dir="ltr">2024-12-01</span>`) and date ranges (`2024-12-01 ← الآن`), use full **`YYYY-MM-DD`** dates everywhere except compact **`dd/MM`** in 10-day Home rows, and format currency amounts with two decimals (`50,847.00 ج.م`) across UI screens only (exports untouched).
- **Replace legacy indigo/violet/cool-slate colors** (`#667EEA`, `#7C3AED`, `#EEF2FF`, `#F8FAFC`, `#F1F5F9`).

---

## 7. Data Compatibility & Sync Notes

1. **Archived pricing models (`archived` ↔ `isDeleted`):**
   - Treat a model version as archived when `Boolean(ver.archived || ver.isDeleted)`.
   - When exporting JSON, emit `"archived": model.archived`, and emit `"isDeleted": true` only when `model.archived === true`.
   - When resolving bill category/model fallbacks by name, prefer **active** models (`!archived`) first, then fall back to archived versions so historical bills linked to archived model versions still load cleanly.
2. **Drive JSON compatibility:**
   - The `white_gold_app_data.json` schema for `bills`, `customers`, `pricingModels`, and `settings` stays unchanged.
   - Multi-model editor state (`sourceModelId`, `sourceModelName`) is **editor-only**; only the flat sorted `bill.items` list is persisted.
3. **Optional custom Drive File ID / Folder ID settings:**
   - Android supports entering an explicit Google Drive File ID or Folder ID (parsed from raw IDs or full Drive URLs) and persists only those non-secret IDs. Adding the same setting on the web is optional and helps avoid creating duplicate `white_gold_app_data.json` files.
4. **Lazy-loading archived pricing models (client-side only, JSON unchanged):**
   - On normal startup, Android subscribes only to active models (`archived == false`), plus bills, customers, and settings.
   - Archived models (`archived == true`) are fetched on demand only when opening the Pricing **الأرشيف** tab, tapping **عرض الأرشيف** (or the Archived stat tile) in Storage, or toggling **إظهار النماذج المؤرشفة** in the bill reprice dialog.
   - Mutations (archive, restore, update, export metadata update, permanent delete) keep an already-loaded archive cache in sync, and Drive pull / JSON import refreshes the archive cache if it was already loaded.
   - **Export safety:** Pushing to Google Drive and exporting `white_gold_app_data.json` always fetch the full `pricingModels` collection first (including legacy docs without an `archived` field), so archived models are never accidentally dropped. The `white_gold_app_data.json` schema itself is completely unchanged.

---

## 8. Hero Exchange Rate, Table-Only 10-Day Summary, 3-Year History Screens & Unified Settings Profiles

### Overview & Streamlined Home UX
Added at the top of the Home Screen (`DashboardScreen`) above KPI cards and recent bills, backed per user in Cloud Firestore (`/users/{userId}/fabricProfiles`, `/sewingProfiles`, `/costingEntries`) and synced in `white_gold_app_data.json`:
- **Subtle Dashboard Header Sync Indicator (No Analysis Chip):** Render `"مزامنة سحابية نشطة"` (or `"وضع المعاينة المحلي"`) as a small green dot + muted caption tucked under `"لوحة التحكم"` rather than a competing pill button, and omit any top-bar analysis toggle chip so `"لوحة التحكم"` displays in full on narrow phones.
- **Prominent Hero Exchange Rate Card (`HeroExchangeRateCard`):** Large 2-decimal tabular spot rate (`53.87 ج.م`), Arabic RTL equation **`1 دولار = 53.8743 ج.م`** (`1 دولار` on the right, LTR-isolated number), 4-decimal daily change badge vs. yesterday, source indicator, last updated timestamp (`YYYY-MM-DD • HH:mm`), refresh icon, and tappable **`سجل 3 سنوات`** link opening the full-screen Exchange Rate History.
- **No Charts & No Active Profile Bar on Home:** All visual diagrams/charts (`الجدول / الرسم البياني` switcher, trend canvases, stage waterfall bars, sparklines) and the old active fabric/sewing bar have been **removed globally** — tables only everywhere.
- **Auto-Populated 4-Column 10-Day Summary Table (`ملخص آخر 10 أيام`):** Trailing **10 calendar days** of `USD → EGP` rates computed live using active Fabric/Sewing profiles (merged with per-day Firestore overrides), paired with a non-truncating **`اضغط على أي يوم للتفاصيل`** subtitle (`max-lines: 2`) beside **`عرض السجل الكامل`**, across aligned columns: compact `dd/MM` **`التاريخ`**, **`سعر الصرف`** (2 decimals), **`سعر الخام`**, and **`السعر النهائي`** (full history daily rows and detail dialogs use `YYYY-MM-DD`).
- **Dedicated 3-Year Full History Screens (`ExchangeRateHistoryScreen` & `CostingHistoryScreen`):**
  - Fetch and cache up to **1,095 days (3 years)** from `Frankfurter v2` merged with recorded live closes (bridging weekends/holidays; auto-upgrades smaller cached ranges while preserving live closes).
  - Range chips **`سنة | سنتان | 3 سنوات`** (default `3 سنوات`) filtering both KPI tiles and table rows dynamically.
  - Non-wrapping 4-tab **`يومي | أسبوعي | شهري | سنوي`** average filters (Saturday-start weeks, Gregorian Arabic months with Western digits `0–9`, yearly buckets).
  - **Chronological Table Header Sort (`الفترة`):** Clicking the `الفترة` column header on either history screen toggles row order between **`الأحدث أولاً` (`↓` default)** and **`الأقدم أولاً` (`↑`)** after aggregation so period deltas, `isCurrentPeriod`, and averages remain intact.
  - **Exchange Rate History:** Range-matched 4-decimal KPI tiles (`اليوم`, `المتوسط`, `الأعلى`, `الأدنى`), live 3-provider quote comparison (`مقارنة المصادر الحية الآن`) or offline preview notice, and aligned rate/delta table.
  - **Costing History:** Range-matched summary KPI tiles (including `عدد السنوات` in Yearly view), aligned 4-column table; Daily rows open **`CostingEntryDetailDialog`** (edit/delete override), Weekly/Monthly/Yearly rows open **`CostingPeriodDetailDialog`** (stage averages + min/max dollar range + manual override count).
- **Unified Settings Hub (`ملفات التكلفة والإنتاج` — `COSTING_PROFILES`):** Replace the two separate Hub rows with one combined row opening a screen displaying both active profile summary cards (**Active Fabric & Dyeing** and **Active Sewing & Finishing**), each navigating to its full list, newest-first vertical **Timeline** (`ProfileTimelineScreen` with a compact **`الأحدث أولاً` / `الأقدم أولاً`** sort pill above unnumbered cards and inline date ranges), and 3-step **Pipeline Wizard**:
  - **Fabric Factory Pipeline (`1. الخام → 2. الصباغة → 3. الإنهاء`):** Raw formula/direct input → weight loss % + dyeing cost/kg → finishing % + fixed EGP.
  - **Sewing Pipeline (`1. القص → 2. الخياطة → 3. التاجر`):** Template cutting % → workers/sewing/machines direct EGP/kg → trader margin (fixed EGP or %).

### Calculation Pipeline (`CostingCalculator`)
- **التاريخ (`dateLabel`):** Short date label (e.g., `21/12`).
- **سعر الصرف (`usdRateUsed`):** Historical daily `USD → EGP` rate for that calendar day (e.g., `53.8743`).
- **سعر القماش الخام (`rawFabricPrice`):** Driven by **Fabric Factory Profile** (`yarnPriceUsd * usdRate + weavingCostEgp` or direct EGP, e.g. `247.5`), linked to that day's `USD → EGP` exchange rate.
- **مرحلة الهالك والصباغة (`afterDyeingStage1Price`):** First Fabric dyeing sub-step: `applyPercentage(raw, weightLossPercent, lossCalcMode) + dyeingCostPerKg` (e.g., `247.5 → 292.5`).
- **بعد الصباغة والإنهاء (`afterDyeingPrice`):** Second Fabric dyeing/finishing sub-step: `applyPercentage(stage1, stageTwoPercent, stageTwoCalcMode) + stageTwoFixedEgp` (e.g., `292.5 → 313`).
- **بعد القص (`afterCuttingPrice`):** Controlled by **Sewing Profile** template cutting percentage (`applyPercentage(afterDyeing, cuttingLossPercent, cuttingCalcMode)`, e.g. `313 → 335`).
- **الجاهز / الخياطة (`finishedGarmentPrice`):** Controlled by **Sewing Profile** direct workers/sewing/machines addition (`afterCutting + sewingCostPerKg`, e.g. `335 + 100 = 435`).
- **السعر النهائي للتاجر (`traderSellingPrice`):** Controlled by **Sewing Profile** trader margin (`fixed` EGP or `percent`, e.g. `435 + 15 = 450`).

### Exchange Rate & JSON Sync Notes
- **Free Keyless USD/EGP Live Cross-Checking & 10-Day / 3-Year (1,095-Day) Historical APIs:**
  - Today's live rate & cross-check: `https://open.er-api.com/v6/latest/USD` (`rates.EGP`) primary, cross-checked against **Frankfurter v2** (`https://api.frankfurter.dev/v2/rates?base=USD&quotes=EGP`) and **`@fawazahmed0/currency-api@latest`** (`latest.currency-api.pages.dev` fallback), storing today's comparison quotes (`providerQuotes`) and locking each day's exact recorded live close (`isRecordedLive = true`).
  - Trailing 10-day & 3-year (1,095-day) historical dates (`YYYY-MM-DD`): resolved in priority order `recorded live close > Frankfurter v2 range (/v2/rates?base=USD&quotes=EGP&from=...&to=...) > @fawazahmed0/currency-api@{date} (10-day fallback) > cached / nearest neighbor`, scheduled daily at 07:00 AM via `WorkManager` plus on-demand 3-year sync when opening either history screen.
- **Additive `white_gold_app_data.json` collections & optional `effectivePoints`:** Exported items include `"type": "fabricProfile"`, `"type": "sewingProfile"`, and `"type": "costingEntry"` alongside existing `"pricingModel"`, `"bill"`, `"customer"`, and `"settings"` records so old parsers safely ignore unknown types while both platforms stay in sync. Both `fabricProfile` and `sewingProfile` may include an optional sorted `"effectivePoints"` array (max 60 items keyed by ISO `yyyy-MM-dd` `"effectiveDate"`, plus `"id"`, `"note"`, and snapshot parameters); older profiles missing `"effectivePoints"` default Point 0 to `createdAt`. Dates before either profile's Point 0 render `"—"` in costing columns (manual overrides still win), and partial rollups average active days only (`"X/Y يوم محسوب"`).

---

## 9. Android-Only Changes (No Web Update Needed)

For completeness, these additions are specific to the Android project and do **not** need to be ported to the website:
- `BuildConfig.DEBUG`-gated local preview mode (`DebugPreviewMode.kt`) for testing in resetting Android emulators without signing in (mirrors lazy archive loading, multi-point sample Fabric/Sewing timelines from `2024-12-01` to `2026-12-01`, 10-day Dec 2026 sample costing/USD records, and 1,095 deterministic anchored history points locally in memory with an explicit offline notice in `ExchangeRateHistoryScreen`).
- Explicit **90-day session persistence** (`SessionPreferences` DataStore + Credential Manager / Play Services `silentSignIn()` auto-login + Account Settings status/renew card).
- Adaptive Android launcher icon and legacy square/round mipmap icons generated from the **full official White Gold logo** (`ic_brand_logo.png` — cotton blossom + **الذهب الأبيض** + **White Gold** seamlessly centered on `#9A1312` crimson).
- Android platform hardening (`android:allowBackup="false"`, `FileProvider` scoped to `cache/exports/`, zero-permission `PickVisualMedia` picker).
- See `SECURITY.md` for full repository security documentation and pre-Play-Store release items.

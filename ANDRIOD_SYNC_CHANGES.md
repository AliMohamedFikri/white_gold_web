# Changes to Port to the Android Version (`ANDRIOD_SYNC_CHANGES.md`)

This guide documents every feature, data-schema update, navigation fix, filtering flow, auth/local-mode split, merge pipeline, and Brand Kit token implemented in the **White Gold (الذهب الأبيض)** Web app so you can mirror the exact same behavior inside your Android repository with **100% Firestore / JSON (`schemaVersion: 1`) compatibility**.

> **Compatibility Guarantee:** All new fields (`mid` and `mn` on compacted bill items) are **additive and optional**. Existing bills saved before this update continue to load seamlessly by falling back to the bill-level `mi`/`mn` (`billModelId` / `billModelName`), and canonical model keys stay in the `A_25-10_tag` format.

---

## Quick Parity Checklist

- [x] **Global Modal Hosting from Model View** (`تعديل متقدم`, Bulk Update, and Excel Import render above any active screen — never hidden inside the Pricing list screen)
- [x] **3-Field Auto Model Name Builder** (`A` = `"علبة 1"`, `B` = `"علبة 2"`, `C` = `"كيس 1"`, `D` = `"كيس 2"`, Date `DD-MM`, optional Tag) keeping canonical `A_25-10_tag` storage keys
- [x] **Date-Only Model Rename on Updates** (Advanced Price Update and Bulk Update keep Type & Tag locked/preserved and change **only** the `DD-MM` Date)
- [x] **Per-Item Multi-Model Bill Persistence** (store optional `mid` & `mn` on each non-custom bill item inside **one** bill + derive `usedModels` list while keeping primary `mi`/`mn`)
- [x] **Customer Detail Model Usage & Invoice Filter** (count multi-model bills toward **every** model they use, add `"عرض الفواتير (N)"` button on each model card, filter invoice table with active reset chip + smooth scroll, show all used-model badges on multi-model rows)
- [x] **Adaptive Dark / Light Modal Theme & Contrast** (elevated dark surfaces with `rgba(255, 255, 255, 0.08)` borders in dark mode, clean light surfaces in light mode, never mixing dark inputs inside white cards, crisp helper notes, step badges `1`/`2`, aligned padding)
- [x] **Landing → `الإدارة` → Auth / Local Mode Split** (Email/Password + Google Firebase Auth with live-only Firestore, completely separated from Local Mode with `schemaVersion: 1` JSON export/import and unsaved-changes guard)
- [x] **4 Primary Nav Tabs + Minimal Storage Inside Settings** (`الرئيسية`, `التسعير`, `الفواتير`, `العملاء`; Account Profile edit + password reset + minimal Storage & Backup inside Settings)
- [x] **GitHub-Style 4-Stage Non-Destructive Local → Account Merge Pipeline** (ID + natural-key conflict detection, Keep Account / Overwrite / Keep Both as Copy, zero cloud deletes, post-merge clear-vs-keep prompt)
- [x] **Unified 3-Layer Single / Bulk Price Update Pipeline** (header mode switch: Global rule only in Bulk, full cumulative rules in Single)
- [x] **Compact Segmented Pricing Model Styles Editor** (`A / B / C / D / افتراضي` tabs with live accent dots, paired picker + validated `#RRGGBB` hex input, larger export-isolated live preview)
- [x] **Brand Kit Token Parity** (Warm Cotton Light / Espresso-Charcoal Dark tokens, Crimson `#A6181E` / `#C62828`, Gold `#FFD700` / `#D9A300`, Cairo `400/600/700/800`)
- [x] **Grouped Hairline List Redesign** (Customers with `"ال"`-skipping neutral avatars, Invoices with customer-first Line 1 + `الأحدث`/`الأعلى` sort toggle, Pricing Models with `4px` theme accent bars & clean Arabic titles, max 1 tonal badge per row, `116px+` FAB clearance)
- [x] **Pointer Drag Handle (`=`) Column Manager & Emerald Timeline Highlight** (mouse/touch pointer capture strictly on handle, pinned `المقاس` anchor row, `dir="ltr"` preview strip, priced-column delete confirm, emerald active timeline highlight)
- [x] **Refreshed `Data/` Schema Docs** (`Data/DRIVE_JSON_SCHEMA.md` for JSON v1 & Local IndexedDB, `Data/FIRESTORE_SCHEMA.md` for live-only Firestore)

---

## 1. Global Modal Hosting (Fix "تعديل متقدم" from Model View)

### Problem
Triggering **"تعديل متقدم"** (`openAdjustModal(modelId)`) from inside the **Model View** screen set modal state to open, but the modal UI was only mounted inside the Pricing Models List screen — making it appear broken/invisible when opened from Model View.

### Android Implementation
1. Lift the **Advanced Price Update** dialog/bottom-sheet (and sibling dialogs such as **Bulk Price Update** and **Excel Import Review**) to the **root app scaffold / shared overlay host**, outside any screen-scoped `when (currentRoute)` branch.
2. When opening the dialog from `ViewModelScreen`:
   - Pass the active `modelId` (searching both active and all models).
   - Keep `ViewModelScreen` visible behind the translucent scrim without navigating back to the list screen.
   - On **Cancel / Dismiss**, close only the dialog and keep the user on `ViewModelScreen`.
   - On **Save**, create the new dated model version (leaving the original unchanged), close the dialog, and show a confirmation snackbar/toast with the formatted Arabic label.

---

## 2. 3-Field Auto Model Name Builder & `A–D` Arabic Labels

### Canonical Key & Arabic Label Mapping
Keep the stored key (`pricingModelName`) strictly in **`<Code>_<DD-MM>[_<Tag>]`** format for full backward compatibility with Firestore documents, `schemaVersion: 1` JSON backups, Excel sheet names, and historical bills. Display friendly Arabic labels everywhere in the UI:

| Stored Code | Arabic Display Label | Packaging Group | Light Badge | Dark Badge |
| :--- | :--- | :--- | :--- | :--- |
| `A` | **`علبة 1`** | `boxes` | Bg `#FEF3C7` / Text `#92400E` / Border `#FCD34D` | Bg `#3A2A0D` / Text `#FDE68A` / Border `#92660E` |
| `B` | **`علبة 2`** | `boxes` | Bg `#FFEDD5` / Text `#9A3412` / Border `#FDBA74` | Bg `#3B2110` / Text `#FDBA74` / Border `#9A4A18` |
| `C` | **`كيس 1`** | `bags` | Bg `#D1FAE5` / Text `#065F46` / Border `#6EE7B7` | Bg `#102B20` / Text `#6EE7B7` / Border `#1F6B4B` |
| `D` | **`كيس 2`** | `bags` | Bg `#DBEAFE` / Text `#1E40AF` / Border `#93C5FD` | Bg `#152542` / Text `#93C5FD` / Border `#2B4F8A` |
| Other | `تصنيف <X>` / `قياسي` | `standard` | Bg `#F1F5F9` / Text `#475569` / Border `#CBD5E1` | Bg `#2F2A27` / Text `#D6CBC2` / Border `rgba(255,255,255,0.14)` |

### Parsing & Composition Rules
Use this exact regex to parse any standard model key (supports both `-` and `/` in dates, optional underscore-separated tags):

```kotlin
// Matches e.g. "A_25-10", "C_25-10_حريمي", "C_25-10_ألوان_صيفي"
val STANDARD_MODEL_REGEX = Regex("""^([A-Za-z]+)_(\d{1,4}[-/]\d{1,2}(?:[-/]\d{2,4})?)(?:_(.*))?$""")
```

Normalization & composition rules:
1. **`normalizeDate(raw)`**: trim, replace `/` with `-`, remove whitespace, replace `_` with `-`.
2. **`normalizeTag(raw)`**: trim, replace runs of whitespace with `_`.
3. **`composeModelName(code, date, tag)`**:
   - Uppercase `code`.
   - If `date` is blank: `if (tag.isNotBlank()) "${code}_${tag}" else code`
   - Otherwise: `if (tag.isNotBlank()) "${code}_${date}_${tag}" else "${code}_${date}"`
4. **`formatModelArabicLabel(name)`**:
   - If standard: join `[packagingLabel, date, displayTag]` (replacing `_` with spaces inside `displayTag`, omitting empty tag) with `" • "`.
   - Example: `A_25-10_حريمي` → **`علبة 1 • 25-10 • حريمي`**
   - If non-standard/legacy: return `raw`.
5. **`buildDatedModelName(oldName, newDate)`**:
   - If standard: replace **only** the date segment while preserving `letter` and `description` (tag):
     - `A_25-10_حريمي` + `"19-12"` → `A_19-12_حريمي`
     - `C_25-10` + `"19-12"` → `C_19-12`
   - If non-standard/legacy: append `"_${cleanDate}"`.

### Where to Show the 3-Field Builder
- **Create New Model (Step 1)**: Dropdown for **1. النوع** (`علبة 1 (A)` .. `كيس 2 (D)`), LTR text/date input for **2. التاريخ (`DD-MM`)** defaulting to today's `dd-MM`, optional input for **3. الوسم** (e.g., `حريمي`, `ألوان`). Show live dual preview bar: Arabic label + LTR stored key. Validate that Date is non-empty before advancing.
- **Edit Model**: Pre-populate the 3 fields from the existing model key. For legacy non-standard names (like `"قائمة خاصة"`), show a manual text input with a button **`التحويل للنظام الثلاثي (النوع + التاريخ + الوسم)`** so nothing is ever lost; for standard names, include a subtle **`تعديل يدوي`** toggle.
- **Advanced Price Update (`تعديل الأسعار المتقدم`) — Date-Only Mode**:
  - Default new date to today (`dd-MM`).
  - Render **1. النوع** and **3. الوسم** as locked read-only pills/cards (`ثابت`).
  - Allow editing **only 2. التاريخ (`DD-MM`)**.
  - On Save: reject empty date, reject if `newName == oldModel.pricingModelName` (`يرجى تغيير التاريخ ليكون اسم النموذج الجديد مختلفاً عن الأصل`), and reject if an active model already uses `newName`.
- **Bulk Update (`تحديث الأسعار الجماعي`) — Date-Only Mode**:
  - Single **`التاريخ الجديد (DD-MM)`** input replaces **only** the date segment on every selected model while keeping each model's Type and Tag intact.
  - Update each row's target preview live (`oldKey ← newKey`) as the user types, showing the Arabic packaging badge beside each model key.
- **RTL Hygiene**: Always wrap stored keys (`A_25-10_tag`) and `DD-MM` dates in an isolated LTR container (`dir="ltr"` / `LayoutDirection.Ltr`) so underscores and dashes never reverse in Arabic RTL.

---

## 3. Multi-Model Bill Persistence (Single Bill, Per-Item Model Info)

### Problem
When a single invoice contained items from multiple pricing models (e.g., two `سليب` size `26` rows priced `169.00` and `195.00` from two different models), serialization dropped each row's source model and saved only one bill-level `mi`/`mn`. Reloading or re-editing merged all items under one model header and could overwrite prices.

### Compact JSON Schema Update (Additive & Backward-Compatible)
Keep the bill-level primary model fields (`mi`, `mn`) intact for backward compatibility with older readers, AND add optional `mid` and `mn` fields on every non-custom item in `bi` (`billItems`):

```json
{
  "type": "bill",
  "bn": "INV-1734873000000",
  "bd": "2026-12-22T12:00:00.000Z",
  "mi": "model_id_primary",
  "mn": "C_25-10_محمد_عويس",
  "bi": [
    { "n": "سليب", "c": 0, "s": 26, "q": 1, "p": 169.0, "mid": "model_id_1", "mn": "C_25-10" },
    { "n": "سليب", "c": 0, "s": 26, "q": 1, "p": 195.0, "mid": "model_id_2", "mn": "C_25-10_محمد_عويس" },
    { "n": "خصم - نقدي", "s": -1, "q": 1, "p": -20.0 }
  ],
  "bt": 344.0,
  "bc": "محل قطنيات",
  "unitSystem": "package",
  "displayUnitSystem": "package"
}
```

### Serialization & Hydration Rules
1. **Adding an item** (`addBillItem`): Always attach `sourceModelId` and `sourceModelName` from the currently active `selectedModel` for non-custom items (leave blank `""` for custom/discount rows).
2. **Compacting on save** (`compactBillItems`):
   - Resolve `catIndex` (`c`) against **that specific item's own model** (found by `sourceModelId`, then `sourceModelName`, then bill's `primaryModel`), NOT blindly against the bill's single primary model.
   - Emit optional `mid` (`itemModelId`) and `mn` (`itemModelName`) when non-empty.
   - Keep `mi` and `mn` on the bill object pointing to the first non-custom model used in the bill.
3. **Expanding on load** (`expandBillItems`):
   - For each non-custom item, restore:
     - `sourceModelId = item.mid ?: item.sourceModelId ?: bill.mi`
     - `sourceModelName = item.mn ?: item.sourceModelName ?: bill.mn`
   - Look up fallback category name using that row's own model if `item.n` is blank.
   - Custom rows (`c == null`) always keep `sourceModelId = ""`, `sourceModelName = ""`.
4. **Derived `usedModels` helper**:
   - Compute a deduplicated list of `{ id, name }` from all non-custom items in the bill (dedup key: `id:<id>` if ID exists, else `name:<name>`).
   - If the bill has zero non-custom items, fall back to the bill-level `mi`/`mn`.
5. **Re-editing a bill**:
   - Clone items preserving `sourceModelId` and `sourceModelName`.
   - Group editor section boxes by `item.sourceModelId ?: item.sourceModelName` so every model keeps its own distinct color-coded box even when category and size match across models.
6. **Editor section headers**:
   - Show the model key in LTR + its compact Arabic packaging badge (`علبة 1`, `علبة 2`, `كيس 1`, `كيس 2`).

---

## 4. Customer Detail Screen — Per-Model Bill Filtering & Multi-Model Counting

### Model Usage Aggregation (`getCustomerUsedModels`)
- Iterate over **every** model inside each bill's derived `usedModels` list (deduplicated per bill so a bill with 5 items from the same model only counts as `1` bill for that model, while a bill spanning `Model A` and `Model B` counts as `1` bill for **both** `Model A` and `Model B`).
- Update `lastUsedDate` across every model referenced by that bill.

### UI & Interaction
1. **Model Card Action Row (`النماذج المستخدمة (نشطة ومؤرشفة)`)**:
   - Show canonical key (`dir="ltr"`) + compact Arabic packaging badge (`علبة 1` / `علبة 2` / `كيس 1` / `كيس 2`).
   - Add a **`عرض الفواتير (N)`** button next to **`عرض النموذج`** (and **`تعيين كافتراضي`** when applicable).
   - Disable **`عرض الفواتير (0)`** when `billCount == 0`.
2. **Filter & Smooth Scroll**:
   - Track `customerBillModelFilter: { customerId, modelId, modelName }?` in screen state.
   - Clear filter when opening a different customer or navigating back to Customers list.
   - Clicking **`عرض الفواتير (N)`** sets the filter, highlights the active model card with a crimson border ring, and smoothly scrolls the viewport to the **Invoice History (`سجل الفواتير`)** section.
3. **Active Filter Banner Above Invoice Table**:
   - Display: `"الفواتير التي تستخدم النموذج:"` + Arabic label badge (`علبة 1 • 25-10`) + LTR canonical key + matched count badge + **`عرض كل الفواتير`** reset button.
   - Update header count pill to `"X / Total فاتورة"` while filtered.
4. **Invoice Table `النموذج` Column**:
   - Render badges for **all** models in `bill.usedModels` (not just the single primary model).
   - When `usedModels.size > 1`, highlight the model badges in crimson tint and append a gold badge **`متعدد (N)`**.

---

## 5. Adaptive Dark / Light Modal Theme & Contrast Rules

Never hardcode white modal panels, slate text, or pale green inline gradients—and never render dark inputs inside a white card. Bind every modal surface exclusively to theme tokens:

| Element | Light Mode | Dark Mode |
| :--- | :--- | :--- |
| Scrim / Overlay | `rgba(27, 27, 29, 0.48)` | `rgba(0, 0, 0, 0.68)` |
| Modal Panel Surface | `#FFFFFF` | `#211E1C` |
| Panel Border | `#8D8076` | `rgba(255, 255, 255, 0.14)` |
| Inner Section Card | `#EEE7DF` | `#2C2825` |
| Inner Card Border | `#B8ACA2` | `rgba(255, 255, 255, 0.08)` |
| Input / Select Fill | `#F8F4EF` | `#26221F` |
| Input / Select Border | `#8D8076` | `rgba(255, 255, 255, 0.14)` |
| Title & Model Key Text | `#1B1B1D` | `#F5F0EB` (`#FFFFFF` high-contrast) |
| Helper / Example Notes | `#5D5250` | `#B8ADA5` (crisp readable muted-light) |
| Close (`×`) Button | Bg `#EEE7DF` / Icon `#1B1B1D` | Bg `#2C2825` / Icon `#F5F0EB` (hover danger tint) |
| Save Section Card | Bg `#DCFCE7` / Border `#86EFAC` / Text `#166534` | Bg `#122B1B` / Border `#1F5C36` / Text `#86EFAC` |
| Changed Preview Cell | Bg `#FFF8DB` / Text `#6B4700` | Bg `#332912` / Text `#FFE47A` |
| Step Badge `1` | Indigo→Violet gradient (`#6366F1` → `#7C3AED`), white ink | Same |
| Step Badge `2` | Amber gradient (`#D97706` → `#B45309`), white ink | Same |

### Spacing & Polish Checks
- Minimum `42dp` height and consistent horizontal/vertical padding (`~9–13dp`) on all modal inputs, dropdowns, and primary action buttons (`إضافة للمعاينة`, `حفظ النموذج الجديد`).
- Ensure every modal's `إغلاق` / `×` icon uses `currentColor` matching the active theme.
- Keep print, PDF, PNG, and Excel export palettes strictly isolated from UI dark/light mode.

---

## 6. Verification Checklist for Android Repo

1. **Model View Navigation**: Open any active model → tap **`تعديل متقدم`** → verify the modal opens directly on top of Model View in both dark and light modes, and closing keeps you on Model View.
2. **3-Field Naming**: Create a model with `علبة 1`, `25-10`, `حريمي` → verify displayed label is `علبة 1 • 25-10 • حريمي` and saved JSON key is `A_25-10_حريمي`.
3. **Date-Only Updates**: Open Advanced Update and Bulk Update on `A_25-10_حريمي` → change date to `19-12` → verify new key is `A_19-12_حريمي` with Type & Tag unchanged.
4. **Multi-Model Save & Re-Edit**: Add `سليب` size `26` from two different models (different prices) into one bill → save → reopen for editing → verify two separate color-coded section boxes remain intact with exact per-item prices and `mid`/`mn` persisted in JSON.
5. **Cross-Client Sync**: Save a multi-model bill on Web → open on Android (and vice versa) → verify sections and prices match identically.
6. **Customer Model Filter**: Open a customer who has a multi-model bill → confirm **both** model cards increment their bill count → tap **`عرض الفواتير (N)`** → verify smooth scroll to the filtered table, active reset chip, and `متعدد (N)` badges on multi-model rows.
7. **Theme Audit**: Toggle Dark ↔ Light mode while inspecting Advanced Price Update, Bulk Update, and Excel Import modals → verify zero white-on-white text, zero dark-inputs-inside-white-cards, readable helper notes, and aligned step badges.

---

## 7. Cloud Firestore Direct Sync, BiDi Negative Discounts & Share Reliability

### Cloud Firestore Schema & Rules Parity
- **Project / Database:** `white-gold-494421` using named Firestore database `ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32`.
- **Owner-Scoped Collections (`/users/{uid}/...`):** `pricingModels`, `bills`, `customers`, `settings`, `fabricProfiles`, `sewingProfiles`, `costingEntries`.
- **Rules Invariants:** Web payloads normalize to match `firestore.rules` strictly (`exportFontSize` as string, integer `sizes`, `billTotal >= 0`, bounded strings/lists, no unallowlisted keys on `costingEntries`, server/clamped `createdAt`/`updatedAt <= request.time`).

### Negative Sign & BiDi Isolation in Arabic RTL Bills
- **Problem:** In RTL (`dir="rtl"`), negative discount prices/totals (e.g., `-250`) rendered visually as `250-` because `-` acted as a neutral BiDi character.
- **Fix (Parity Note):** Always render invoice numbers, prices, quantities, discounts, and totals inside an isolated LTR span (`dir="ltr"` + `unicode-bidi: isolate` / Compose `LayoutDirection.Ltr`) and normalize `-0` to `0`.

### Gesture-Safe PDF & PNG Delivery (Web)
- `shareBill()` checks cached `appState.currentBillPdfBlob` synchronously before yielding to async PDF generation and routes through `deliverPdfExport()`, matching `deliverPngExport()`.
- If delayed async export hits `NotAllowedError`, the file downloads automatically and `#wg-share-retry-bar` offers one-tap **"مشاركة الآن"** inside a fresh click gesture without logging uncaught share errors.

---

## 8. Auth & Entry Flow, Live-Only Cloud vs Local Mode, Navigation & Account Profile

### Entry Flow
- **Landing page button:** Labeled **`الإدارة`** → opens the unified **Auth & Mode** screen.
- **Login Mode (Firebase Auth + Live-Only Cloud Firestore):**
  - Supports **Email/Password Sign In**, **Create Account (Sign Up)**, **Forgot Password (`sendPasswordResetEmail`)**, and **Google Sign-In**.
  - On Web, Cloud Firestore uses **`memoryLocalCache()`** (strictly online-only — no IndexedDB offline cache). Show clear connectivity alerts when offline.
  - Handle unauthorized domains (`auth/unauthorized-domain`) with a user-friendly banner displaying the hostname and guidance to allowlist it in Firebase Console.
- **Local Mode (Isolated Local Database):**
  - Web uses a separate IndexedDB database (`white_gold_local_db`) — on Android, keep any local sandbox/offline import store strictly separated from authenticated Firestore state.
  - Three launch paths: **Resume local workspace**, **Seed Data (`بيانات تجريبية`)**, or **Upload JSON (`schemaVersion: 1`)**.
  - Wrap exported backups in the standardized envelope: `{ schemaVersion: 1, app: "white-gold", exportedAt, source, data: [...] }`. Validate `schemaVersion === 1` strictly on import.
  - Track `dirtySinceExport` and show an in-app confirmation modal offering **Export JSON** before replacing local data or leaving Local Mode.
  - **Google Drive backup is removed** from the active UI; both Local Mode and Login Mode use `schemaVersion: 1` JSON export inside **Settings → التخزين والنسخ الاحتياطي**.

### Primary Navigation & Minimal Storage
- Keep **4 primary tabs**: **`الرئيسية`**, **`التسعير`**, **`الفواتير`**, **`العملاء`**.
- Access **Settings** from the header icon (compact/mobile) or navigation rail footer (`>= 840dp`).
- Move minimal **Storage & Backup (`التخزين والنسخ الاحتياطي`)** inside **Settings**, showing workspace status, record counts, **Export JSON (`schemaVersion: 1`)**, **Upgrade / Move Local Data to Account**, **Clear Local Data**, and archived pricing models restore list.

### Account Profile (`Settings → الحساب`)
- Edit display name (`updateProfile`).
- Send password reset email (`sendPasswordResetEmail`) — display only for Email/Password accounts.
- Show auth provider label, 90-day session indicator/renewal, and sign out.

---

## 9. GitHub-Style 4-Stage Non-Destructive Local → Account Merge Pipeline

When a user signs into their account while local workspace records exist (or triggers **"نقل البيانات المحلية للحساب"** from Settings), run a safe 4-stage pipeline:

1. **Scanning:** Load local records and current account records from Firestore.
2. **Conflicts:** Detect collisions by both **record ID** and **natural keys** (model name, bill number, customer name). Wait for explicit user action per conflict:
   - **Keep account** (skip incoming local record)
   - **Overwrite with local** (replace account record)
   - **Keep both as copy** (insert local record under a new ID/key; disable **Copy** for singleton `settings`)
3. **Committing:** Execute approved creates/updates only — **strictly non-destructive (zero deletes of existing account records)**.
4. **Done:** Display summary counts and **ask the user** whether to **clear** or **keep** the local database copy.

---

## 10. Unified 3-Layer Single / Bulk Price Update Pipeline

Replace separate Single and Bulk adjustment modals with one shared root-hosted modal (`#wg-adjust-pipeline-host` on Web) with an RTL sliding **mode switch in the header**:

- **Single Mode (`نموذج واحد`):** Supports full cumulative rule stacking (global percentage increase/decrease **plus** category-specific / size-range fixed or percentage rules), live price diff preview, and date-only rename (Type & Tag locked). Saves as a new dated model leaving the original unchanged.
- **Bulk Mode (`تحديث جماعي`):** Restricts editing to the **global percentage rule only**, applies it across all selected active models, and previews every model's new `DD-MM` target key (`oldKey ← newKey`) live.

---

## 11. Compact Segmented Pricing Model Styles Editor

Instead of stacking all 5 model theme cards vertically in Settings (`ألوان تصدير نماذج التسعير`):

1. **Top Segmented Tab Bar:** 5 tabs (`A`, `B`, `C`, `D`, `افتراضي`), each displaying a live color dot bound to that theme's accent color.
2. **Single Active Editor:** Render only the selected theme below the tabs (desktop 2-column split: controls + preview; mobile stacked).
3. **6 Editable Color Fields:** `شريط العنوان` (`header`), `لون التمييز` (`accent`), `لون وسم المقاس` (`tagColor`), `صف فردي` (`row1`), `صف زوجي` (`row2`), `لون الأرقام` (`text`).
4. **Paired Picker + Validated Hex Input:** Show a native color swatch button beside an editable LTR `#RRGGBB` monospace input. Validate with `/^#[0-9A-F]{6}$/` (normalize uppercase, prepend `#` if omitted); flag invalid entries inline without overwriting the saved valid color.
5. **Larger Live Preview:** Render an export-isolated sample pricing table (always light/print styling regardless of app dark mode) that updates immediately on every edit.
6. **Actions:** Per-theme reset, reset-all action, and automatic save.

---

## 12. Brand Kit Parity Tokens (Web ↔ Android Compose)

Match the website's exact design system across Light and Dark modes (full Kotlin snippets live in the project `brand_kit.md`):

- **Identity:** White Gold · الذهب الأبيض (`assets/Logo white gold-Final-2.svg` inside a `#FFFFFF` tile with subtle gold ring `1.5dp` `#FFD700` at ~65% alpha).
- **Primary & Accent:**
  - Crimson: Light `#A6181E` / Dark `#E04F55` (solid primary button & FAB: Light `#A6181E`, Dark `#C62828` with `#FFFFFF` text)
  - Gold Heritage Accent: `#FFD700` / `#D9A300` (top `6dp` bar, active tint, logo ring)
- **Neutrals:**
  - Light (Warm Cotton): Bg `#F3EEE8`, Surface `#FFFFFF`, Variant `#EEE7DF`, Input `#F8F4EF`, Text `#1B1B1D` / `#5D5250`, Outline `#B8ACA2` / `#8D8076`
  - Dark (Espresso-Charcoal): Bg `#141211`, Surface `#211E1C`, Variant `#2C2825`, Input `#26221F`, Text `#F5F0EB` / `#B8ADA5`, Outline `rgba(255,255,255,0.08)` / `0.14`
- **Dark Mode Solid Button Rule:** Never put white text on pastel semantic fills (`#4ADE80`, `#FBBF24`, `#F87171`). Keep solid buttons deep (`#C62828`, `#15803D`, `#B45309`, `#B91C1C`).
- **Typography:** **Cairo** (`400`, `600`, `700`, `800`) with tabular numerals (`tnum`); monospace strictly for `#RRGGBB` hex inputs and technical IDs.
- **Radii:** Hero `22dp`, Card/Modal `18dp`, Compact/FAB `16dp`, Primary Button/Input/Track `14dp`, Icon Button `12dp`, Small Button/Active Tab `10dp`, Chips/Badges `999dp`.
- **Adaptive Breakpoint:** `< 840dp` Bottom Navigation Bar (`70dp`), `>= 840dp` Navigation Rail (`96dp` on start/right edge in RTL).

---

## 13. Reconciled UI Parity Updates (Grouped Lists, Pointer Drag, Emerald Timeline & `Data/` Docs)

- **Grouped Hairline Lists:** Customers (`العملاء`), Invoices (`الفواتير` with `الأحدث`/`الأعلى` sort toggle & customer-first Line 1), and Pricing Models (`إدارة الأسعار` with `4px` theme accent bars & clean Arabic titles) render inside single `18px` rounded surfaces with inset hairline dividers, max 1 borderless tonal badge per row, neutral `tabular-nums` totals, and `116px+` FAB clearance.
- **Pointer Drag-Handle Column Manager:** `44×44px` two-line `=` SVG handle (`touch-action: none`, `setPointerCapture`), clamped above the pinned crimson `المقاس` anchor row, `dir="ltr"` preview strip matching export order, blank/duplicate guards, and two-click confirm when deleting a priced column in Edit Mode.
- **Emerald Active Timeline Highlight:** Newest active point (`الأحدث • نشط`) renders with emerald dot/border/badge tokens (`--wg-emerald` / `--wg-success-*`) across Light and Dark themes.
- **Canonical Schema Documentation:** Updated `Data/DRIVE_JSON_SCHEMA.md` (JSON `schemaVersion: 1` envelope + isolated `white_gold_local_db` IndexedDB) and `Data/FIRESTORE_SCHEMA.md` (live-only `memoryLocalCache()` Firestore + `firestore.rules` invariants).


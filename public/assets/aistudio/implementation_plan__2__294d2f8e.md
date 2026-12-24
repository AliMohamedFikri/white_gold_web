# Android List Screens Audit & Redesign Plan

Audit and redesign the **Customers (`العملاء`)**, **Invoices (`الفواتير`)**, and **Pricing Models (`إدارة الأسعار`)** Jetpack Compose list screens to eliminate badge overload, reduce dark/light container noise, fix dark-mode avatar contrast, guarantee full FAB scroll clearance, and stay resilient down to `320dp` (and `280dp` smoke-test safe) in RTL Arabic under Android Simple Mode (`1.25x` font-scale cap retained + flexible wrapping). Business logic, invoice calculations, pricing-model versioning, Firestore/SQLite schemas, and decoupled PDF/Excel exports remain completely untouched.

## User Review & Critical Decisions

> [!IMPORTANT] All three architectural and visual decisions below are confirmed and govern Deliverable 2 (implementation).

- **Confirmed Decision 1 (Simple Mode Scaling):** **Keep the `1.25x` `fontScale` cap** in the app theme and fix all row wrapping, weights, and dynamic heights so no text clips, overlaps, or stacks glyphs vertically on `320dp`–`412dp` phones or under Display Zoom (and remains crash-/overflow-safe at `280dp` and higher scales).
- **Confirmed Decision 2 (List Container Style):** Use a **grouped card surface with subtle hairline dividers** (one softly bordered rounded surface container wrapping all list items with inset `HorizontalDivider`s between rows) instead of heavy individually bordered stacked cards.
- **Confirmed Decision 3 (Line-2 Metadata & Badges):** Use **pure dot-separated (`•`) muted metadata text** with **at most 1 subtle semantic badge per row** only when carrying genuine state/category meaning (no duplicate raw coded keys, no stacked 2–4 bordered pill clusters).

## 1. Current-State Visual Audit (From Screenshots & Compose Inspection)

- **Stack Verified:** Kotlin + Jetpack Compose + Material 3, `android:supportsRtl="true"`, `LayoutDirection.Rtl`, bundled `CairoFontFamily` with `fontFeatureSettings = "tnum"` on typography styles. Export renderers are decoupled from UI theme, density, and `fontScale`.
- **Customers (`العملاء`):**
  - *Badge Overload:* Rows with a default model stack up to **4 bordered pills** (`مكيس` + `مكيس (25 أكتوبر)` + truncated raw key `محمد_عوي..._25-10_C` + orphan wrapped `دستة` pill), duplicating the same packaging/name data twice.
  - *Dark-Mode Contrast Defect:* Initial avatar renders dark crimson text on dark maroon (`#3B1A1D`) background with low legibility, and bare `"ال"` prefix names show `"ا"` instead of a meaningful initial.
  - *Color Noise:* Bright crimson invoice count (`4 فواتير`) and neon emerald total (`50,847.00 ج.م`) compete with the customer title on every neutral row.
  - *Container Noise & FAB Overlap:* Individual bordered cards create heavy horizontal striping, and `bottom = 96.dp` leaves the final row (`مينا ظريف`) partially covered by the `عميل جديد +` extended FAB on tall/zoomed text.
- **Invoices (`الفواتير`):**
  - *Title Hierarchy Inversion:* Raw timestamp IDs (`INV-1797691941322`) dominate Line 1 in bold white while the human-readable customer name (`أ/ محل قطنيات`) is demoted below in bright crimson.
  - *Color & Badge Overload:* Every row combines 5 competing colors (crimson client, green total, blue/green packaging pill, crimson unit pill, gray raw-code box `D_15-5`, plus optional gold `متعدد` badge).
  - *FAB Overlap:* `فاتورة جديدة +` partially covers the last invoice row when scrolled.
- **Pricing Models (`إدارة الأسعار`):**
  - *Visual Clutter:* Individual bordered cards + **stacked 2-pill column** (`معلب`/`مكيس` above `دستة`) compete visually with the vertical accent bar and clean `Name (Date)` title.
  - *Container Weight & Action Row:* Outlined top action buttons and the `PNG 5x` chip rely heavily on saturated crimson; `نموذج جديد +` FAB sits too close to the last row (`الوان. (25 أكتوبر)`).

## 2. Component-Level Redesign Specification

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Grouped List Surface (rounded 18.dp, soft 1.dp outline, low elevation)  │
│ ┌─────────────────────────────────────────────────────────────────────┐ │
│ │ [Anchor]  Line 1: Primary Title (weight 1f, 1–2 lines)   Total  [⋮] │ │
│ │           Line 2: muted metadata • separated • cleanly   [1 badge?] │ │
│ ├─────────────────────────────────────────────────────────────────────┤ │  ← subtle inset hairline divider
│ │ [Anchor]  Line 1: Primary Title (weight 1f, 1–2 lines)   Total  [⋮] │ │
│ │           Line 2: muted metadata • separated • cleanly              │ │
│ └─────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────┘
        ↑  contentPadding.bottom >= 112.dp + WindowInsets.navigationBars
                         [  + Primary Extended FAB  ]
```

### A. Customers Row (`العملاء`)
- **Visual Anchor (RTL Start):** `40.dp` circular soft avatar using a **high-contrast neutral-warm / tinted pair** (e.g., light warm cream/stone fill with crisp ink letter in light mode; lifted warm charcoal `#3A3330` fill with `#F5F0EB` primary text in dark mode — AA+ contrast). Derive initial cleanly after skipping Arabic `"ال"` prefix when longer than 2 chars (fallback to first letter or `"ع"`).
- **Line 1:** Customer name (`titleSmall`, `WgTextPrimary`, `FontWeight.Bold`, `weight(1f)`, `maxLines = 2`, ellipsis) + tabular total (`titleSmall`, `tnum`, neutral `WgTextPrimary` when `> 0`, hidden when `0`, `maxLines = 1`, `softWrap = false`) + `CardOverflowMenuButton` (`48.dp` min target).
- **Line 2:** Pure dot-separated muted metadata (`bodySmall`, `WgTextSecondary`, `maxLines = 2`, ellipsis): `{count} • {phone (LTR-isolated)} • {clean default model}` — omits raw coded keys (`C_25-10`, `محمد_عوي...`), removes duplicate packaging/name pills, and shows **at most 1 subtle tonal badge** (`دستة` / `قطعة`) *only* when a default unit override is set.
- **On Narrow Widths (`< 360dp`):** Total drops gracefully onto its own compact sub-line or stays aligned without squeezing the Arabic customer name below readable width; zero fixed heights.

### B. Invoices Row (`الفواتير`)
- **Visual Anchor:** None required (clean aligned start edge matching grouped list rhythm; keeps maximum horizontal room for Arabic customer name + short ref on `320dp`).
- **Line 1:** **Customer name** as primary title (`أ/ محل قطنيات` or `"بدون عميل"`, `titleSmall`, `WgTextPrimary`, `FontWeight.Bold`, `weight(1f)`, `maxLines = 2`, ellipsis) + **tabular total** (`titleSmall`, `tnum`, `WgTextPrimary`, `FontWeight.ExtraBold`, `maxLines = 1`, `softWrap = false`) + `CardOverflowMenuButton` (`48.dp` min target).
- **Line 2:** Pure dot-separated muted metadata (`bodySmall`, `WgTextSecondary`, `FlowRow`-safe / wrapping cleanly up to 2 lines): `{Arabic date} • {short invoice ref, e.g. last 6 digits or LTR-isolated ref} • {unit: دستة/قطعة} • {clean model name}` (no raw coded keys like `D_15-5` or redundant bordered pills).
- **Optional Single State Badge (max 1):** Subtle tonal gold pill **`متعدد (n)`** *only* when `usedModels.size > 1`; single-model invoices render **zero bordered pills**.

### C. Pricing Models Row (`إدارة الأسعار`)
- **Visual Anchor (RTL Start):** Thin vertical rounded accent bar (`4.dp` wide, `fillMaxHeight()` or `heightIn(min = 32.dp)` matching content naturally — never fixed to clip multi-line text) using the model's existing style theme accent color.
- **Line 1:** Clean model name with Arabic-order date (`info.nameWithDate(isolateDate = true)`, `titleSmall`, `WgTextPrimary`, `FontWeight.Bold`, `weight(1f)`, `maxLines = 2`, ellipsis) + `CardOverflowMenuButton` (`48.dp` min target).
- **Line 2:** Pure dot-separated muted metadata (`bodySmall`, `WgTextSecondary`, `maxLines = 2`, ellipsis): `{categories count} • {sizes count} • {unit: دستة/قطعة}` + **at most 1 subtle badge** (`معلب` / `مكيس`, unnumbered, soft tonal fill without harsh border) at the end of Line 2 when packaging is explicit.
- **Header & Controls Restraint:** Keep `PNG 5x` chip subtle neutral tonal fill (avoid bright red-on-maroon), keep `استيراد Excel` and `تحديث جماعي` crisp neutral-outlined `48.dp` buttons, and keep tab indicator/labels restrained.

### D. Shared Surface, Insets & Simple Mode Resilience
- **Grouped Surface Container:** One rounded `Surface` (`RoundedCornerShape(18.dp)`, `WgSurface`, subtle `1.dp` `WgOutline`, minimal shadow/tonal lift) wrapping the visible list rows with inset `HorizontalDivider` (`color = WgOutlineVariant`, `thickness = 0.8.dp`). Keeps `LazyColumn` smooth with rounded top/bottom item clipping (`RoundedCornerShape` per row position: first / middle / last / single) so long lists stay virtualized and never wrap everything inside a non-lazy `Column`!
- **Color Restraint:** Neutral rows use `WgTextPrimary` for titles and totals and `WgTextSecondary` for dot metadata. Reserve `WgCrimson` strictly for primary CTAs, active tab indicator, destructive confirm actions, and FAB; reserve `WgEmerald` for true positive/success states (live sync, savings, active); reserve `WgGold` for multi-model/warning highlights.
- **FAB Scroll Clearance:** Update `LazyColumn` `contentPadding.bottom` on all 3 screens to **`116.dp`** (plus `WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()` so gesture and 3-button bars + `1.25x` Extended FAB height never obscure the final row). Ensure every interactive row, overflow button, tab, search clear button, and filter chip retains **`48.dp` min touch target**.
- **Anti-Overflow / Anti-Stacking:** Every primary title column uses `Modifier.weight(1f)` with implicit `minWidth = 0.dp` (no fixed widths on text). Replace brittle side-by-side multi-badge rows with `FlowRow` (for any optional single badge + wrapping metadata) and enforce `maxLines = 2` + `TextOverflow.Ellipsis` on titles and `softWrap = false` only on compact tabular totals and single-word badges.

## 3. Cross-Repo Parity Notes (Web Repo Sync)

Sync the following design tokens and string keys back to the Web repo's `tokens.json` / i18n dictionary so Android and Web stay visually identical:

### Token Deltas (`tokens.json`)
- `color.list.groupedSurface` → Light: `#FFFFFF` / Dark: `#211E1C` (maps to `WgSurface`)
- `color.list.rowDivider` → Light: `#CBBFB4` (0.6α) / Dark: `#FFFFFF` (0.08α) (maps to `WgOutlineVariant`)
- `color.list.rowTitle` → Light: `#1B1B1D` / Dark: `#F5F0EB` (`WgTextPrimary`)
- `color.list.rowMeta` → Light: `#5D5250` / Dark: `#B8ADA5` (`WgTextSecondary`)
- `color.list.rowTotal` → Light: `#1B1B1D` / Dark: `#F5F0EB` (neutral tabular total instead of neon green)
- `color.avatar.softBg` → Light: `#EEE7DF` / Dark: `#38322E` (fixes dark-mode maroon-on-maroon contrast)
- `color.avatar.onSoft` → Light: `#1B1B1D` / Dark: `#F5F0EB`
- `color.badge.subtleBorder` → `transparent` (tonal borderless single badge; border reserved only for warning/destructive states)
- `spacing.list.fabBottomClearance` → `116px` (`116.dp` + safe-area bottom inset)
- `radius.list.groupCard` → `18px` (`18.dp`)
- `typography.numericFeature` → `"tnum"` (tabular figures on totals, counts, dates)

### String-Key Deltas (Android `strings.xml` ↔ Web i18n)
- `customers_title`, `customers_search_hint`, `customers_new_fab`, `customers_empty_title`, `customers_empty_body`, `customer_no_bills`
- `invoices_title`, `invoices_search_hint`, `invoices_new_fab`, `invoices_sort_newest`, `invoices_sort_highest`, `invoice_no_client`, `invoice_multi_model_badge` (`متعدد (%1$d)`)
- `pricing_title`, `pricing_search_hint`, `pricing_new_fab`, `pricing_tab_active`, `pricing_tab_archived`, `pricing_action_import_excel`, `pricing_action_bulk_adjust`
- `list_meta_separator` (`" • "`)
- `a11y_more_options_customer`, `a11y_more_options_invoice`, `a11y_more_options_model`

## 4. Implementation Strategy (Deliverable 2 — After Approval)

1. Add reusable grouped-row theme/color helpers (high-contrast neutral avatar pair, subtle divider, row corner rounding helper) and list string resources — keeping `Theme.kt`'s `1.25f` `fontScale` cap and all export renderers untouched.
2. Add a clean shared `WgGroupedListRow` / `WgSubtleToneBadge` composable helper and short invoice-reference display helper (pure UI display, zero model mutation).
3. Redesign **Customers**, **Invoices**, and **Pricing Models** `LazyColumn` items to virtualized grouped cards with 2-line hierarchy, `tnum` totals, restrained neutral colors, max 1 tonal badge per row, `FlowRow`-safe wrapping, and `116.dp` + navigation-bar FAB bottom clearance.
4. Keep all existing `testTag` identifiers, click/long-click handlers, search filtering, sorting, archive loading, delete dialogs, and overflow menus working identically.
5. Verify clean compilation (`compile_applet`).

## 5. Android QA Verification Checklist (Deliverable 3)

- [ ] **Widths:** Verify zero horizontal overflow, zero clipping, and clean Arabic wrapping at `280dp` (smoke test), `320dp` (minimum supported phone), `360dp`, and `412dp`.
- [ ] **Font Scale & Simple Mode:** Verify at `1.0f`, `1.25f` (active app cap), and verify OS Display Zoom + `1.5f`/`2.0f` settings behave cleanly with no glyph stacking or clipped rows.
- [ ] **Light & Dark Theme Contrast:** Verify avatar initial legibility (`#F5F0EB` on `#38322E` dark; `#1B1B1D` on `#EEE7DF` light), muted `•` metadata readability, and hairline divider visibility in both themes.
- [ ] **RTL Arabic & BiDi:** Confirm `LayoutDirection.Rtl`, phone numbers / invoice refs / Arabic-order dates stay properly isolated, and overflow menus (`⋮`) sit neatly at the RTL end edge.
- [ ] **FAB Clearance:** Scroll to the very bottom of Customers, Invoices, and Pricing Models and confirm the final row (both Line 1 and Line 2 + `⋮`) clears the Extended FAB and gesture/3-button nav bar completely.
- [ ] **Touch Targets & Accessibility:** Confirm all rows, overflow buttons, search clear icons, filter chips, tabs, header chips, and FABs maintain `>= 48.dp` interactive height/width with descriptive `contentDescription`s.
- [ ] **Zero Regressions on Exports & Data:** Verify PDF/PNG/Excel exports, invoice math, and pricing versioning are unaffected.

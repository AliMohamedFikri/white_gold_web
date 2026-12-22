# White Gold (الذهب الأبيض) — Design System

> Brand identity & Jetpack Compose Material 3 guidelines derived directly from the official White Gold logo (`assets/Logo white gold-Final-2.svg` / `app/src/main/res/drawable/ic_brand_logo.png`).
>
> **Related Docs:** [User Guide (`README.md`)](./README.md) · [Technical Docs (`TECHNICAL.md`)](./TECHNICAL.md) · [Security Policy (`SECURITY.md`)](./SECURITY.md) · [Web Sync Guide (`WEB_SYNC_CHANGES.md`)](./WEB_SYNC_CHANGES.md)

---

## 1. Brand Essence & Visual Direction

**Theme:** *Heritage Egyptian Cotton Craftsmanship*

The official White Gold mark pairs four unmistakable visual elements:
1. **Rich Radial Crimson Card** (`#C81E25` → `#A6181E` → `#760003`) — warmth, heritage, confidence, and factory pride.
2. **Luminous Gold Square** (`#FFD700`) — quality, prestige, and "gold" standard textiles.
3. **Pure White Cotton Blossom** (`#FFFFFF`) — cleanliness, purity, and breathable cotton craft.
4. **Crisp Ink Charcoal Calyx & Wordmark** (`#1B1B1D`) — precision, legibility, and industrial authority.

The app interface mirrors that exact hierarchy across **Light** and **Dark** (UI-only) modes:
- **Light Mode:** A calm **Warm Cotton Ivory** canvas (`#F3EEE8`), pure cotton white cards (`#FFFFFF`), subtle tinted inputs (`#F8F4EF`), soft `2.dp` card shadows, and balanced **Crisp Stone** borders (`#B8ACA2` cards / `#8D8076` controls / `#CBBFB4` dividers).
- **Dark Mode:** A warm **Espresso-Charcoal** canvas (`#141211`), subtly elevated charcoal cards (`#211E1C`, nested `#2C2825`), lifted tinted inputs (`#26221F`), soft `1.dp` card elevation, and faint hairline borders (`rgba(255,255,255,0.08)` cards/inputs, `rgba(255,255,255,0.14)` strong controls, `rgba(255,255,255,0.07)` dividers).
- **Heritage Crimson** (`#A6181E` light / `#E04F55` dark) reserved for primary actions, active navigation states, brand headers, and key interactive emphasis.
- **Ink Charcoal** (`#1B1B1D` / `#2B2425` light, `#F5F0EB` / `#342C28` dark) for authoritative headings, secondary action buttons, and high-contrast balance against crimson cards.
- **Luminous Gold** (`#FFD700` on crimson/dark, `#D9A300` / `#FFF8DB` / `#6B4700` on light surfaces) as the signature highlight accent for badges, key icons, top accent stripes, and active filter highlights.

---

## 2. Export Isolation Contract (CRITICAL)

This design system—and the **Light / Dark / System** appearance setting (`AppThemeMode`)—governs **in-app Jetpack Compose UI screens only** via `LocalWgColors`.
`export/`, `data/`, and `auth/` **never** import UI theme tokens. It **MUST NOT** alter:
- Bill PNG / PDF rendering & printing (`ExportRenderer.kt` — preserves exact website PNG parity)
- Pricing Model PNG export themes (`ModelThemeColors`)
- Excel export styling (`XlsxCodec.kt`)
- Saved Firestore / Google Drive JSON schemas

---

## 3. Color System

### 3.1 Brand Core (Reactive `LocalWgColors`)

| Token | Light Hex | Dark Hex | Role |
|---|---|---|---|
| `WgCrimson` | `#A6181E` | `#E04F55` | Primary brand crimson (buttons, active tab, links, headers) |
| `WgCrimsonBright` | `#C81E25` | `#EC656A` | Radiant gradient start (Auth background, hero stat cards) |
| `WgCrimsonDeep` | `#760003` | `#8F1B20` | Gradient end / pressed depth |
| `WgCrimsonSoft` | `#FDECEC` | `#3B1A1D` | Primary container, active nav pill, selected item/chip tint |
| `WgCrimsonBorder` | `#E8A4A7` | `#7A2B30` | Highlighted card outlines (e.g., Quick Create Bill card) |
| `WgGoldBright` | `#FFD700` | `#FFD700` | Exact SVG gold square fill (icon tint & strokes on crimson/dark) |
| `WgGold` | `#D9A300` | `#FFD700` | Metallic gold accent (icons, borders, decorative bars) |
| `WgGoldSoft` | `#FFF8DB` | `#332912` | Warm gold badge/chip/banner container (`secondaryContainer`) |
| `WgGoldBorder` | `#E6C547` | `#7A5E14` | Gold card/badge outline |
| `WgGoldText` | `#6B4700` | `#FFE47A` | Text/icon on `WgGoldSoft` (`onSecondaryContainer`) |
| `WgInk` | `#1B1B1D` | `#F5F0EB` | High-contrast ink token (light text in Dark Mode) |
| `WgInkSurface` | `#2B2425` | `#342C28` | Warm dark surface for secondary buttons & dark chips |

### 3.2 Warm Cotton Neutrals & Crisp Stone Borders

| Token | Light Hex | Dark Hex | Role |
|---|---|---|---|
| `WgBackground` | `#F3EEE8` | `#141211` | App canvas (stronger card separation) |
| `WgSurface` | `#FFFFFF` | `#211E1C` | Primary elevated cards, dialogs, nav bar & rail |
| `WgSurfaceVariant` | `#EEE7DF` | `#2C2825` | Nested fills, info strips, inactive badges, focused dark inputs |
| `WgInputFill` | `#F8F4EF` | `#26221F` | Lifted subtle fill tint for unfocused outlined text inputs & search bars |
| `WgOutline` | `#B8ACA2` | `rgba(255,255,255,0.08)` (`0x14FFFFFF`) | Crisp stone border (Light) / faint translucent border (Dark) for cards, inputs & nav dividers |
| `WgOutlineStrong` | `#8D8076` | `rgba(255,255,255,0.14)` (`0x24FFFFFF`) | Stronger border for outlined controls & focused separation |
| `WgOutlineVariant` | `#CBBFB4` | `rgba(255,255,255,0.07)` (`0x12FFFFFF`) | Hairline row dividers |
| `WgTextPrimary` | `#1B1B1D` | `#F5F0EB` | Primary readable text |
| `WgTextSecondary` | `#5D5250` | `#B8ADA5` | Supporting labels, dates, hints |

### 3.3 Semantic Status Colors

| Token | Light / Dark Hex | Soft Bg (L / D) | Border (L / D) | Role |
|---|---|---|---|---|
| `WgEmerald` | `#15803D` / `#4ADE80` | `#DCFCE7` / `#122B1B` (`WgSuccessBg`) | `#86EFAC` / `#1F5C36` (`WgSuccessBorder`) | Positive totals, cloud sync active, restore actions |
| `WgAmber` | `#B45309` / `#FBBF24` | `#FFF8DB` / `#332912` (`WgGoldSoft`) | `#E6C547` / `#7A5E14` (`WgGoldBorder`) | Archived models, warnings, storage tags |
| `WgDanger` | `#DC2626` / `#F87171` | `#FEF2F2` / `#351818` (`WgDangerSoft`) | `#F5A9A9` / `#7F2929` (`WgDangerBorder`) | Destructive deletes, auth errors, negative bill rows |

### 3.4 Appearance Modes (`AppThemeMode`)
- Stored locally via Jetpack DataStore (`ThemePreferences`, `white_gold_theme_prefs`, key `app_theme_mode`).
- Modes: `SYSTEM` (**تلقائي**, default), `LIGHT` (**فاتح**), and `DARK` (**داكن**).
- Switchable in **Settings → مظهر التطبيق**, updating system status/navigation bar icon contrast via `WindowCompat.getInsetsController`.

> **Rule:** Never use legacy indigo (`#667EEA`), violet (`#7C3AED`), or cool slate (`#EEF2FF`, `#F8FAFC`, `#F1F5F9`) in in-app screens, and never hardcode `Color.White` for card or dialog containers (use `WgSurface` instead; reserve `Color.White` for official logo framing and text/icons on solid colored buttons/badges).

---

## 4. Typography

- **Primary Font Family:** `Cairo` (bundled locally in `app/src/main/res/font/cairo.ttf`)
- **Direction & BiDi:** Arabic-first **RTL** (`LayoutDirection.Rtl` applied globally in `WhiteGoldTheme`). All in-app currency/number labels use Arabic **`دولار`** (never `"USD"`), **Western digits (`0–9`)**, and **`fontFeatureSettings = "tnum"` (`WgTabularTextStyle`)** so decimals align vertically. Mixed equations (e.g., `1 دولار = 53.8743 ج.م`) and timeline metadata/ranges (e.g., `4 نقاط • من 2024-12-01`, `2024-12-01 ← الآن`) render as separated **RTL `Row` tokens** with **only** pure numeric figures and `YYYY-MM-DD` dates wrapped in `TextDirection.Ltr` / `UiFormatters.isolateLtr(...)` (never wrapping mixed Arabic phrases in LTR isolates). Full `YYYY-MM-DD` dates are used across the app, reserving compact `dd/MM` strictly for the 10-day Home summary rows.
- **Unit Policy:** Always `sp` for text sizes to honor system accessibility scaling.

| Role | Weight | Size / Line Height | Usage |
|---|---|---|---|
| `displaySmall` | ExtraBold (800) | `32.sp / 40.sp` | Dashboard KPI hero numbers |
| `headlineLarge` | ExtraBold (800) | `26.sp / 34.sp` | Screen titles (`لوحة التحكم`, `الذهب الأبيض`) |
| `headlineMedium` | Bold (700) | `22.sp / 30.sp` | Section headers, sheet titles |
| `titleLarge` | Bold (700) | `18.sp / 24.sp` | Dialog headers, emphasized totals |
| `titleMedium` | Bold (700) | `16.sp / 22.sp` | Card titles, primary buttons |
| `titleSmall` | SemiBold (600) | `14.sp / 20.sp` | Bill numbers, compact headings |
| `bodyLarge` | Normal (400) | `15.sp / 22.sp` | Primary body copy |
| `bodyMedium` | Normal (400) | `13.sp / 19.sp` | Secondary descriptions & rows |
| `bodySmall` | Normal (400) | `12.sp / 16.sp` | Meta text, timestamps, helper notes |
| `labelLarge` | Bold (700) | `14.sp / 20.sp` | Chip labels, inline actions |
| `labelMedium` | SemiBold (600) | `12.sp / 16.sp` | Badges, status chips |
| `labelSmall` | SemiBold (600) | `11.sp / 14.sp` | Bottom nav labels, micro pills |

---

## 5. Layout, Spacing, Shape & Elevation

### 5.1 Spacing Grid (`8.dp` System)
- Screen edge padding: `16.dp` (mobile) with `widthIn(max = 900.dp)` centered on tablets/foldables.
- Major section gap: `14.dp`–`16.dp`.
- Compact list card gap: `8.dp` (4–5 items fit comfortably on screen).
- Card internal padding: `10.dp`–`12.dp` vertical on list cards (`14.dp`–`16.dp` on detail/hero cards).
- Icon-to-text gap: `6.dp`–`10.dp`.

### 5.2 Corner Radii (`WhiteGoldShapes`)
- `small`: `10.dp` (status pills, small badges, table headers)
- `medium`: `14.dp` (inputs, info banners, icon badges)
- `large`: `16.dp`–`20.dp` (compact list cards `16.dp`, detail cards & empty states `20.dp`)
- `extraLarge`: `26.dp`–`28.dp` (Auth card, hero stat cards, dialogs)
- Full pill: `999.dp` (sync badge, rounded indicators)

### 5.3 Elevation, Borders & Inputs
- Light Mode pairs crisp `1.dp` `WgOutline` borders with tonal separation (`WgSurface` on `WgBackground`) and soft **`1.5.dp` card elevation**; Dark Mode relies on elevated charcoal surfaces (`#211E1C` on `#141211`), subtle **`1.dp` card elevation**, and faint `rgba(255,255,255,0.08)` borders (`wgCardElevation()`).
- Style all `OutlinedTextField` inputs and search bars with `wgOutlinedTextFieldColors()` (unfocused `WgInputFill`, focused `WgSurface` in Light / `WgSurfaceVariant` in Dark, unfocused border `WgOutlineStrong` in Light / faint `WgOutline` in Dark, focused border `WgCrimson`).
- Reserve higher elevation (`16.dp`) for the Auth card floating over the crimson gradient.

### 5.4 Touch Targets & Safe Areas
- Minimum interactive target: **`48.dp × 48.dp`** on every `IconButton`, chip, tab, and clickable card. Size inner icons (`18.dp`–`24.dp`), never shrink `IconButton` below `48.dp`.
- Labeled buttons must use **`heightIn(min = 48.dp)`** (never hard-clamped `height(48.dp)`), balanced `contentPadding`, and centered `maxLines = 2` labels where horizontal space is tight so Arabic text never clips.
- Use **`FlowRow`** on crowded header and chip rows so controls wrap cleanly on narrow screens.
- Respect `enableEdgeToEdge()`, `WindowInsets.safeDrawing`, and `WindowInsets.navigationBars`.

---

## 6. Component Guidelines

### Logo Treatment
- Display `R.drawable.ic_brand_logo` inside a pure white container (`Color.White`) using **`ContentScale.Fit`** so the portrait red-and-gold logo card is never cropped.
- Optional gold hairline border (`1.5.dp`, `WgGoldBright.copy(alpha = 0.65f)`) when framed on crimson or ivory backgrounds.

### Hero & KPI Cards
- **Primary KPI / Hero:** Linear gradient `WgCrimsonBright → WgCrimsonDeep` with white headline values and **`WgGoldBright`** icons inside a translucent pill (`Color.White.copy(alpha = 0.16f)`).
- **Secondary Contrast KPI:** Fixed deep-charcoal linear gradient (`#342C28 → #1B1918`) with white values and **`WgGoldBright`** icons so white text stays readable in both Light and Dark modes.

### Buttons
Use the dedicated filled-action button color helpers in `Theme.kt` (all paired with pure `Color.White` ink and `surfaceVariant` / `textSecondary` disabled states) so dark mode keeps WCAG-compliant contrast:
- **Primary CTA (`wgPrimaryButtonColors()`):** `#A6181E` (Light) / `#C62828` (Dark), `contentColor = Color.White`, rounded `14.dp`–`16.dp`.
- **Secondary Solid Action:** `containerColor = WgInkSurface`, explicit `contentColor = Color.White`.
- **Positive / Save Final CTA (`wgEmeraldButtonColors()`):** `#15803D` (Light & Dark), `contentColor = Color.White`.
- **Warning / Edit Action (`wgAmberButtonColors()`):** `#B45309` (Light & Dark), `contentColor = Color.White`.
- **Destructive Action (`wgDangerButtonColors()`):** `#DC2626` (Light) / `#B91C1C` (Dark), `contentColor = Color.White`.
- **Outlined / Text Action:** `contentColor = WgCrimson`, border `WgCrimsonBorder` or `WgOutline`.

> **Contrast rule:** Keep `WgEmerald` (`#4ADE80`), `WgAmber` (`#FBBF24`), `WgDanger` (`#F87171`), and `WgCrimson` (`#E04F55`) bright in Dark Mode **strictly for text, icons, and borders on dark cards**—never as solid button fills behind white text.

### Badges & Pills (Global Single-Line Rule)
- **Non-Wrapping Guarantee:** Every status badge, pill, tag, and metadata chip enforces **`maxLines = 1, softWrap = false`**, **`wrapContentWidth()`** (equivalent to CSS `white-space: nowrap; flex-shrink: 0;`), and adjacent sibling titles use **`Modifier.weight(1f, fill = false)`** so badges like `نشط` never collapse vertically into stacked letters next to long names.
- **Primary Badge (e.g., `"عرض"`, unit tags, model count):** `WgCrimsonSoft` background, `WgCrimson` text/icon.
- **Gold Highlight Badge (e.g., archived tag, default highlight, selected filter chip, timeline metadata pill):** `WgGoldSoft` background, `WgGoldBorder` outline, `WgGoldText` label.
- **Success / Sync Badge:** `WgSuccessBg` background, `WgSuccessBorder` outline, `WgSuccessText` label.
- **Error / Negative Item Badge:** `WgDangerSoft` background, `WgDangerBorder` outline, `WgDanger` label.

### Navigation Bar & Rail
- Container: `WgSurface` with a `1.dp` `WgOutline` hairline divider (`HorizontalDivider` above `NavigationBar`, `VerticalDivider` beside `NavigationRail`).
- **Bottom `NavigationBar` capped at 5 tabs:** `الرئيسية`, `التسعير`, `الفواتير`, `العملاء`, `التخزين`.
- **Settings access:** Opened via a gear `IconButton` in `ScreenTopHeader` across all 5 main screens (plus a dedicated bottom item in `NavigationRail` on expanded screens) with back arrow & `BackHandler` inside `SettingsScreen`.
- Selected item: `WgCrimson` icon & label inside a **`WgCrimsonSoft`** pill indicator; unselected item: `WgTextSecondary`.

### Compact List Cards, Overflow Menus & Wrapping Tags
- Make the entire card tappable to open details (no inline eye / `"عرض"` icons on list cards).
- Replace inline history / edit / delete / duplicate / archive / restore action icon rows (including **Fabric**, **Sewing**, and **Timeline** cards) with a single three-dots (`⋮`) **`CardOverflowMenuButton`** in the corner opening a clean `DropdownMenu`.
- Place dynamic tags/badges (e.g., pricing model, unit, status, timeline point tags) in a dedicated **`FlowRow`** directly below the card title with `maxLines = 1, softWrap = false, overflow = TextOverflow.Ellipsis`. Omit the row completely when a card has no tags to avoid wasted vertical space.

### Floating Action Buttons (`WgPrimaryFab`)
- Primary list creation actions (`فاتورة جديدة`, `عميل جديد`, `نموذج جديد`) use an Extended FAB (`WgPrimaryFab`) pinned to the **bottom-left in RTL** (`Alignment.BottomEnd`) above the bottom `NavigationBar`, paired with `96.dp` bottom list `contentPadding` across Customers, Pricing, and Bills.

### UI Localization & Currency Formatting (`UiFormatters`)
- Apply proper Arabic pluralization globally in the UI (`0 -> "0 فواتير"`, `1 -> "1 فاتورة"`, `2 -> "فاتورتان"`, `3–10 -> "4 فواتير"`, `11–99 -> "17 فاتورة"`, exact hundreds singular) across bills, customers, models, categories, sizes, items, and steps.
- Format all in-app currency totals consistently with two decimals (e.g., **`50,847.00 ج.م`**).
- Strictly **UI-only**: `export/*` and `PricingUtils.formatBillNumber` remain untouched.

### Empty States
- Pure white card with `1.dp` `WgOutline` border, centered `48.dp` muted crimson/gold icon (`WgCrimson.copy(alpha = 0.35f)`), friendly Arabic message in `WgTextSecondary`.

---

## 7. Screen-by-Screen Summary

- **Auth Screen:** Full-bleed radial/linear logo crimson gradient (`#C81E25 → #9E1418 → #760003`), floating pure white card with thin top gold accent bar, uncropped logo framed with subtle gold border, warm linen sync notice, `"حفظ الجلسة لمدة 90 يوماً"` session persistence toggle & expiry notice banner, subtle session-check spinner while silent Credential Manager / Play Services auto sign-in runs, and clean Google Sign-In button.
- **Dashboard:** Elevated cards on warm canvas with crisp hairline borders in both Light and Dark modes, `ScreenTopHeader` (`لوحة التحكم` with a subtle green status dot + muted sync text tucked underneath and settings gear — no competing filter chip so the title never truncates), prominent **`HeroExchangeRateCard`** (large `40.sp` 2-decimal tabular spot rate, natural Arabic RTL `1 دولار = 53.8743 ج.م` equation with `1 دولار` on the right and LTR-isolated digits, 4-decimal daily change pill vs. yesterday, source indicator, `YYYY-MM-DD • HH:mm` last updated timestamp, refresh button, and tappable `سجل 3 سنوات` link), followed by the **table-only `ملخص آخر 10 أيام` card** (concise `"اضغط على أي يوم للتفاصيل"` subtitle with `maxLines = 2` beside `عرض السجل الكامل`, aligned 4-column table: compact `dd/MM` `التاريخ` / `سعر الصرف` at 2 decimals / `سعر الخام` / `السعر النهائي` — **zero charts and no active profile bar**; tapping any day row opens `CostingEntryDetailDialog` with full `YYYY-MM-DD` date at 4 decimals), paired **Crimson + Ink/Gold** KPI cards, quick-bill action card with blush border and gold-framed `+` icon, and compact tappable recent bills list with emerald totals.
- **Exchange Rate History & Costing History (3-Year Full Screens):** Dedicated **tables-only** screens (`ExchangeRateHistoryScreen` & `CostingHistoryScreen`, zero `Canvas` charts) with top back/refresh bar, loading progress/error banner, live 3-provider quote comparison card (or offline preview notice), gold-accented **`سنة | سنتان | 3 سنوات`** range selector bar (`HistoryRangeBar`, `48.dp` min height, default `3 سنوات`), 4-tile KPI strip dynamically matched to the selected range (4 decimals for rates; period count including `عدد السنوات` + active-day averages for costing, showing `—` when uncalculated), compact non-wrapping 4-tab **`يومي | أسبوعي | شهري | سنوي`** segmented granularity tabs (`48.dp` min height, `maxLines = 1, softWrap = false`), and aligned `LazyColumn` data tables whose `الفترة` header embeds an interactive `HistorySortHeaderCell` (`48.dp` min height, `WgCrimson` `↓`/`↑` arrow, defaulting to newest first `الأحدث أولاً`, toggling to `الأقدم أولاً`) using full `YYYY-MM-DD` daily labels (with widened date column in `CostingHistoryScreen`). Dates prior to both profiles' active Point 0 display date + USD rate with muted centered **`—`** dashes; partial periods highlight **`X/Y يوم محسوب`** in `WgGoldText`. Daily costing rows (including pre-point dates) open `CostingEntryDetailDialog` showing applied point dates or an amber pre-point banner; Weekly/Monthly/Yearly costing rows open `CostingPeriodDetailDialog` (`ملخص متوسط السنة` for yearly rows).
- **Bills & Bill Detail:** `ScreenTopHeader` with settings gear, bottom-left `WgPrimaryFab` (`فاتورة جديدة`), compact bill cards with wrapping `FlowRow` tags (`WgSurfaceVariant` model chip for dark-mode legibility) and `⋮` overflow menu (`عرض الفاتورة` / `حذف الفاتورة`); `Bill Detail` uses responsive `heightIn(min = 48.dp)` buttons, dark-mode-safe filled action helpers, and `FlowRow` chip groups (`قالب v7`/`بسيط` and `2x`/`3x`/`5x`); preview frame uses centered white card without altering export output.
- **New Bill:** Active selection card uses `WgCrimsonSoft` + `2.dp` `WgCrimson` border; horizontal size selector (`LazyRow`) smoothly auto-scrolls to keep the active size centered when advancing; model section boxes use reactive Light/Dark `WgBillSectionPalettes`; customer defaults banner uses emerald tokens; bill summary bar uses `WgCrimsonSoft` + `WgCrimsonBorder`; negative line items use `WgDangerSoft` + `WgDangerBorder`; UI totals/counts use `UiFormatters`.
- **Pricing & Pricing Detail:** `ScreenTopHeader` with `PNG` quality pill & settings gear, bottom-left `WgPrimaryFab` (`نموذج جديد`) opening the full-screen 3-phase `NewModelWizardScreen` (Basic Info → Size Range Preview → Columns & Order), compact cards with wrapping `FlowRow` tags and `⋮` overflow menu (duplicate / archive / restore / delete); active/archived tabs use crimson indicator; archived badge uses `WgGoldSoft` / `WgGoldText`; model table headers pair `WgCrimson` and `WgInkSurface` with category columns rendered left-to-right in model order (`[سليب, شورت, كلسون, كم, نصف كم, حماله]` by default so `حماله` sits directly beside `المقاس` on the far right) across Preview, PNG export, Excel export, and Edit mode; both Wizard Step 3 and Edit mode share `ModelColumnManagerCard` (live left-to-right preview strip, two-line `DragHandle` vertical drag-and-drop reordering with haptic ticks, fixed non-draggable `المقاس` reference row, rename, add, and delete with confirmation for priced columns); `Pricing Detail` wraps `جودة PNG` chips in a `FlowRow`, uses balanced `heightIn(min = 48.dp)` action buttons with `maxLines = 2` labels, and omits completely empty (`------`) size rows anywhere in the table during preview and PNG export only (Edit mode and Excel export keep all rows intact).
- **Customers:** `ScreenTopHeader` with settings gear, bottom-left `WgPrimaryFab` (`عميل جديد`), compact cards with avatar badge (`WgCrimsonSoft` + `WgCrimson`), conditional wrapping `FlowRow` tags (default model in `WgGoldSoft` / `WgGoldText`, unit in `WgSuccessBg` / `WgSuccessText`, hidden when empty), and `⋮` overflow menu (`تعديل العميل` / `حذف العميل`) on both list cards and `CustomerDetailScreen`.
- **Storage & Settings:** `Storage` uses `ScreenTopHeader` with settings gear, Drive status cards (`WgSuccessBg` connected with `WgEmerald` `CloudSync` icon, `WgDangerSoft` expired with `WgDanger` `CloudOff` icon, `WgSurfaceVariant` idle `"غير متصل"` with muted gray `WgTextSecondary` `CloudQueue` icon), KPI tiles (`WgCrimson`, `WgAmber`, `WgEmerald`, `WgInkSurface`), and compact archived model rows with `⋮` overflow menu (restore / delete); `Settings` is organized as a **Settings Hub** (`SettingsSection.HUB`) featuring a single unified **`ملفات التكلفة والإنتاج`** (`COSTING_PROFILES`) row opening `CostingProfilesHubScreen` (two active summary cards displaying single-line `نشط` pills, tokenized `ProfileTimelineBadge`, and current fabric & sewing profile details, linking directly to `FABRIC_PROFILES` and `SEWING_PROFILES` list screens). Each profile card activates on tap with a **`⋮` `CardOverflowMenuButton`** (`النقاط الزمنية` / `تعديل` / `حذف`), opening `ProfileTimelineScreen` (count + compact **`الأحدث أولاً` / `الأقدم أولاً`** pill bar in `WgSurface` / `WgOutline` / `WgCrimson` directional arrow above the cards with `48.dp` min height defaulting to newest first so `"الأحدث • نشط"` sits on top, unnumbered point cards showing RTL-tokenized `YYYY-MM-DD ← الآن` date ranges inline beside `⋮` on historical cards and beneath `"الأحدث • نشط"` on the active card, connector geometry decoupled from active dot/card styling, tap-to-edit cards, and **`⋮`** edit/delete menu), Material 3 `DatePickerDialog` via `EffectiveDateFieldAndNote`, and 3-step `Pipeline` wizards supporting both profile creation with initial effective date and individual point add/edit/delete, alongside `APPEARANCE`, `COMPANY`, `PNG_QUALITY`, `MODEL_COLORS`, and `ACCOUNT` (whose Hub row displays only the clean `LayoutDirection.Ltr` + `TextDirection.Ltr` email address with ellipsis overflow without mixed-direction session suffixes, opening a **90-day session status card** with remaining-days progress bar, keep-signed-in toggle, `"تجديد الجلسة (90 يوماً)"` button, and sign-out). `BackHandler` steps cleanly back wizard → timeline → list → `COSTING_PROFILES` → `HUB` → previous main tab. Wrapping theme (**مظهر التطبيق**: `SYSTEM` / `LIGHT` / `DARK`) and model theme letter chips use `FlowRow` groups with a UI-only note; brand logo preview intentionally keeps a `Color.White` background with `ContentScale.Fit`.

---

## 8. Motion & Feedback

- Standard Material ripple feedback on every clickable card, row, and button.
- Subtle `AnimatedVisibility` reveals for expandable panels (banners, validation messages) under `300ms`.
- Respect system reduced-motion settings automatically via standard Compose animations.

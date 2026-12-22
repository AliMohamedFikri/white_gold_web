# White Gold (الذهب الأبيض) — Technical & Architecture Documentation

> Comprehensive engineering handbook covering system architecture, technology stack, authentication & 90-day session management, Cloud Firestore schemas, multi-API exchange-rate syncing, garment costing math, Google Drive v3 backup, native Android export codecs, and build configuration.
>
> **Related Docs:** [User Guide (`README.md`)](./README.md) · [Design System (`DESIGN.md`)](./DESIGN.md) · [Security Policy (`SECURITY.md`)](./SECURITY.md) · [Web Sync Guide (`WEB_SYNC_CHANGES.md`)](./WEB_SYNC_CHANGES.md)

---

## 1. Application Identity & Build Configuration

| Property | Value | Source |
|---|---|---|
| **Application Name** | `الذهب الأبيض` (`White Gold`) | `app/src/main/res/values/strings.xml`, `metadata.json` |
| **Application ID** | `com.aistudio.whitegold.wgmzqp` | `app/build.gradle.kts` |
| **Kotlin Namespace** | `com.example` | `app/build.gradle.kts` |
| **Language & Runtime** | Kotlin `2.2.21` · JVM Target `17` | `gradle/libs.versions.toml`, `app/build.gradle.kts` |
| **Android Gradle Plugin** | `9.1.1` | `gradle/libs.versions.toml` |
| **SDK Targets** | `minSdk = 26` (Android 8.0) · `compileSdk = 36` · `targetSdk = 36` | `app/build.gradle.kts` |
| **Jetpack Compose BOM** | `2025.06.00` (Material Design 3 + Window Size Classes) | `gradle/libs.versions.toml` |
| **Firebase BOM** | `34.1.0` (`firebase-auth`, `firebase-firestore`) | `gradle/libs.versions.toml` |
| **Gradle Plugins** | `android-application`, `kotlin-compose`, `kotlin-serialization`, `google-services` (`4.4.3`) | `app/build.gradle.kts` |
| **Build Features** | `compose = true`, `buildConfig = true` | `app/build.gradle.kts` |

### Dependency Inventory (`gradle/libs.versions.toml`)

- **UI & Adaptive Layout:** `androidx.compose.material3`, `material3-window-size-class`, `material-icons-extended` (`1.7.8`), `activity-compose` (`1.10.1`), `navigation-compose` (`2.9.0`).
- **Architecture & Async:** `lifecycle-runtime-ktx`, `lifecycle-runtime-compose`, `lifecycle-viewmodel-compose` (`2.9.1`), `kotlinx-coroutines-play-services` (`1.10.2`), `kotlinx-serialization-json` (`1.8.1`).
- **Authentication & Google Identity:** `androidx.credentials` (`1.5.0`), `credentials-play-services-auth` (`1.5.0`), `googleid` (`1.1.1`), `play-services-auth` (`21.3.0`).
- **Persistence & Background Work:** `androidx.datastore:datastore-preferences` (`1.1.7`), `androidx.work:work-runtime-ktx` (`2.10.1`).
- **Zero Heavy 3P Bloating:** Spreadsheet OOXML (`XlsxCodec`), PNG/PDF Canvas rendering (`ExportRenderer`), Drive REST client (`GoogleDriveSync`), and exchange rate HTTP fetching (`ExchangeRateManager`) use standard Android / JDK primitives (`HttpURLConnection`, `org.json`, `XmlPullParser`, `ZipInputStream`/`ZipOutputStream`, `android.graphics.Canvas`, `PdfDocument`).

---

## 2. System Architecture (MVVM & Package Layout)

White Gold follows unidirectional **MVVM (Model–View–ViewModel)** with clean separation across `auth/`, `data/`, `export/`, and `ui/`:

```
┌────────────────────────────────────────────────────────────────────────────┐
│                         PRESENTATION LAYER (`ui/`)                         │
│                                                                            │
│  MainActivity (AppNavigation + 90-Day SessionPreferences Gate)             │
│   ├── AuthScreen (Google Sign-In + 90d Toggle + Debug Preview Entry)       │
│   └── WhiteGoldAppShell (Adaptive NavBar < 840.dp / NavRail >= 840.dp)      │
│        ├── DashboardScreen ──▶ HeroExchangeRateCard + 10-Day Table Summary │
│        ├── ExchangeRateHistoryScreen (3Y Table + 1Y/2Y/3Y + D/W/M/Y)       │
│        ├── CostingHistoryScreen (3Y Table + 1Y/2Y/3Y + D/W/M/Y)            │
│        ├── PricingScreen / PricingDetailScreen / NewModelWizardScreen      │
│        ├── BillsScreen / NewBillScreen / BillDetailScreen                  │
│        ├── CustomersScreen / CustomerDetailScreen                          │
│        ├── StorageScreen                                                 │
│        └── SettingsScreen (Hub + COSTING_PROFILES + 7 Sub-Screens)         │
└───────────────────────────────┬──────────────────────▲─────────────────────┘
                                │ User Intents/Actions │ StateFlow / UiState
┌───────────────────────────────▼──────────────────────┴─────────────────────┐
│                      STATE & ORCHESTRATION LAYER                           │
│                                                                            │
│  WhiteGoldViewModel                      DebugPreviewController            │
│  (Cloud Session Coordinator)             (BuildConfig.DEBUG Offline Mirror)│
└───┬──────────────────────┬───────────────────────┬─────────────────────────┘
    │                      │                       │
┌───▼──────────────┐  ┌────▼────────────────┐  ┌───▼─────────────────────────┐
│ DATA & SYNC      │  │ DOMAIN & ENGINES    │  │ NATIVE EXPORT LAYER         │
│ WhiteGoldRepo    │  │ CostingCalculator   │  │ ExportRenderer              │
│ (Firestore)      │  │ ProfileTimelineRes. │  │  • Canvas RTL PNG (2x/3x/5x)│
│ GoogleDriveSync  │  │ HistoryAggregator   │  │  • PdfDocument & PrintMgr   │
│ DataStore Prefs  │  │ PricingUtils        │  │ XlsxCodec (Pure OOXML)      │
│                  │  │ ExchangeRateManager │  │                             │
│                  │  │ (+ WorkManager 7AM) │  │                             │
└──────────────────┘  └─────────────────────┘  └─────────────────────────────┘
```

### Adaptive Navigation & Back Handling
- **Viewport Breakpoint:** `BoxWithConstraints` switches from bottom `NavigationBar` (**5 tabs:** `الرئيسية`, `التسعير`, `الفواتير`, `العملاء`, `التخزين`) to a persistent left/start-aligned `NavigationRail` at `maxWidth >= 840.dp` (with Settings directly included on the rail, and opened via header gear icon on compact screens).
- **Safe Insets, RTL & BiDi Hygiene:** `enableEdgeToEdge()`, `WindowInsets.safeDrawing`, and `WindowInsets.navigationBars` handle cutouts and system bars. `WhiteGoldTheme` forces `LocalLayoutDirection provides LayoutDirection.Rtl` globally with bundled static `Cairo` `.ttf` weights (`Regular`, `Bold`, `ExtraBold`) and tabular numerals (`fontFeatureSettings = "tnum"`). Mixed currency equations render as separated RTL tokens (`1 دولار = 53.8743 ج.م` with `1 دولار` on the right; `UiFormatters.formatDollarEquation` wraps with `\u2067...\u2069`) while **only** pure numeric figures, `YYYY-MM-DD` dates, and the signed-in email subtitle in `SettingsHubRow` (`subtitleIsLtr = true`, applying `LocalLayoutDirection provides LayoutDirection.Ltr` and `TextDirection.Ltr` with `TextOverflow.Ellipsis` on its own line) use LTR direction so Arabic words never scramble. Status badges/pills enforce `maxLines = 1, softWrap = false` and `wrapContentWidth()` alongside `Modifier.weight(1f, fill = false)` on sibling titles; `DashboardScreen` omits the top header analysis chip so `"لوحة التحكم"` never truncates; and FAB-anchored `LazyColumn` screens (`CustomersScreen`, `PricingScreen`, `BillsScreen`) reserve `96.dp` bottom `contentPadding` above `WgPrimaryFab`.
- **Custom Sub-Screen Back Stack:** Secondary flows (`ExchangeRateHistoryScreen`, `CostingHistoryScreen`, `SettingsScreen` sub-screens including unified `COSTING_PROFILES` → `FABRIC_PROFILES` / `SEWING_PROFILES`, 3-step costing wizards, `NewModelWizardScreen`, `NewBillScreen`, `BillDetailScreen`, `PricingDetailScreen`, `CustomerDetailScreen`) register Compose `BackHandler` to step cleanly back without exiting unexpectedly.

---

## 3. Authentication, 90-Day Session & Google Drive Flow

### Multi-Tier Google Sign-In (`GoogleAuthHelper.kt`)
Because Android emulators and devices vary in Credential Manager provider availability, authentication gracefully cascades through three tiers:
1. **Silent Auto-Login (`attemptAutoSignIn`)**: Runs after first frame composition if `keepSignedIn90d` is active:
   - Tier A: `CredentialManager` with `GetGoogleIdOption(filterByAuthorizedAccounts = true, autoSelectEnabled = true)`.
   - Tier B: Legacy Google Play Services `GoogleSignIn.getClient(...).silentSignIn()` fallback if Credential Manager fails or returns non-Google credentials.
2. **Interactive Google Sign-In (`onGoogleSignInClicked`)**:
   - Primary: `CredentialManager` with `GetSignInWithGoogleOption`.
   - Fallback 1 (`onProviderUnavailable`): Legacy `GoogleSignInOptions.DEFAULT_SIGN_IN` Activity intent (`rememberLauncherForActivityResult`) when Play Services are available.
   - Fallback 2 (`startWebGoogleSignIn`): Firebase Browser/Custom Tab OAuth (`OAuthProvider.newBuilder("google.com")`) requesting `drive.file`, `email`, `profile`, seamlessly resuming via `Firebase.auth.pendingAuthResult` if Android recreated the `Activity`.

### 90-Day Persistent Login Lifecycle (`SessionPreferences.kt`)
```
App Launch ──▶ Firebase.auth.currentUser != null?
                  │
        ┌─────────┴─────────┐
       YES                  NO
        │                   ▼
        ▼               AuthScreen (Auto-sign-in if keepSignedIn90d == true)
Check SessionState
(SESSION_DURATION_DAYS = 90)
        │
  ┌─────┴──────────────────┐
Expired (>= 90d)       Active (< 90d)
  │                        │
  ▼                        ▼
clearSession()       ensureStartedIfMissing()
signOut()            ──▶ Enter WhiteGoldApp
show expiry banner
```
- `SessionState` tracks `keepSignedIn90d` (default `true`), `sessionStartedMillis`, and `lastActiveMillis`.
- **Account Settings (`SettingsSection.ACCOUNT`)** exposes remaining days (`remainingDays()` out of `90`), a progress indicator (`remainingFraction()`), the `keepSignedIn90d` toggle, a **Renew 90 Days** (`renewSession()`) action, and **Sign Out** (`clearSession()` + Drive disconnect + Credential Manager clear + Play Services sign-out + Firebase sign-out).

### Google Drive Sync (`GoogleDriveSync.kt`)
- **Least-Privilege Scope:** `https://www.googleapis.com/auth/drive.file`.
- **Memory-Only Token Hygiene:** OAuth access tokens are held **exclusively in memory** inside `WhiteGoldViewModel.driveAccessToken` and discarded on disconnect/sign-out.
- **Silent Reconnect:** On startup, if `was_drive_connected == true` in `DrivePreferences` and no fresh browser OAuth token was just delivered, `Identity.getAuthorizationClient(activity)` silently refreshes an in-memory Drive token (`trySilentAuthorizeDrive`).
- **Target File Resolution:** Targets `white_gold_app_data.json` using optional user-configured `custom_drive_file_id` / `custom_drive_folder_id` (parsed by `extractDriveId()` from raw IDs or Drive URLs), falling back to `last_active_drive_file_id` or Drive v3 query lookup.

---

## 4. Cloud Firestore Schema & Local DataStore Inventory

### Firestore Collections (`/users/{uid}/...`)
All collections enforce strict owner-only access and schema allowlists via `firestore.rules` (see `SECURITY.md` for full rule bounds):

| Subcollection | Entity Model | Key Fields & Startup Subscription Behavior |
|---|---|---|
| `pricingModels` | `PricingModel` | `pricingModelName`, `unitSystem` (`package` \| `piece`), `sizes`, `categories` (`List<PricingCategory>`), `archived`, export layout metadata (`exportTag`, `exportName`, `exportDateLabel`, `exportFontSize`, `exportHeaderMode`). **Startup query:** `.whereEqualTo("archived", false)`; archived models (`.whereEqualTo("archived", true)`) load lazily on demand; full collection read runs on Drive push / JSON export. |
| `bills` | `Bill` | `billNumber`, `billDateMillis`, `clientName`, `modelId`, `modelName`, `unitSystem`, `displayUnitSystem`, `items` (`List<BillItem>`), `billTotal`. Observed live on startup. |
| `customers` | `Customer` | `name`, `phone`, `address`, `notes`, `defaultModelId`, `defaultModelName`, `defaultUnitSystem`. Observed live on startup. |
| `settings` | `CompanySettings` | `companyName`, `companyPhone`, `companyAddress`, `companyFooter`, `companyLogoBase64` (<= 400k chars), `pngQuality` (`standard` \| `high` \| `ultra`), `modelThemes` (`A`–`D` + `DEFAULT`). Observed live on startup. |
| `fabricProfiles` | `FabricFactoryProfile` | `name`, `rawInputMode` (`usd_formula` \| `direct_egp`), `yarnPriceUsd`, `weavingCostEgp`, `directRawPriceEgp`, `weightLossPercent`, `lossCalcMode`, `dyeingCostPerKg`, `stageTwoPercent`, `stageTwoFixedEgp`, `stageTwoCalcMode`, `defaultProfile`, optional `effectivePoints: List<FabricProfilePoint>` (max 60 dated snapshots). Latest point mirrors top-level fields. Default seeded if empty. |
| `sewingProfiles` | `SewingProfile` | `name`, `cuttingLossPercent`, `cuttingCalcMode`, `sewingCostPerKg`, `traderMarginMode` (`fixed` \| `percent`), `traderMarginValue`, `defaultProfile`, optional `effectivePoints: List<SewingProfilePoint>` (max 60 dated snapshots). Latest point mirrors top-level fields. Default seeded if empty. |
| `costingEntries` | `ProductionCostEntry` | Per-day manual ledger overrides: `entryDateMillis`, `dateLabel` (`dd/MM`), `usdRateUsed`, `fabricProfileId/Name`, `sewingProfileId/Name`, `rawFabricPrice`, `afterDyeingStage1Price`, `afterDyeingPrice`, `afterCuttingPrice`, `finishedGarmentPrice`, `traderSellingPrice`, `notes`. |

### Unified JSON Schema (`white_gold_app_data.json`)
Cross-platform backup & Drive sync serializes all entities into a single JSON document with `type` discriminators:
- `"pricingModel"` (emits `"archived"`, plus `"isDeleted": true` when `archived == true` for web compatibility)
- `"bill"`, `"customer"`, `"settings"`
- `"fabricProfile"`, `"sewingProfile"` (include optional `"effectivePoints"` arrays serialized/parsed safely by `ProfileTimelineResolver`), `"costingEntry"` (additive collections safely ignored by legacy parsers)

### Device-Local DataStore Stores
| DataStore Name | Owner Class | Stored Keys | Synced to Cloud? |
|---|---|---|---|
| `white_gold_session_prefs` | `SessionPreferences` | `keep_signed_in_90d`, `session_started_millis`, `session_last_active_millis` | No (device-local session metadata; no tokens) |
| `white_gold_exchange_rate_prefs` | `ExchangeRatePreferences` | `usd_to_egp_rate`, `usd_last_fetched_millis`, `usd_last_fetched_day_key`, `usd_source_name`, `usd_has_live_rate`, `usd_history_10_days_json`, `usd_provider_quotes_json`, `usd_history_365_days_json`, `usd_full_history_fetched_millis` | No (public market cache) |
| `white_gold_drive_prefs` | `DrivePreferences` | `custom_drive_file_id`, `custom_drive_folder_id`, `last_active_drive_file_id`, `was_drive_connected` | No (non-secret IDs only) |
| `white_gold_theme_prefs` | `ThemePreferences` | `app_theme_mode` (`system` \| `light` \| `dark`) | No (strictly UI-only; exports isolated) |

---

## 5. Multi-API Exchange Rate Engine & WorkManager Sync

Implemented in `ExchangeRateManager.kt` (`HISTORY_DAYS = 10`, `FULL_HISTORY_DAYS = 1095`, `MIN_FULL_HISTORY_CACHE_DAYS = 950`, `WORK_NAME = "white_gold_daily_7am_usd_rate"`, `readTimeout = 15_000ms`) with range filtering and period rollups in `HistoryAggregator.kt`:

### 1. Concurrent Keyless HTTPS Feeds
Every refresh launches parallel requests on `Dispatchers.IO`:
1. **ExchangeRate-API (Primary Spot):** `https://open.er-api.com/v6/latest/USD` -> extracts `rates.EGP` and `time_last_update_utc`.
2. **Frankfurter v2 (Spot, 10-Day & 3-Year / 1,095-Day History):** `https://api.frankfurter.dev/v2/rates?base=USD&quotes=EGP&from={oldestDayKey}&to={todayKey}` (plus `/v2/rates?base=USD&quotes=EGP` latest fallback) -> parses the flat JSON array of `{ date, base, quote, rate }` objects.
3. **Currency-API (`@fawazahmed0` Latest & Per-Day Fallback):**
   - Latest: `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json` -> Cloudflare Pages mirror `https://latest.currency-api.pages.dev/v1/currencies/usd.json`.
   - Historical per day: `@{yyyy-MM-dd}` CDN and `https://{yyyy-MM-dd}.currency-api.pages.dev/...` for any past day not yet covered by a live recorded close or Frankfurter business day (used in the 10-day Home fetch).

### 2. Historical Priority, 3-Year Aggregation & Precision Policy
- **Today (`daysAgo == 0`):** Records live primary spot rate with `isRecordedLive = true` and saves all responded feeds into `providerQuotes` for live comparison inside `ExchangeRateHistoryScreen`.
- **Past 9 Days (`daysAgo in 1..9`):**
  1. Preserves cached point if `isRecordedLive == true` (never overwrites an authentic live daily close captured when the app ran on that date).
  2. `Frankfurter v2` historical date match.
  3. `@fawazahmed0/currency-api` exact date match.
  4. Previously cached point.
  5. Nearest known neighbor (`"أقرب سعر متاح"`).
- **Full 3-Year History (`fetchAndSaveFullYearHistory` — `FULL_HISTORY_DAYS = 1095`):** Loaded on demand when opening `ExchangeRateHistoryScreen` or `CostingHistoryScreen`. Intentionally retains the existing DataStore key `"usd_history_365_days_json"` (with staleness tracking via `usd_full_history_fetched_millis`) and triggers an automatic upgrade inside `shouldFetchFullHistory` whenever `state.fullHistory.size < MIN_FULL_HISTORY_CACHE_DAYS (950)` so existing 1-year caches expand smoothly to 3 years without losing authentic recorded live closes (`isRecordedLive = true`). Merges recorded live daily closes > `Frankfurter v2` 3-year range > previously cached points, then bridges weekends/holidays backward/forward to the nearest known rate.
- **Range Filtering & Period Aggregation (`HistoryAggregator.kt`):**
  - **`HistoryRange`:** `ONE_YEAR("سنة", 365)`, `TWO_YEARS("سنتان", 730)`, and `THREE_YEARS("3 سنوات", 1095)` — applied via `filterByRange(points, range)` before computing **both** KPI tiles and table rows.
  - **`HistoryGranularity` & Chronological Sort (`HistorySortDirection`):** `DAILY("يومي")`, `WEEKLY("أسبوعي")`, `MONTHLY("شهري")`, and `YEARLY("سنوي")` across both history screens using Saturday-start Egyptian workweek grouping (`Calendar.SATURDAY`), Western-digit Gregorian Arabic month labels (`ar-EG-u-ca-gregory-nu-latn`), `yyyy` year buckets (`"عام $key (${bucket.size} يوم)"` / `"${bucket.size} يوم"`), period min/max/avg, and period-over-period delta. Both `ExchangeRateHistoryScreen` and `CostingHistoryScreen` embed a shared `HistorySortHeaderCell` (`exchange_history_sort_toggle` / `costing_history_sort_toggle`, `48.dp` min height) inside the `الفترة` column header, toggling session-local `HistorySortDirection` (`DESCENDING("الأحدث أولاً")` default ↔ `ASCENDING("الأقدم أولاً")`) via post-aggregation `basePeriodRows.reversed()` so `deltaVsPrev`, `isCurrentPeriod`, KPI tiles, DataStore, and Firestore remain untouched.
- **Table-Only UI (No Charts):** All Compose `Canvas` charts and modal sparklines (`CostingChartsPanel`, `UsdRateTrendCanvas`, `UsdRateHistoryDialog`) have been removed.
- **Precision & Date Format Split:**
  - **Home Hero spot figure & 4-column table (`سعر الصرف`):** `%.2f` (2 decimals). Compact `dd/MM` date labels are reserved exclusively for the **10-day Home summary rows**.
  - **Full `YYYY-MM-DD` dates elsewhere:** Last-updated timestamp (`yyyy-MM-dd • HH:mm`), `ExchangeRateHistoryScreen` & `CostingHistoryScreen` daily rows (column weights widened to `1.24f / 0.80f / 0.82f / 0.98f` in `CostingHistoryScreen`), and `CostingEntryDetailDialog`.
  - **Home Hero Arabic RTL equation (`1 دولار = 53.8743 ج.م`), daily change badge, `ExchangeRateHistoryScreen`, multi-API `providerQuotes`, period deltas, and Row Breakdown Modal:** `%.4f` (4 decimals).
- **Background Schedule:** `scheduleDaily7AmSync()` calculates delay to the next **07:00 AM** local time (`computeMillisUntilNext7Am`) and enqueues a `PeriodicWorkRequest` (`24h`, `NetworkType.CONNECTED`) running `ExchangeRateWorker`. `refreshOnForegroundIfNeeded()` catches up if opened after 07:00 AM with a stale `lastFetchedDayKey`, empty `providerQuotes`, or fewer than 10 days.

---

## 6. Production Costing Calculation Engine

Implemented deterministically in `CostingCalculator.kt`, rendered in the 10-day Home summary (`CostingDashboardSection.kt`), and aggregated across up to 3 years (`1Y / 2Y / 3Y` ranges) in `CostingHistoryScreen.kt` via `HistoryAggregator.aggregateCostingHistory`:

### Percentage Modes (`applyPercentage`)
- **Yield Loss (`yield_loss`):** Models weight/cutting shrinkage by dividing remaining yield:
  $$\text{output} = \frac{\text{base}}{1 - \frac{\text{pct}}{100}} \quad (\text{pct} \in [0, 99])$$
- **Direct Markup (`markup`):**
  $$\text{output} = \text{base} \times \left(1 + \frac{\text{pct}}{100}\right)$$

### 6-Stage Pipeline (`compute`)
1. **Raw Fabric (`col1RawFabric`):**
   - If `rawInputMode == "usd_formula"`: `(yarnPriceUsd * usdRate) + weavingCostEgp`
   - If `rawInputMode == "direct_egp"`: `directRawPriceEgp`
2. **Dyeing Stage 1 (`col2Stage2aIntermediate`):** `applyPercentage(col1Raw, weightLossPercent, lossCalcMode) + dyeingCostPerKg`
3. **After Dyeing & Finishing (`col2AfterDyeing`):** `applyPercentage(stage2a, stageTwoPercent, stageTwoCalcMode) + stageTwoFixedEgp`
4. **After Cutting (`col3AfterCutting`):** `applyPercentage(col2Dyed, cuttingLossPercent, cuttingCalcMode)`
5. **Finished Garment (`col4FinishedClothes`):** `col3Cut + sewingCostPerKg`
6. **Final Trader Selling Price (`col5TraderSelling`):**
   - `traderMarginMode == "percent"`: `col4Finished * (1 + traderMarginValue / 100)`
   - `traderMarginMode == "fixed"`: `col4Finished + traderMarginValue`

Results are rounded to 2 decimals (`roundHalf`) for costing stage storage, and matched by ISO `dayKey` (`yyyy-MM-dd`, with current-year `dd/MM` fallback) against `costingEntries` in Firestore so users can override any individual day (`تخصيص اليوم`) or delete the override (`حذف التعديل`) to revert back to live formula calculation.

### Time-Based Profile Version Points (`ProfileTimelineResolver.kt`)
- **Independent Step-Function Timelines:** Both `FabricFactoryProfile` and `SewingProfile` store optional `effectivePoints` (up to `MAX_POINTS_PER_PROFILE = 60`), sorted ascending and deduplicated by canonical ISO `yyyy-MM-dd` `effectiveDate` (safe from timezone drift; Material 3 `DatePickerDialog` uses UTC millis helpers `utcMillisFromDayKey` / `dayKeyFromUtcMillis`).
- **Tokenized Timeline Badges, Chronological Sort & Clean Cards:** `fabricBadgeData(profile)` / `sewingBadgeData(profile)` return `TimelineBadgeData(countLabel, startDate)` so `ProfileTimelineBadge` renders separate RTL `Row` tokens (`4 نقاط • من 2024-12-01`) with only the pure `YYYY-MM-DD` date LTR-isolated. In `ProfileTimelineScreen`, points are canonically sorted ascending first to derive `DisplayedTimelinePoint(point, endDateText, isLatestActive)` (`2024-12-01 ← 2025-11-30` / `2026-12-01 ← الآن`), then ordered by session-local `HistorySortDirection` (default `DESCENDING("الأحدث أولاً")` placing `"الأحدث • نشط"` at the top) via the compact count + pill sort bar above the cards (`profile_timeline_sort_toggle`, `48.dp` min height). Numbered point labels (`نقطة X`) are removed for cleaner cards (showing date ranges inline beside `⋮` on historical cards and beneath `"الأحدث • نشط"` on the active card), connector geometry (`isTopItem` / `isBottomItem`) follows visual display order independently of `isLatestActive` dot/card styling, and `CardOverflowMenuButton` (`⋮`) handles overflow actions on Fabric, Sewing, and Timeline cards.
- **Backward-Compatible Point 0:** Existing profiles with an empty `effectivePoints` list synthesize an editable Point 0 seeded with `createdAt` (or today when absent). Top-level quick edits update the latest point via `upsertLatest*Point`, keeping earlier history intact.
- **Step-Function Resolution (`HistoryAggregator.resolveDailyCost`):**
  - Manual daily `ProductionCostEntry` overrides always win.
  - Otherwise, resolves the latest Fabric point with `effectiveDate <= dayKey` and latest Sewing point with `effectiveDate <= dayKey`.
  - If **either** profile lacks an active point for `dayKey`, returns `entry = null` alongside `missingFabricEarliest` / `missingSewingEarliest` so UI tables display date + USD rate with blank dashes (`—`).
- **Partial-Period Averaging (`CostingPeriodRow`):** Weekly/Monthly/Yearly buckets average `usdRate` over all days and average nullable costing columns (`avgRawFabric` .. `avgTraderSelling`) over active/calculated days only, marking `isPartialPeriod = true` (`"X/Y يوم محسوب"`). Daily KPI tiles in `CostingHistoryScreen` similarly average non-null rows only.

---

## 7. Export, Formatting & Spreadsheet Engines

### `ExportRenderer.kt` (PNG & PDF Printing)
- **Strict Theme Isolation:** Exports always render on crisp print-ready white sheets using embedded `Cairo` TTF fonts (`cairo.ttf`, `cairo_bold.ttf`, `cairo_extrabold.ttf`), completely isolated from Dark Mode (`DESIGN.md` Export Isolation Contract).
- **Bill Exports (`renderBillBitmap`):** Supports `v7` modern invoice layout and simplified fallback template, embeds custom Base64 company logo or default `ic_brand_logo`, formats Gregorian Arabic dates with Eastern Arabic numerals (`٢٠ ديسمبر`), wraps alphanumeric IDs/phones in Unicode LTR isolates (`\u2066...\u2069`), vertically centers international size tags (`42→S` .. `56→5XL`), and scales output safely across `STANDARD (2x)`, `HIGH (3x)`, and `ULTRA (5x)` (`safeScale` guards max dimensions `10,000px` / `36MP`).
- **Pricing Model Sheet Exports (`renderPricingModelBitmap`):** Supports configurable letter color palettes (`A`, `B`, `C`, `D`, `DEFAULT`), 3 header layout modes (`auto`, `three-zone`, `two-zone`), renders category columns left-to-right ending with `المقاس` on the right (`حماله` beside `المقاس`), and omits completely blank (`------`) size rows during Preview & PNG export only (Edit mode & `.xlsx` keep all sizes intact).
- **PDF & System Print:** Converts rendered high-DPI `Bitmap` pages via `android.graphics.pdf.PdfDocument` and integrates with Android `PrintManager` (`PrintDocumentAdapter`) or shares via scoped `FileProvider` (`cache/exports/` only, with allowlist filename sanitization).

### `XlsxCodec.kt` (Pure-Kotlin Excel Import/Export)
- Parses and generates `.xlsx` archives matching the legacy desktop workbook layout (`xl/sharedStrings.xml` + `xl/worksheets/sheet1.xml`) using `ZipInputStream`/`ZipOutputStream` and `XmlPullParser`.
- Preserves exact RTL/LTR column ordering on round-trip import and export without third-party Apache POI bloat.

### `PricingUtils.kt` & `UiFormatters.kt`
- **Unit Conversion:** `package` (12 pcs) ↔ `piece` conversions (`price / 12` vs `price * 12`) preserve line totals in multi-model invoices.
- **Smart Bill Row Sorting:** Groups non-custom rows by model section → right-to-left category column order next to `المقاس` (normalized via `normalizeArabicCategoryKey` equating `ة/ه`, `أإآ/ا`, `ى/ي`) → ascending numeric size (`42 < 44 < ...`) → custom/discount rows last.
- **UI Arabic Pluralization (`UiFormatters`):** Handles Arabic singular/dual/paucal/plural grammar (`0` / `1` / `2` / `3..10` / `11..99` / `100s`) and 2-decimal UI currency display (`50,847.00 ج.م`) without touching export values.

---

## 8. Debug Preview Mode & Security Guardrails

- **Gating:** Controlled exclusively by `BuildConfig.DEBUG && debugPreviewMode` in `MainActivity.kt`. In `release` builds (`BuildConfig.DEBUG == false`), `onEnterDebugPreview` is `null` and `DebugPreviewController` is unreachable.
- **Offline Isolation:** `DebugPreviewController` maintains all sample state (models, bills, customers, profiles with seeded multi-point effective-date timelines spanning `2024-12-01` → `2026-12-01`, costing ledger overrides, Dec 2026 sample 10-day USD rates, and 1,095 deterministic anchored daily history points via `buildSampleYearHistory`) strictly in memory with zero Firebase, Firestore, Drive, or HTTP calls, and displays explicit banners (`DebugPreviewBanner` and `usd_preview_offline_notice`).
- **Platform Hardening:** `allowBackup="false"`, zero dangerous runtime permissions (uses zero-permission `PickVisualMedia` photo picker for company logo upload), and emulator-verified Firestore rules (`firestore.test.js`).

---

*Maintained by **Dev Ali Mohamed** (`alimohamed1142005@gmail.com`).*

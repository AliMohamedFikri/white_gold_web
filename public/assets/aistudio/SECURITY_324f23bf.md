# Security Policy & Architecture — White Gold (الذهب الأبيض)

This document summarizes the security controls, data boundaries, debug-mode safeguards, and pre-release recommendations for the **White Gold** Android repository (`com.aistudio.whitegold.wgmzqp`).

> **Related Docs:** [User Guide (`README.md`)](./README.md) · [Technical Docs (`TECHNICAL.md`)](./TECHNICAL.md) · [Design System (`DESIGN.md`)](./DESIGN.md) · [Web Sync Guide (`WEB_SYNC_CHANGES.md`)](./WEB_SYNC_CHANGES.md)

---

## 1. Authentication & Access Control

- **Google Sign-In & 90-Day Persistent Session:** Users authenticate with Google through Jetpack `CredentialManager` (`GetGoogleIdOption` / `GetSignInWithGoogleOption`), with fallback to legacy Google Play Services Sign-In (`silentSignIn()` and interactive launch) and Firebase OAuth browser sign-in when Credential Manager providers are unavailable on a device/emulator. Firebase Auth persists the encrypted session natively across app restarts, paired with `SessionPreferences` (`white_gold_session_prefs` DataStore) enforcing an explicit **90-day (`90 * 24h`) session lifecycle** (togglable via `"حفظ الجلسة لمدة 90 يوماً"`, renewable in Settings → Account, and automatically triggering `signOut()` once 90 days elapse).
- **No anonymous or hardcoded accounts:** The app does **not** use `signInAnonymously()`, email/password defaults, hardcoded credentials, or authentication bypasses.
- **Sign-out cleanup:** `signOut()` in `app/src/main/java/com/example/auth/GoogleAuthHelper.kt` alongside `SessionPreferences.clearSession()` in `MainActivity.kt` clears the in-memory Google Drive access token, clears the `was_drive_connected` DataStore flag, clears session start/activity timestamps, clears `CredentialManager` credential state, signs out legacy Google Play Services Sign-In (when applicable), and calls `Firebase.auth.signOut()`.

---

## 2. Cloud Firestore Security Rules (`firestore.rules`)

All cloud records are scoped per authenticated user under `/users/{userId}/...` (`pricingModels`, `bills`, `customers`, `settings`, `fabricProfiles`, `sewingProfiles`, and `costingEntries`):

- **Default deny:** The global wildcard rule denies all reads and writes unless explicitly matched and permitted.
- **Owner isolation:** Every `get`, `list`, `create`, `update`, and `delete` requires `isOwner(userId)` (`request.auth != null && request.auth.uid == userId`).
- **Document ID validation:** `isValidId(id)` enforces 1–128 characters matching `^[a-zA-Z0-9_\-]+$`.
- **Schema allowlists:** Every `create` uses `hasAll(...)` and `hasOnly(...)` to reject unexpected fields; every `update` uses `diff(existing()).affectedKeys().hasOnly(...)` and keeps `userId` and `createdAt` immutable.
- **Type, enum, size, and timestamp bounds:**
  - `pricingModels`: model name 1–120 chars, `unitSystem` in `['package', 'piece']`, `sizes` 1–60 ints, `categories` up to 40 maps, export metadata length limits and `exportHeaderMode` enum check (`auto` / `three-zone` / `two-zone`).
  - `bills`: `billNumber` 1–80 chars, `billDateMillis >= 0`, `billTotal >= 0`, `unitSystem`/`displayUnitSystem` enum check, `items` up to 300 maps.
  - `customers`: name 1–120 chars, phone up to 40, address up to 200, notes up to 500, optional `defaultUnitSystem` enum check.
  - `settings`: `companyName` 1–120 chars, `pngQuality` in `['standard', 'high', 'ultra']`, `companyLogoBase64` capped at 400,000 chars, `modelThemes` capped at 20 entries.
  - `fabricProfiles`: `name` 1–120 chars, `rawInputMode` in `['usd_formula', 'direct_egp']`, `lossCalcMode`/`stageTwoCalcMode` in `['yield_loss', 'markup']`, bounded non-negative numeric parameters, `defaultProfile` boolean, and optional `effectivePoints` list (<= 60 map entries, validated by `isValidEffectivePoints`).
  - `sewingProfiles`: `name` 1–120 chars, `cuttingCalcMode` in `['yield_loss', 'markup']`, `traderMarginMode` in `['fixed', 'percent']`, bounded non-negative percentages/costs, `defaultProfile` boolean, and optional `effectivePoints` list (<= 60 map entries, validated by `isValidEffectivePoints`).
  - `costingEntries`: `dateLabel` 1–40 chars, `entryDateMillis >= 0`, bounded non-negative USD rate and stage prices (raw fabric through final trader price), `notes` up to 500 chars.
  - All records enforce `createdAt is timestamp && createdAt <= request.time` and `updatedAt is timestamp && updatedAt <= request.time`.
- **Client-side ID sanitization:** `WhiteGoldRepository.sanitizePreferredDocId()` sanitizes imported record IDs before writing them as Firestore document IDs.
- **Scoped lazy-loading queries:** Normal startup listens only to active pricing models (`.whereEqualTo("archived", false)`); archived models (`.whereEqualTo("archived", true)`) load on demand, while Drive pushes and JSON exports fetch the full owner-scoped `pricingModels` collection once so backups never drop archived or legacy records. All queries remain bound by `isOwner(userId)` rules.

---

## 3. Google Drive Sync & OAuth Hygiene

- **Least-privilege scope:** Only `https://www.googleapis.com/auth/drive.file` is requested for Drive sync (plus `email` and `profile` for browser sign-in), limiting access to app-created or user-selected files rather than the entire Google Drive.
- **In-memory access token only & silent reconnect:** The Google Drive OAuth access token is stored strictly in memory inside `WhiteGoldViewModel` and cleared immediately on disconnect or sign-out. It is **never** persisted to disk, `SharedPreferences`, or `DataStore`. On relaunch, if the non-secret `was_drive_connected` flag is `true`, the app silently requests a fresh in-memory token via `Identity.getAuthorizationClient` without interrupting the user.
- **Non-secret preferences:** `DrivePreferences` (`white_gold_drive_prefs` DataStore) stores only non-secret metadata (`custom_drive_file_id`, `custom_drive_folder_id`, `last_active_drive_file_id`, `was_drive_connected`), `SessionPreferences` (`white_gold_session_prefs` DataStore) stores only non-secret session timestamps and toggle state (`keep_signed_in_90d`, `session_started_millis`, `session_last_active_millis`), `ThemePreferences` (`white_gold_theme_prefs`) stores the local UI theme mode (`system`/`light`/`dark`), and `ExchangeRatePreferences` (`white_gold_exchange_rate_prefs`) caches only public USD/EGP exchange rates, comparison quotes (`usd_provider_quotes_json`), timestamps (`usd_last_fetched_millis`, `usd_full_history_fetched_millis`), trailing 10-day public rate history (`usd_history_10_days_json`), and trailing 3-year (1,095-day) public rate history (stored under the retained DataStore key `usd_history_365_days_json` to preserve previously captured live closes). None of these preferences are synced to Firestore or Google Drive, and no OAuth or Firebase tokens are stored in `SessionPreferences`.
- **Input validation & HTTPS endpoints:** User-provided Drive file/folder IDs or links are parsed and validated through `GoogleDriveSync.extractDriveId()` before saving or using them in API requests. Drive requests target `https://www.googleapis.com/drive/v3/files` and `https://www.googleapis.com/upload/drive/v3/files` with bearer token headers, and daily + 10-day / 3-year (1,095-day) historical exchange rate sync cross-checks keyless HTTPS public feeds (`https://open.er-api.com/v6/latest/USD`, `https://api.frankfurter.dev/v2/rates`, `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@{date}/v1/currencies/usd.json`, and `https://{date}.currency-api.pages.dev/v1/currencies/usd.json`) via `WorkManager` and on-demand refresh.

---

## 4. Debug Preview Mode (`BuildConfig.DEBUG` Only)

To allow testing UI layouts, exports, and navigation without repeatedly signing in inside ephemeral emulators, the app includes an isolated local preview mode:

- **Strictly debug-gated:** Enabled **only** when `BuildConfig.DEBUG` is `true` (`app/src/main/java/com/example/MainActivity.kt` and `app/build.gradle.kts` with `buildFeatures { buildConfig = true }`).
- **Automatically excluded from release builds:** When building a release APK/AAB (`BuildConfig.DEBUG == false`), the sign-in screen receives `onEnterDebugPreview = null`, the debug button is hidden, and the preview route is unreachable.
- **100% isolated from cloud services:** `DebugPreviewController` (`app/src/main/java/com/example/ui/preview/DebugPreviewMode.kt`) runs strictly in memory with clearly labeled local sample records. It has **no** dependency on `FirebaseAuth`, `FirebaseFirestore`, `WhiteGoldRepository`, `DrivePreferences`, or `GoogleDriveSync`, and performs zero network calls.
- **Visible indicator & instant exit:** While active, a persistent top banner (`وضع المعاينة التجريبي • بيانات محلية مؤقتة`) displays a clear warning and an exit button (`خروج`). Exiting from either the banner or **الإعدادات → الحساب → تسجيل الخروج** discards the in-memory preview state and returns to the Google Sign-In screen.

---

## 5. Android Platform Hardening

- **Minimal manifest permissions (`app/src/main/AndroidManifest.xml`):** Declares only install-time permissions `INTERNET` and `ACCESS_NETWORK_STATE`. No dangerous runtime permissions or broad storage permissions (`READ_EXTERNAL_STORAGE`, `READ_MEDIA_IMAGES`, `READ_MEDIA_VIDEO`) are declared or requested.
- **Zero-permission media selection:** Company logo selection in `SettingsSubScreens.kt` uses Android's `ActivityResultContracts.PickVisualMedia` photo picker.
- **Backup disabled:** `android:allowBackup="false"` prevents local app data/cache extraction via Android Auto Backup or `adb backup`.
- **Scoped file sharing:** `FileProvider` is configured with `android:exported="false"`, `android:grantUriPermissions="true"`, and `app/src/main/res/xml/file_paths.xml` exposing **only** `<cache-path name="exports" path="exports/" />`.
- **Export filename sanitization:** `ExportRenderer` strips unsafe characters from generated PNG, PDF, and XLSX filenames using an allowlist regex before writing inside the app's cache `exports/` directory.
- **Component exposure:** Only `MainActivity` is exported (required for the launcher intent).

---

## 6. Secrets & Configuration Hygiene

- **No hardcoded secrets:** No private API keys, service-account keys, OAuth client secrets, or `.apps.googleusercontent.com` credentials are hardcoded in `app/src/main/`.
- **Environment template:** `.env.example` contains empty placeholder keys only; never commit populated `.env` files or keystores.
- **Firebase client config:** `app/google-services.json` and `app/src/main/res/values/firebase_applet_config.xml` contain standard public Firebase Android app identifiers (not private server credentials). Real data protection is enforced by Firebase Auth and `firestore.rules`.
- **Git ignores:** `.gitignore` excludes `local.properties`, Gradle caches, and build outputs.

---

## 7. Repository Notes (Legacy / Reference Folders)

- `Security guide/` contains reference JavaScript files carried over from the original web repository. They are **not** compiled into or executed by the Android application.
- `Trash/` holds archived legacy files from the imported repository and is not part of the Android build.

---

## 8. Pre-Production Release Checklist

Before publishing a production build to Google Play or distributing outside internal testing:

1. **Release signing key:** Replace the template `debugConfig` signing assignment in `buildTypes.release` (`app/build.gradle.kts`) with a dedicated, privately stored release upload keystore (never commit the release keystore or its passwords).
2. **Code shrinking & obfuscation:** Enable `isMinifyEnabled = true` (and `isShrinkResources = true` if desired) in `buildTypes.release`, and verify `proguard-rules.pro` preserves `@Keep` data models used by Firestore and serialization.
3. **Verify Firebase App Check & OAuth SHA fingerprints:** Register the release keystore's SHA-1/SHA-256 fingerprints in Firebase/Google Cloud Console so Google Sign-In works in production, and consider enabling Firebase App Check.
4. **Confirm preview mode is absent in release:** Verify the release build has `BuildConfig.DEBUG == false` and that no debug preview button appears on the login screen.
5. **Re-run Firestore rules tests after rule changes:** Keep `firestore.test.js` up to date whenever `firestore.rules` is modified.

---

## 9. Reporting a Security Issue

If you discover a potential vulnerability in this repository:
- Do **not** open a public issue containing exploit details, tokens, or customer records.
- Contact the repository maintainer directly with reproduction steps, affected files, and any relevant build/variant details (`debug` vs `release`).

# Security Audit Report
## White Gold Factory Management System

This document tracks all security issues identified and their current remediation status across six rounds of hardening and architectural work.

---

## Round 1 — Initial Audit

### Critical Vulnerabilities

#### 1. Cross-Site Scripting (XSS)
- **Location:** All render functions (global).
- **Issue:** The application rendered HTML from user-controlled data via template literals with no sanitization. Fields such as company name, client name, category names, and bill notes were injected directly into `innerHTML`.
- **Risk:** 🔴 **High.** A crafted string like `<script>alert(1)</script>` entered as a client name would execute in any browser viewing that bill.
- **Status:** ✅ **FIXED** — All dynamic user-controlled outputs in render functions are wrapped in `escapeHtml()`. Covered fields include:
  - `appState.companySettings.name / phone / address / footer`
  - `model.pricingModelName`
  - `bill.billNumber / billClientName`
  - `cat.name` in pricing tables
  - `item.category` in bill item tables and custom item labels
  - Customer names, phones, notes, and storage entry titles (`getEntryTitle()`)
  - Monthly analysis labels, merge conflict labels, and Local Mode imported file names

#### 2. Insecure Password Storage
- **Location:** Legacy `localStorage` / `handleLogin`.
- **Issue:** User passwords were originally stored in plain text in browser `localStorage`.
- **Status:** ✅ **FIXED / MANAGED** — No passwords are ever stored in `localStorage`, IndexedDB, or application code. Authentication is handled exclusively by **Firebase Authentication** (supporting both **Email/Password** and **Google Sign-In**), with password hashing, reset emails (`sendPasswordResetEmail`), and credential storage managed server-side by Firebase.

---

### Best Practice Improvements

#### 3. Content Security Policy (CSP)
- **Issue:** No CSP was defined, allowing any script or resource origin.
- **Status:** ✅ **IMPLEMENTED** — CSP `<meta>` tag enforces:
  - `object-src 'none'` — blocks Flash/Java plugins
  - `base-uri 'self'` — prevents base tag injection attacks
  - `form-action 'self'` — prevents form-based data exfiltration
  - `frame-src 'self' https://accounts.google.com https://white-gold-494421.firebaseapp.com https://*.firebaseapp.com`
  - Strict `script-src`, `style-src`, `img-src`, and `connect-src` allowlists (`img-src 'self' data: https: blob:` supports locally rendered PNG export blobs)
  - **`'unsafe-eval'` eliminated:** Switching from the Tailwind Play CDN compiler to locally precompiled `assets/css/tailwind.css` removed `'unsafe-eval'` from `script-src`.

#### 4. Subresource Integrity (SRI)
- **Issue:** CDN-hosted scripts loaded without integrity checks.
- **Status:** ✅ **IMPLEMENTED (Partial on auxiliary lazy scripts)** — SRI `integrity` + `crossorigin="anonymous"` attributes are enforced on:
  - `html2pdf.bundle.min.js` (lazy-loaded)
  - `xlsx.full.min.js` (lazy-loaded)
  - **Tailwind CDN removed:** `cdn.tailwindcss.com` is no longer loaded (`assets/css/tailwind.css` is served locally).
  - Note: `accounts.google.com/gsi/client` does not serve CORS headers, making SRI unenforceable; the CSP `script-src` allowlist constrains its origin. `html2canvas.min.js` is lazy-loaded from `cdnjs.cloudflare.com` (constrained by CSP; adding an SRI hash is tracked under Remaining Known Limitations).

#### 5. Tabnapping via `<base target="_blank">`
- **Issue:** A global `<base target="_blank">` allowed new pages to access `window.opener`.
- **Status:** ✅ **FIXED** — `<base target="_blank">` removed entirely. External links carry `target="_blank" rel="noopener noreferrer"` individually where needed.

#### 6. Security Meta Headers & Permissions Policy
- **Issue:** Missing client security hints and unrestricted hardware APIs.
- **Status:** ✅ **IMPLEMENTED** —
  - `<meta http-equiv="Permissions-Policy" content="camera=(), microphone=(), geolocation=(), payment=()">`
  - `<meta http-equiv="X-Content-Type-Options" content="nosniff">`
  - `<meta http-equiv="Referrer-Policy" content="strict-origin-when-cross-origin">`
  - Note: `X-Frame-Options: DENY` cannot be applied via HTML `<meta>` and should be set at the web server / reverse proxy layer when hosting publicly.

---

### Additional Hardening

#### 7. Motion Accessibility
- **Status:** ✅ **IMPLEMENTED** — `@media (prefers-reduced-motion: reduce)` disables heavy animations, transitions, hover transforms, and stagger delays when the user's OS motion preference is set.

#### 8. Performance / Attack Surface Reduction
- **Status:** ✅ **IMPLEMENTED** — Heavy export/import libraries are lazy-loaded (`loadScriptOnce()`) only when first needed. Added `dns-prefetch` hints for CDN origins and streamlined Cairo font weights (`400/600/700/800`).

---

## Round 2 — Security Module & Auth Patch

### Security Module (`Security guide/security-module.js`) — Hardened Replacement

| # | What was broken | What was fixed |
|---|---|---|
| SM-1 | `window.handleGoogleSignIn` decoded Google JWTs using `atob()` with no signature verification | Removed entirely |
| SM-2 | `REQUIRE_AUTH: true` caused the module to inject a conflicting login screen | Set to `false` — authentication is handled entirely by the main app |
| SM-3 | Session timeout fired `window.location.reload()` silently, discarding unsaved edits | Dispatches `CustomEvent('securitySessionTimeout')` so the app's `logout()` handles cleanup cleanly |
| SM-4 | `AuthManager.setUser()` expected an incompatible JWT payload format | Simplified to accept `{ email, name }` |

### Early Auth Hardening (`index.html`)
- Removed storage of live OAuth access tokens in `localStorage`.
- Added CSRF nonce checking on legacy GIS token callbacks, token expiry validation, and graceful error callbacks so failed restores never hang the loading screen.

---

## Round 3 — Landing Page Architecture Fix

- **`init()`:** Renders the public landing page unconditionally with zero auth prompt on load.
- **Entry button (`الإدارة`):** Opens the Auth & Mode screen only when the user explicitly requests management access. Anonymous visitors never initiate an OAuth or Firebase sign-in flow.

---

## Round 4 — Static Build, Safe DOM Morphing, Export Delivery & Server Hygiene

### 1. Precompiled Tailwind CSS (`assets/css/tailwind.css`)
- Replaced runtime Tailwind Play CDN compilation with a locally compiled static stylesheet, removing `'unsafe-eval'` from CSP.

### 2. Gesture-Safe Export Delivery & Safe Floating UI (`deliverPngExport` / `#wg-share-retry-bar`)
- `#wg-share-retry-bar` is constructed via `document.createElement()` + `textContent` + `addEventListener` (zero HTML string concatenation).
- `triggerBlobDownload()` calls `URL.revokeObjectURL()` immediately after click.
- Pending share payloads are cleared on share success, abort, timeout, or dismissal.

### 3. Persistent Shell & Key-Aware DOM Morphing (`morphHtmlInto`)
- Keeps `#wg-dashboard-shell` mounted across navigation and updates banners (`#wg-reauth-slot`) in place without discarding unsaved work.

### 4. Express Static Server Hardening (`server.js`)
- Serves static assets with `{ dotfiles: 'ignore' }` so `.env*`, `.vscode/`, `.bolt/`, and `.aistudio/` are never exposed over HTTP.
- Returns explicit `404 Not Found` (`text/plain`) for missing `/_sdk/*` endpoints or non-existent file extensions instead of serving `index.html` (preventing HTML-as-JS MIME confusion).

---

## Round 5 — Cloud Firestore Migration, Rules Parity & CSP Hardening

### 1. Owner-Scoped Cloud Firestore (`firestore.rules`, `firebase-blueprint.json`, `assets/js/wg-firebase.js`)
- Migrated cloud persistence to modular Firebase Web SDK **v13.5.1** (`firebase-app.js`, `firebase-auth.js`, `firebase-firestore.js`) against named database `ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32`.
- Strict owner isolation (`isOwner(userId)`) under `/users/{uid}/...` across all 7 collections (`pricingModels`, `bills`, `customers`, `settings`, `fabricProfiles`, `sewingProfiles`, `costingEntries`), aligned with Android `firestore.rules`.
- Document IDs are sanitized (`^[a-zA-Z0-9_\-]+$`), timestamps enforce `createdAt`/`updatedAt <= request.time`, and numeric/string bounds match rule invariants.
- `server.js` injects public Firebase Web identifiers into `window.__WG_FIREBASE_CONFIG__` and serves `/api/firebase-config` with `Cache-Control: no-store`.

### 2. CSP Update & Popup Sign-In Hardening
- Permitted `https://www.gstatic.com`, `https://firestore.googleapis.com`, `wss://firestore.googleapis.com`, `https://identitytoolkit.googleapis.com`, `https://securetoken.googleapis.com`, `https://firebaseinstallations.googleapis.com`, and `https://white-gold-494421.firebaseapp.com` (`https://*.firebaseapp.com`).
- Synchronous `signInWithPopup` invocation preserves click user activation, `_authPopupInFlight` deduplicates popups, and benign cancellations (`auth/popup-closed-by-user`, `auth/cancelled-popup-request`, `auth/popup-blocked`) recover gracefully.

### 3. Gesture-Safe PDF Export & RTL BiDi Numeric Isolation
- Added `deliverPdfExport()` with synchronous cached-PDF fast path, `NotAllowedError` fallback download + `#wg-share-retry-bar`, and immediate `URL.revokeObjectURL()`.
- Wrapped invoice quantities, unit prices, discounts, and totals in isolated LTR spans (`.bill-ltr`, `.wg-ltr`, `UiFormatters.isolateLtr`) and normalized `-0` to `0`.

---

## Round 6 — Live-Only Firestore, Isolated IndexedDB Local Mode, Email/Password Auth & Safe Merge Pipeline

### 1. Live-Only Cloud Firestore (`memoryLocalCache()`)
- **Change:** Replaced `persistentLocalCache()` / `persistentMultipleTabManager()` with **`memoryLocalCache()`** in `assets/js/wg-firebase.js`.
- **Security & Privacy Impact:** Cloud account records are **no longer cached in browser IndexedDB**. Signing out or switching devices leaves zero stale cloud records persisted locally, and operators always read/write live server state (paired with real-time `online`/`offline` connectivity banners).

### 2. Isolated Local Mode (`white_gold_local_db`) & Strict `schemaVersion: 1` Validation
- **Change:** Added `assets/js/wg-local-db.js` backed by a separate IndexedDB database (`white_gold_local_db`).
- **Security Controls:**
  - Complete separation between Local Mode IndexedDB and Firebase Auth / Cloud Firestore.
  - All JSON imports are restricted to Local Mode entry and strictly validated against `schemaVersion: 1`, supported record types, and required fields — malformed or legacy unversioned payloads are rejected before entering state.
  - Tracks `dirtySinceExport`, pairs `beforeunload` warnings with mobile-safe in-app confirmation modals (`localConfirmModal`), and allows `schemaVersion: 1` JSON export in both Local and Login modes.
  - Removed Google Drive backup actions and logged-in JSON import from the active UI (`wg-views.js`), eliminating routine Drive OAuth scope elevation.

### 3. Non-Destructive Local → Account Merge Pipeline (`computeLocalToCloudMergePlan` / `commitLocalToCloudMerge`)
- **Change:** Added a 4-stage GitHub-style merge pipeline (scanning → conflicts → committing → done) when moving IndexedDB records into a signed-in account.
- **Security & Data Integrity Controls:**
  - Detects collisions by both **record ID** and **natural keys** (model name, bill number, customer name).
  - Requires explicit user resolution per conflict (**Keep account**, **Overwrite with local**, or **Keep both as copy** — copy disallowed for singleton `settings`).
  - **Zero cloud deletes:** The commit stage only performs validated creates/updates against owner-scoped `/users/{uid}/...` paths enforced by `firestore.rules`.
  - Prompts the user after completion whether to **clear** or **keep** the local IndexedDB copy (preventing accidental loss or unintended retention on shared devices).

### 4. Email/Password Auth, Account Profile & `auth/unauthorized-domain` UX
- **Change:** Added Firebase Email/Password Sign In, Sign Up, Forgot Password (`sendPasswordResetEmail`), and Account Profile display name updates (`updateProfile`) with provider-aware UI (password reset button shown only for password accounts).
- Added explicit UX guidance for `auth/unauthorized-domain` displaying the copyable current hostname and direct Firebase Console link without leaking secrets or stack traces.

### 5. Fresh Asset Delivery (`Cache-Control: no-store`) & Input Validation
- **Server Caching:** Updated `server.js` static response headers to send `Cache-Control: no-store` on `.js` and `.css` files (matching `index.html` and `/api/firebase-config`), ensuring clients immediately receive security and bug fixes instead of stale cached scripts.
- **Pricing Model Style Hex Validation:** Paired color pickers with `normalizeHexColor()` validating strict `#RRGGBB` format (`/^#[0-9A-F]{6}$/`) and rejecting invalid values before applying inline style tokens.

---

## Cumulative Remediation Summary

| Issue | Risk Level | Status | Round Fixed |
|---|---|---|---|
| XSS via unsanitized `innerHTML` | 🔴 High | ✅ Fixed (`escapeHtml()`) | Round 1 |
| Insecure password storage | 🔴 High | ✅ Fixed (managed by Firebase Auth) | Round 1 / 6 |
| Fake JWT accepted without signature check | 🔴 High | ✅ Fixed | Round 2 |
| Live OAuth token stored in `localStorage` | 🔴 High | ✅ Fixed | Round 2 |
| Cloud data left behind in browser offline cache | 🟡 Medium | ✅ Fixed (`memoryLocalCache()`) | Round 6 |
| Unvalidated JSON imports overwriting cloud records | 🟡 Medium | ✅ Fixed (`schemaVersion: 1` + non-destructive merge) | Round 6 |
| `'unsafe-eval'` in CSP / runtime Tailwind CDN | 🟡 Medium | ✅ Fixed (precompiled Tailwind CSS) | Round 4 |
| No CSRF nonce on legacy OAuth callback | 🟡 Medium | ✅ Fixed | Round 2 |
| Conflicting login screens (module vs app) | 🟡 Medium | ✅ Fixed | Round 2 |
| Missing Content Security Policy | 🟡 Medium | ✅ Fixed (updated for Firebase Auth/Firestore) | Round 1 / 5 |
| Missing Subresource Integrity (`html2pdf`, `xlsx`) | 🟡 Medium | ✅ Fixed | Round 1 |
| Tabnapping via `<base target="_blank">` | 🟡 Medium | ✅ Fixed | Round 1 |
| Session restore forced auth on landing page | 🟡 Medium | ✅ Fixed (`الإدارة` entry screen) | Round 3 |
| `session_timeout` causing silent data loss | 🟡 Medium | ✅ Fixed (`securitySessionTimeout`) | Round 2 |
| Exposed dotfiles / HTML fallback for missing `.js` | 🟡 Medium | ✅ Fixed (`server.js`) | Round 4 |
| Stale cached `.js`/`.css` assets after updates | 🟡 Medium | ✅ Fixed (`Cache-Control: no-store`) | Round 6 |
| `auth/unauthorized-domain` opaque sign-in failure | 🔵 Low | ✅ Hardened (hostname banner + Console link) | Round 6 |
| Dynamic share retry bar & blob URL retention | 🔵 Low | ✅ Hardened (`textContent` + `revokeObjectURL`) | Round 4 / 5 |
| Malformed hex color inputs in model styles | 🔵 Low | ✅ Hardened (`normalizeHexColor`) | Round 6 |
| Missing Permissions-Policy / nosniff / Referrer-Policy | 🔵 Low | ✅ Fixed | Round 1 |
| Motion accessibility (vestibular disorders) | 🔵 Low | ✅ Fixed | Round 1 |
| Heavy CDN scripts loaded synchronously | 🔵 Low | ✅ Fixed | Round 1 |

---

## Remaining Known Limitations

1. **`'unsafe-inline'` in CSP** — Still required while inline scripts and event handlers remain inside `index.html`. Eliminating it requires moving all inline scripts/handlers into external `.js` files with a nonce- or hash-based CSP.
2. **Dormant legacy Drive helpers & CSP entry** — Google Drive backup is removed from the active UI (`wg-views.js`), though a few unused legacy helper functions (`findOrCreateDriveFile`, `storageImportJSON` stub) and the `drive.google.com` entry in CSP `connect-src` remain in `index.html` and can be pruned during a future cleanup pass.
3. **Lazy-loaded `html2canvas` SRI** — `html2pdf.js` and `SheetJS` enforce SRI hashes, while `html2canvas.min.js` loads from CSP-allowlisted `cdnjs.cloudflare.com` without an `integrity` hash.
4. **Public Firebase client config** — `/api/firebase-config` and `window.__WG_FIREBASE_CONFIG__` contain only public Firebase Web identifiers protected by Google Cloud referrer restrictions and server-side `firestore.rules`.
5. **HTTP security headers on static hosts** — Headers unsupported in `<meta>` tags (such as `X-Frame-Options: DENY` or `Strict-Transport-Security`) must be configured at the reverse proxy or hosting layer.

---

## Google Cloud & Firebase Console Checklist

- **Authentication → Sign-in method:** Enable **Email/Password** and **Google** providers.
- **Authentication → Authorized Domains:** Include `localhost`, `whitegold.page`, and all active preview/deployment origins.
- **API Key Restrictions:** Restrict the browser Firebase API key to approved HTTP referrers in Google Cloud Console.
- **Firestore Rules:** Keep `firestore.rules` synchronized with the Android ruleset for project `white-gold-494421`, database `ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32`.
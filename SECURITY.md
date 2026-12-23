# Security Audit Report
## White Gold Factory Management System

This document tracks all security issues identified and their current remediation status across four rounds of hardening and architectural work.

---

## Round 1 — Initial Audit

### Critical Vulnerabilities

#### 1. Cross-Site Scripting (XSS)
- **Location:** All render functions (global).
- **Issue:** The application rendered HTML from user-controlled data via template literals with no sanitization. Fields such as company name, client name, category names, and bill notes were injected directly into `innerHTML`.
- **Risk:** 🔴 **High.** A crafted string like `<script>alert(1)</script>` entered as a client name would execute in any browser viewing that bill.
- **Status:** ✅ **FIXED** — All dynamic user-controlled outputs in render functions are now wrapped in `escapeHtml()`. Covered fields include:
  - `appState.companySettings.name / phone / address / footer`
  - `model.pricingModelName`
  - `bill.billNumber / billClientName`
  - `cat.name` in pricing tables
  - `item.category` in bill item tables and custom item labels
  - Customer names, phones, notes, and storage entry titles (`getEntryTitle()`)
  - Monthly analysis labels

#### 2. Insecure Password Storage
- **Location:** `localStorage` / `handleLogin`.
- **Issue:** User passwords were stored in plain text in browser `localStorage`.
- **Status:** ✅ **N/A** — The app was migrated to Google Identity Services (GIS) OAuth 2.0. No passwords are stored anywhere.

---

### Best Practice Improvements

#### 3. Content Security Policy (CSP)
- **Issue:** No CSP was defined, allowing any script or resource origin.
- **Status:** ✅ **IMPLEMENTED** — CSP `<meta>` tag now enforces:
  - `object-src 'none'` — blocks Flash/Java plugins
  - `base-uri 'self'` — prevents base tag injection attacks
  - `form-action 'self'` — prevents form-based data exfiltration
  - `frame-src https://accounts.google.com`
  - Strict `script-src`, `style-src`, `img-src`, and `connect-src` allowlists (`img-src 'self' data: https: blob:` supports locally rendered PNG export blobs)
  - **`'unsafe-eval'` eliminated:** Switching from the Tailwind Play CDN compiler to locally precompiled `assets/css/tailwind.css` removed `'unsafe-eval'` from `script-src`.

#### 4. Subresource Integrity (SRI)
- **Issue:** CDN-hosted scripts loaded without integrity checks.
- **Status:** ✅ **IMPLEMENTED (Partial on auxiliary lazy scripts)** — SRI `integrity` + `crossorigin="anonymous"` attributes are enforced on:
  - `html2pdf.bundle.min.js` (lazy-loaded)
  - `xlsx.full.min.js` (lazy-loaded)
  - **Tailwind CDN removed:** `cdn.tailwindcss.com` is no longer loaded at all (`assets/css/tailwind.css` is served locally).
  - Note: `accounts.google.com/gsi/client` does not serve CORS headers, making SRI technically unenforceable; the CSP `script-src` allowlist constrains its origin. `html2canvas.min.js` is lazy-loaded from `cdnjs.cloudflare.com` (constrained by CSP; adding an SRI hash is tracked as a minor hardening improvement).

#### 5. Tabnapping via `<base target="_blank">`
- **Issue:** A global `<base target="_blank">` allowed new pages to access `window.opener`, enabling the opened page to redirect the original tab.
- **Status:** ✅ **FIXED** — `<base target="_blank">` removed entirely. External links now carry `target="_blank" rel="noopener noreferrer"` individually where needed.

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
- **Issue:** Heavy CSS animations (mesh blobs, orb floats, glow pulses, stagger fades) can cause discomfort for users with vestibular disorders.
- **Status:** ✅ **IMPLEMENTED** — `@media (prefers-reduced-motion: reduce)` disables all animations, transitions, hover transforms, and stagger delays when the user's OS motion preference is set.

#### 8. Performance / Attack Surface Reduction
- **Issue:** Synchronous loading of large CDN scripts (`html2pdf` ~800 KB, `SheetJS` ~550 KB) ran on every page visit, increasing the window during which a network-level attacker could inject a script.
- **Status:** ✅ **IMPLEMENTED** — Heavy export/import libraries are lazy-loaded (`loadScriptOnce()`) only when first needed. Added `dns-prefetch` hints for CDN origins and reduced Google Fonts weights from 5 to 3.

---

## Round 2 — Security Module & Auth Patch

### Security Module (`Security guide/security-module.js`) — Full Replacement

| # | What was broken | What was fixed |
|---|---|---|
| SM-1 | `window.handleGoogleSignIn` decoded Google JWTs using `atob()` with no signature verification — a crafted fake JWT payload would have been accepted as a valid login | Removed entirely. The main app's `initTokenClient` OAuth flow does not use this callback |
| SM-2 | `REQUIRE_AUTH: true` caused the module to inject its own conflicting login screen over the main app's Google Drive auth flow | Set to `false` — authentication is handled entirely by the main app |
| SM-3 | Session timeout fired `window.location.reload()` silently, discarding any unsaved bill data | Now dispatches `CustomEvent('securitySessionTimeout')` so the main app's `logout()` function can handle it cleanly |
| SM-4 | `AuthManager.setUser()` expected a Google One Tap JWT payload object — an incompatible format with what the main app produces | Simplified to accept `{ email, name }` — fully compatible with the main app's user object |

### `index.html` Auth Patch — 9 Targeted Changes

| Change | Issue fixed | Risk before fix |
|---|---|---|
| **A** — New internal variables | Laid the foundation for the silent restore flow | — |
| **B** — `authManager.saveSession()` rewrite | Live Google access token was being stored in `localStorage` | Any XSS or compromised CDN script could steal a live Drive token and make API calls on the user's behalf |
| **C** — `validateToken()` helper | No mechanism to check whether a restored token had already expired (Google tokens expire after 1 hour) | Stale tokens caused silent Drive read/write failures with no useful error to the user |
| **D** — `initGoogleAuth()` error callback | The silent restore path had no GIS error handler — a GIS failure left the app stuck on a loading screen | Hung loading screen with no recovery path |
| **E** — `signInWithGoogle()` nonce | No CSRF protection on the OAuth callback | Any page that could invoke the token client could trigger `handleGoogleSignIn` unexpectedly |
| **F** — `tryRestoreSession()` | Page reload always fell back to `localStorage` mode, ignoring any previously authenticated Drive session | Users were forced to manually sign in on every page reload |
| **G** — `handleGoogleSignIn()` rewrite | Access token stored in `localStorage`; no nonce check; no silent-restore branch | Token theft via XSS; replay attacks on the callback |
| **H** — `buildDriveDataSdk()` split from `initDriveDataSdk()` | `initDriveDataSdk()` always called `findOrCreateDriveFile()` even when the file ID was already known from the restored session | One unnecessary Drive API call on every silent restore (quota waste + latency) |
| **I** — `init()` session restore block | No session restore on app startup | Users had to manually sign in on every page load even when a valid Google session was still active |

---

## Round 3 — Landing Page Architecture Fix

### Issue
The Round 2 patch placed the session restore block inside `init()`, which runs unconditionally on every page load — including for anonymous visitors who only want to view the public landing page. This caused a Google sign-in prompt to appear before the landing page rendered.

### Root Cause
Session restore was treated as a global startup concern rather than an admin-access concern. The public landing page and the admin dashboard have different authentication requirements.

### Fix Applied
- **`init()` change:** Startup session restore is disabled; `init()` renders the public landing page unconditionally with no auth check.
- **`handleAdminAccess()`:** Session restore runs only when the user explicitly clicks **"دخول الإدارة"**, falling back to the login screen if silent restore fails.

### Security Impact
This change does not weaken any security control. The admin dashboard still requires a valid Google access token, while anonymous visitors never initiate an OAuth session flow.

---

## Round 4 — Static Build, Safe DOM Morphing, Export Delivery & Server Hygiene

### 1. Precompiled Tailwind CSS (`assets/css/tailwind.css`)
- **Change:** Replaced the runtime Tailwind Play CDN `<script>` with a locally compiled static CSS bundle (`tailwind.config.js` → `assets/css/tailwind.css`).
- **Security Impact:** Eliminated third-party CDN script execution on startup and allowed removal of `'unsafe-eval'` from the Content Security Policy.

### 2. Gesture-Safe PNG Export & Safe Floating UI (`deliverPngExport` / `#wg-share-retry-bar`)
- **Change:** Unified PNG delivery for Pricing Models and Bills (`deliverPngExport()`, 240s share timeout, Bill View renderer preload & PNG blob cache). When delayed exports hit `NotAllowedError` due to expired browser user gestures, the file downloads automatically and displays `#wg-share-retry-bar` outside `#app`.
- **Security Controls:**
  - `#wg-share-retry-bar` is built strictly via `document.createElement()` + `textContent` + `addEventListener` (zero dynamic HTML string concatenation).
  - `triggerBlobDownload()` revokes temporary `blob:` object URLs immediately after click (`URL.revokeObjectURL()`), preventing stale blob handle retention in memory.
  - Pending share payloads (`window._pendingPngShare`) are cleared on share success, abort, timeout, or bar dismissal.

### 3. Persistent Shell, Key-Aware DOM Morphing & Auth Banner Isolation (`morphHtmlInto`, `syncReauthBannerDom`)
- **Change:** Replaced destructive full-shell `#app.innerHTML` re-renders with a persistent dashboard shell (`#wg-dashboard-shell`) and key-aware in-place DOM morphing (`morphHtmlInto`).
- **Security & Reliability Impact:**
  - Drive token expiry (`handleDriveAuthError()`) updates only `#wg-reauth-slot` via `syncReauthBannerDom()`, alerting the operator immediately without resetting active work or touching stored credentials.
  - Uncontrolled inputs retain user edits safely while controlled fields sync attributes cleanly without bypassing `escapeHtml()` template sanitization.

### 4. Express Static Server Hardening (`server.js`)
- **Change:** Added a lightweight Express static server (`server.js`) for local/containerized deployments on port `3000`.
- **Security Controls:**
  - Configures `express.static(..., { dotfiles: 'ignore' })` so hidden files (`.env*`, `.vscode/`, `.bolt/`, `.aistudio/`) are never served over HTTP.
  - Returns explicit `404 Not Found` (`text/plain`) for missing `/_sdk/*` endpoints and any non-existent path with a file extension instead of falling back to `index.html` (preventing HTML-as-JS MIME confusion).

---

## Cumulative Remediation Summary

| Issue | Risk Level | Status | Round Fixed |
|---|---|---|---|
| XSS via unsanitized `innerHTML` | 🔴 High | ✅ Fixed | Round 1 |
| Insecure password storage | 🔴 High | ✅ N/A — replaced by GIS OAuth | Round 1 |
| Fake JWT accepted without signature check | 🔴 High | ✅ Fixed | Round 2 |
| Live OAuth token stored in `localStorage` | 🔴 High | ✅ Fixed | Round 2 |
| `'unsafe-eval'` in CSP / runtime Tailwind CDN | 🟡 Medium | ✅ Fixed (precompiled Tailwind CSS) | Round 4 |
| No CSRF nonce on OAuth callback | 🟡 Medium | ✅ Fixed | Round 2 |
| Conflicting login screens (module vs app) | 🟡 Medium | ✅ Fixed | Round 2 |
| Missing Content Security Policy | 🟡 Medium | ✅ Fixed | Round 1 |
| Missing Subresource Integrity (`html2pdf`, `xlsx`) | 🟡 Medium | ✅ Fixed | Round 1 |
| Tabnapping via `<base target="_blank">` | 🟡 Medium | ✅ Fixed | Round 1 |
| Session restore forced auth on landing page | 🟡 Medium | ✅ Fixed | Round 3 |
| Stale token causing silent Drive failures | 🟡 Medium | ✅ Fixed | Round 2 |
| No session restore on page reload | 🟡 Medium | ✅ Fixed | Round 2 |
| Silent restore had no error handler | 🟡 Medium | ✅ Fixed | Round 2 |
| `session_timeout` causing data loss | 🟡 Medium | ✅ Fixed | Round 2 |
| Exposed dotfiles / HTML fallback for missing `.js` | 🟡 Medium | ✅ Fixed (`server.js`) | Round 4 |
| Dynamic share retry bar & blob URL retention | 🔵 Low | ✅ Hardened (`textContent` + `revokeObjectURL`) | Round 4 |
| Unnecessary Drive API call on restore | 🔵 Low | ✅ Fixed | Round 2 |
| Missing Permissions-Policy / nosniff / Referrer-Policy | 🔵 Low | ✅ Fixed | Round 1 |
| Motion accessibility (vestibular disorders) | 🔵 Low | ✅ Fixed | Round 1 |
| Heavy CDN scripts loaded synchronously | 🔵 Low | ✅ Fixed | Round 1 |

---

## Remaining Known Limitations

These are architectural constraints of a client-side application with optional static hosting:

1. **`'unsafe-inline'` in CSP** — Still required because application logic and event handlers live inside `index.html`. Eliminating it requires extracting inline scripts/handlers into external `.js` files with a nonce- or hash-based CSP.

2. **Lazy-loaded CDN scripts (`html2canvas` SRI & CDN trust)** — `html2pdf.js` and `SheetJS` include SRI hashes, whereas `html2canvas.min.js` currently loads via CSP-allowlisted `cdnjs.cloudflare.com` without an `integrity` hash. Access tokens live strictly in memory, limiting `localStorage` exposure if a CDN were compromised.

3. **Legacy Drive file reference & Firebase public config** — `wg_drive_id` is used only when invoking optional manual Drive JSON backups. Firebase web config served from `/api/firebase-config` contains only public client identifiers protected by Google Cloud referrer restrictions and `firestore.rules`.

4. **Security Rules enforcement** — All Firestore reads/writes are enforced server-side by `firestore.rules` (`isOwner(userId)` + strict schema/type/size checks) alongside client-side business validation.

5. **HTTP security headers on static hosts** — Headers that cannot be enforced via `<meta>` tags (such as `X-Frame-Options: DENY` or `Strict-Transport-Security`) must be configured at the reverse proxy or hosting layer when deploying outside the bundled server.

---

## Round 5 — Cloud Firestore Migration, Rules Parity & CSP Hardening

### 1. Owner-Scoped Cloud Firestore (`firestore.rules`, `firebase-blueprint.json`, `assets/js/wg-firebase.js`)
- **Change:** Migrated application persistence from Google Drive flat JSON sync to modular Firebase Web SDK **v13.5.1** (`firebase-app.js`, `firebase-auth.js`, `firebase-firestore.js`) with multi-tab IndexedDB offline persistence (`experimentalAutoDetectLongPolling: true`) against named database `ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32`.
- **Security Controls:**
  - Strict owner isolation (`isOwner(userId)`) under `/users/{uid}/...` across all 7 collections (`pricingModels`, `bills`, `customers`, `settings`, `fabricProfiles`, `sewingProfiles`, `costingEntries`), aligned verbatim with the Android app's live `firestore.rules`.
  - Document IDs are sanitized (`^[a-zA-Z0-9_\-]+$`), timestamps enforce `createdAt`/`updatedAt <= request.time`, numeric fields and string lengths are bounded client-side before write to match rule invariants (`exportFontSize` as string, integer `sizes`, `billTotal >= 0`, `costingEntries` without unallowlisted fields).
  - `server.js` injects public Firebase Web identifiers into `window.__WG_FIREBASE_CONFIG__` on `index.html` and serves `/api/firebase-config` with `Cache-Control: no-store`, while `wg-firebase.js` falls back cleanly to `DEFAULT_FIREBASE_CONFIG` on static hosts so `.env.example` stays secret-free and `/api/firebase-config` 404s are eliminated.
  - `testConnection()` checks `navigator.onLine`, retries transient offline handshakes once to allow long-polling auto-detection, and re-checks on the `online` event without reporting false configuration errors for valid configs.
  - Google Drive OAuth access tokens (`drive.file` for one-way JSON backup only) are never persisted to `localStorage` and are revoked on sign-out.

### 2. Content Security Policy Update & Popup Sign-In Hardening (`index.html`, `assets/js/wg-firebase.js`)
- **Fix:** Updated CSP `script-src`, `connect-src`, and `frame-src` to permit `https://www.gstatic.com`, `https://firestore.googleapis.com`, `wss://firestore.googleapis.com`, `https://identitytoolkit.googleapis.com`, `https://securetoken.googleapis.com`, `https://firebaseinstallations.googleapis.com`, and `https://white-gold-494421.firebaseapp.com` (`https://*.firebaseapp.com`) so Firebase Auth popup and Firestore real-time streams execute cleanly without CSP blocks.
- Added graceful readiness waiting (`waitForWGFirebase`), synchronous `signInWithPopup` invocation to preserve browser user activation, `_authPopupInFlight` duplicate-popup deduplication, and non-error handling for `auth/popup-closed-by-user`, `auth/cancelled-popup-request`, and `auth/popup-blocked`.

### 3. Gesture-Safe PDF Export & RTL BiDi Numeric Isolation (`deliverPdfExport`, `bill-ltr`)
- **PDF Share Hardening:** Added `deliverPdfExport()` with a synchronous cached-PDF fast path in `shareBill()`, `NotAllowedError` gesture detection (downloads the `.pdf` automatically and displays safe `textContent`-constructed `#wg-share-retry-bar` instead of failing noisily), and immediate `URL.revokeObjectURL()` cleanup.
- **BiDi Display Integrity:** Wrapped invoice item prices, quantities, discounts, and totals in isolated LTR spans (`.bill-ltr`, `.wg-ltr`, `UiFormatters.isolateLtr`) and guarded `-0` formatting so negative discounts never visually flip signs (`-250` vs `250-`) inside Arabic RTL tables.

---

## Google Cloud & Firebase Console Checklist

- **Authentication → Authorized Domains:** Include `localhost`, `whitegold.page`, and your AI Studio dev/shared origins.
- **API Key Restrictions:** Restrict the browser Firebase API key to approved HTTP referrers in Google Cloud Console.
- **Firestore Rules:** Keep `firestore.rules` synchronized with the Android ruleset for database `ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32`.
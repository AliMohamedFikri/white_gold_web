# White Gold Factory Management System
# نظام إدارة مصنع الذهب الأبيض للملابس

![Version](https://img.shields.io/badge/version-3.2-blue.svg)
![Status](https://img.shields.io/badge/status-active-success.svg)
![Platform](https://img.shields.io/badge/platform-web-orange.svg)
![License](https://img.shields.io/badge/license-private-green.svg)

---

## Overview

The **White Gold Factory Management System** is a single-page Arabic RTL web application for clothing factory operations. Built with HTML5, CSS3, and modular vanilla JavaScript (`index.html`, `assets/js/wg-engine.js`, `assets/js/wg-local-db.js`, `assets/js/wg-views.js`, `assets/js/wg-firebase.js`), it is served by a lightweight Express server (`server.js` on port `3000`, injecting public Firebase config and setting `Cache-Control: no-store` on HTML/JS/CSS) or hosted statically.

The application supports two strictly separated workspaces from the **الإدارة** entry screen:
- **Account Mode (Cloud Live-Only):** **Firebase Authentication** (Email/Password Sign In, Sign Up, Password Reset, and Google Sign-In) with **online-only Cloud Firestore** (`memoryLocalCache()` — no offline Firestore cache) matching the Android app's schema and `firestore.rules`.
- **Local Mode (IndexedDB):** Completely isolated browser database (`white_gold_local_db`) supporting resume, seed data (`بيانات تجريبية`), versioned JSON upload/export (`schemaVersion: 1`), unsaved-export warnings (`beforeunload` + mobile-safe in-app confirmation modal), and a **GitHub-style 4-stage non-destructive Local → Account merge pipeline**.

The interface is fully RTL (right-to-left) with isolated LTR spans for western numbers, negative discounts, emails, hex colors, and canonical model keys. It includes a public landing page, 4-tab management dashboard (`الرئيسية`, `التسعير`, `الفواتير`, `العملاء`), unified 3-layer Single/Bulk pricing updates, compact segmented pricing model style customization with hex inputs, fabric/sewing costing calculators, invoicing with PNG/PDF sharing and printing, customer management, and Settings (Account, Appearance, Model Styles, and minimal Storage & JSON v1 Backup).

---

## Architecture

| Layer | Technology |
|-------|-----------|
| Frontend | HTML5, CSS3, Vanilla JavaScript (`index.html`, `assets/js/wg-engine.js`, `assets/js/wg-views.js`) |
| Styling | Precompiled Tailwind CSS (`assets/css/tailwind.css`) + adaptive Light/Dark theme sheet (`assets/css/wg-theme.css`) |
| Icons | Centralized inline SVG icon library (`assets/icons.js` — `WGIcon`) |
| Server / Static Host | Express server (`server.js` on port `3000`, injecting `window.__WG_FIREBASE_CONFIG__`, `/api/firebase-config`, `Cache-Control: no-store` for HTML/JS/CSS) |
| Cloud Database (Live-Only) | Cloud Firestore (named DB `ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32`, `memoryLocalCache()` — strictly online-only) |
| Local Mode Storage | Isolated browser IndexedDB (`white_gold_local_db` via `assets/js/wg-local-db.js`) with `schemaVersion: 1` JSON validation/export |
| Authentication | Firebase Authentication v13.5.1 ESM (Email/Password Sign In, Sign Up, Forgot Password, Google Sign-In via `signInWithPopup`) |
| Model PNG Export | Direct HTML5 `<canvas>` Renderer (`drawModelToCanvas`) |
| Bill PNG Export | `html2canvas` (lazy-loaded + preloaded in background on Bill View) |
| Bill PDF Export | `html2pdf.js` (lazy-loaded with SRI) |
| Excel Import / Export | SheetJS / `xlsx` (lazy-loaded with SRI) |
| Font | Cairo (Google Fonts — weights `400`, `600`, `700`, `800`) |

---

## Features

### 1. Landing Page & Entry Flow (Public)

The landing page is fully public — no login is required or prompted on load.

- **Hero section** with animated visuals, company branding, tagline, and primary call to action
- **Products showcase**, **About Us (من نحن)** bento cards, and **Contact section (تواصل معنا)**
- **Entry flow:** Landing page → **`الإدارة`** button → Auth & Mode screen offering:
  - **Login Mode:** Email/Password Sign In, Create Account (Sign Up), Forgot Password, or Google Sign-In (`signInWithPopup`)
  - **Local Mode:** Resume existing IndexedDB workspace, start with Seed Data (`بيانات تجريبية`), or upload a validated `schemaVersion: 1` JSON file

### 2. Authentication, Live-Only Cloud & Account Profile

- **Firebase Authentication (`v13.5.1` ESM)** supporting Email/Password and Google Sign-In with synchronous popup handling and duplicate-popup deduplication (`_authPopupInFlight`)
- **Authorized-domain recovery UX:** When `auth/unauthorized-domain` occurs (for example on dynamic preview hosts), the auth screen shows a clear banner with the copyable hostname and a direct link to Firebase Console
- **Strictly live-only Cloud Firestore:** Uses `memoryLocalCache()` with **no** IndexedDB offline cache so account screens always reflect live server data; `online`/`offline` listeners surface real-time connectivity alerts clearly
- **Account Profile (`Settings → الحساب`):** Edit display name (`updateProfile`), send a password reset email (`sendPasswordResetEmail` for password accounts), view auth provider label, track/renew the 90-day session indicator, and sign out cleanly
- **Inactivity timeout:** 30-minute timer dispatches `CustomEvent('securitySessionTimeout')` for clean logout

### 3. Local Mode (IndexedDB) & Versioned JSON (`schemaVersion: 1`)

- **Isolated IndexedDB database:** `white_gold_local_db` (managed by `assets/js/wg-local-db.js`) keeps Local Mode completely separate from Firebase/Firestore
- **Three entry options:** Resume saved local workspace, load sample data (`بيانات تجريبية`), or import a JSON file
- **Strict `schemaVersion: 1` validation:** JSON uploads are validated on import (envelope version, record types, and required fields); invalid or unversioned files are rejected clearly with actionable feedback
- **Export JSON (`schemaVersion: 1`) in both modes:** Available from **Settings → التخزين والنسخ الاحتياطي** in both Local Mode and Login Mode (logged-in JSON import is intentionally disabled — import is performed via Local Mode so the safe merge pipeline can protect existing cloud records)
- **Unsaved-changes protection:** Tracks `dirtySinceExport`, attaches a `beforeunload` warning when local edits haven't been exported, and pairs it with a mobile-safe in-app confirmation modal (`localConfirmModal`) offering one-tap JSON export before destructive resets or leaving Local Mode

### 4. GitHub-Style 4-Stage Local → Account Merge Pipeline

After signing in while local IndexedDB data exists (or choosing to upgrade from Local Mode inside Settings), users can move local data to their cloud account safely:

1. **Scanning:** Reads IndexedDB records and live cloud Firestore records (`computeLocalToCloudMergePlan`)
2. **Conflicts:** Flags collisions by **record ID** and **natural keys** (e.g., model name, bill number, customer name), waiting for user resolution per conflict:
   - **Keep account** (skip local record)
   - **Overwrite with local** (replace account record)
   - **Keep both as copy** (saves local record with a new copy ID/key; unavailable for singleton `settings`)
3. **Committing:** Applies approved creates/updates (`commitLocalToCloudMerge`) — **strictly non-destructive (zero cloud deletes)**
4. **Done:** Summarizes merged results and asks the user whether to **clear** or **keep** the local IndexedDB copy

### 5. Navigation & Dashboard (`لوحة التحكم`)

- **4 primary tabs:** `الرئيسية` (Dashboard), `التسعير` (Pricing), `الفواتير` (Bills), `العملاء` (Customers)
- **Adaptive shell:** Bottom Navigation Bar on mobile (`< 840px`) and Navigation Rail on the right/start edge in RTL desktop (`>= 840px`)
- **Settings access:** Reached from the header icon (mobile) or rail footer (desktop)
- **Dashboard highlights:** Summary KPI cards (pricing models, bills, sales total), quick-create bill button, recent bills list with LTR-isolated totals, Monthly Analysis view, and live Cloud / Local status badge

### 6. Pricing Models (`التسعير`) & Unified 3-Layer Price Update Pipeline

- Full CRUD + archive/restore lifecycle for pricing matrices (`active` vs. `archived` tabs)
- **3-Field Auto Model Name Builder:** Canonical storage keys `<Code>_<DD-MM>[_<Tag>]` mapped to Arabic display labels (`A` = `علبة 1`, `B` = `علبة 2`, `C` = `كيس 1`, `D` = `كيس 2`)
- Size labels display standard tags before numeric sizes (`S 42` … `5XL 56`)
- Multi-file Excel import (`.xlsx` / `.xls` via lazy-loaded SheetJS with SRI)
- **Unified 3-Layer Price Update Pipeline (`#wg-adjust-pipeline-host`):**
  - Combined modal supporting both **Single** and **Bulk** modes with an RTL sliding header switch
  - **Single mode:** Cumulative stacked adjustment rules (global percentage rule + category/size-range fixed or percentage rules), live diff preview, date-only rename (Type & Tag locked), saves as a new dated model leaving the original unchanged
  - **Bulk mode:** Global percentage rule applied across selected active models with shared `DD-MM` date-only target previews
- **Global PNG Export Quality (`2x` / `3x` / `5x`):** Stored in `localStorage` (`wg_export_png_quality`), synced across Pricing, Model View, and Bill View
- **Direct `<canvas>` PNG export & share** routed through `deliverPngExport()`
- **Grouped Hairline List Screens, Pointer Drag Handle & Emerald Timeline:**
  - **Pricing Models (`إدارة الأسعار`)**, **Invoices (`الفواتير`)**, and **Customers (`العملاء`)** render as single rounded `18px` grouped surfaces with inset hairline dividers, neutral `tabular-nums` totals, `•`-separated metadata, max 1 tonal badge per row, Invoices customer-first Line 1 + `الأحدث` / `الأعلى` sort toggle, Pricing `4px` theme accent bars with clean Arabic titles, neutral `"ال"`-skipping customer avatars, and `116px+` FAB bottom clearance
  - **Column Manager (`=`) Pointer Drag Handle:** Mouse/touch pointer capture strictly on the two-line handle (`44×44px`, `touch-action: none`), clamped above the fixed crimson `المقاس` anchor row, `dir="ltr"` left-to-right preview strip, blank/duplicate guards, and two-click confirm when deleting a priced column in Edit Mode
  - **Profile Timeline Active Highlight:** Newest active point uses emerald (`--wg-emerald` / `--wg-success-*`) across Light and Dark modes with `DESC` default sort and zero `نقطة X` badges

### 7. Bills & Invoicing (`الفواتير`)

- **4-step bill creation flow:** select pricing model → select package/piece count system → enter/select customer → add items
- **Multi-model bill persistence:** Each non-custom bill item optionally stores `mid`/`mn` so a single invoice spans multiple pricing models cleanly without losing per-item model grouping or prices
- Automatic package ↔ piece unit conversion; piece-unit prices formatted to 1 decimal place
- Standard items, custom items, and negative-price discount lines
- **RTL BiDi numeric isolation:** Quantities, unit prices, discounts (`-250`), and totals render inside isolated LTR spans (`.bill-ltr` / `.wg-ltr` / `UiFormatters.isolateLtr`)
- Print-optimized view plus gesture-safe **PDF (`html2pdf.js`)** and **PNG (`html2canvas`)** exports with automatic download and one-tap **`#wg-share-retry-bar`** (**"مشاركة الآن"**) if delayed rendering expires the browser gesture window

### 8. Customers (`العملاء`)

- Create, edit, and delete customers with optional default pricing model assignment
- **Customer Detail view:** Aggregates model usage across every model in multi-model bills (`usedModels`), adds **`عرض الفواتير (N)`** filtering with smooth scroll to invoice history, active filter reset chip, and `متعدد (N)` badges on multi-model rows

### 9. Settings, Pricing Model Styles & Minimal Storage

Settings is organized into focused sub-pages reachable from the header icon (mobile) or rail footer (desktop):

- **الحساب (Account):** Display name edit, password reset email (for Email/Password accounts), auth provider label, 90-day session indicator/renewal, sign out
- **المظهر (Appearance):** Light / Dark / System mode (UI only — exports always remain light/print-isolated)
- **ألوان تصدير نماذج التسعير (Pricing Model Styles):**
  - Compact **segmented top tab bar** (`A`, `B`, `C`, `D`, `افتراضي`) with live accent swatch dots
  - **Single active style editor** with paired native color picker + validated LTR `#RRGGBB` hex inputs (`.is-invalid` feedback for malformed codes)
  - Larger **export-isolated live preview table** (`.wg-export-isolated`) updating in real time
  - Per-theme reset, reset-all action, and auto-save
- **التخزين والنسخ الاحتياطي (Minimal Storage & Backup):**
  - Workspace mode status (Live Cloud vs. Local IndexedDB), record counts by type
  - **Export JSON (`schemaVersion: 1`)** in both Local and Login modes
  - **Upgrade / Move Local Data to Account** trigger launching the 4-stage merge pipeline
  - Clear Local Data (with confirmation guard) and archived pricing models restore list
- **الشركة والشعار (Company & Logo):** Company name, phone, address, footer, and centralized logo (`assets/Logo white gold-Final-2.svg` via `bill_templates/logo_data_uri.js`, overridable by user upload)

### 10. Brand Design System Summary

- **Brand Identity:** White Gold · الذهب الأبيض (`assets/Logo white gold-Final-2.svg` on white tile with subtle gold ring)
- **Palette (Light / Dark):** Crimson `#A6181E` / `#E04F55` (solid buttons `#A6181E` / `#C62828`), Gold `#FFD700` / `#D9A300`, Warm Cotton `#F3EEE8` / Espresso-Charcoal `#141211`, Surface `#FFFFFF` / `#211E1C`
- **Typography:** **Cairo** (`400`, `600`, `700`, `800`) with tabular numerals and monospace strictly for hex codes / technical IDs
- **Export Isolation:** Fixed light/print export palettes never invert when switching app UI to Dark Mode
- Full Android Jetpack Compose token parity (`Color.kt`, `Theme.kt`, `Shape.kt`, `Type.kt`) is documented in [`ANDRIOD_SYNC_CHANGES.md`](ANDRIOD_SYNC_CHANGES.md) and the project Brand Kit.

---

## Project Structure

```
white_gold_web/
├── index.html                              # Main SPA entry point, modals & theme editors
├── server.js                               # Express server (port 3000, no-store, /api/firebase-config)
├── package.json                            # Dependencies and npm scripts (start, dev, build, lint)
├── firebase-blueprint.json                 # Firestore collections schema blueprint
├── firestore.rules                         # Cloud Firestore security rules parity with Android
├── tailwind.config.js                      # Tailwind CSS build configuration
├── tailwind.input.css                      # Tailwind CSS entry file
├── Data/
│   ├── DRIVE_JSON_SCHEMA.md                # JSON v1 envelope & isolated IndexedDB Local Mode schema
│   └── FIRESTORE_SCHEMA.md                 # Live-only Cloud Firestore schema & rules parity matrix
├── README.md                               # Project documentation
├── SECURITY.md                             # Security audit and hardening report (Rounds 1–6)
├── ANDRIOD_SYNC_CHANGES.md                 # Web ↔ Android parity guide & Brand Kit tokens
├── assets/
│   ├── js/
│   │   ├── wg-engine.js                    # Pricing, costing & session calculation engine
│   │   ├── wg-local-db.js                  # Isolated IndexedDB Local Mode & JSON v1 validator
│   │   ├── wg-views.js                     # Unified Arabic RTL dashboard, auth & merge pipeline UI
│   │   └── wg-firebase.js                  # Firebase v13.5.1 Auth, live-only Firestore & merge engine
│   ├── css/
│   │   ├── tailwind.css                    # Precompiled Tailwind utility styles
│   │   └── wg-theme.css                    # Light/Dark tokens, auth, pipeline & model-style CSS
│   ├── Logo white gold-Final-2.svg         # Default company logo
│   ├── og-preview.png                      # Open Graph share image
│   ├── icons.js                            # SVG icon helper library (WGIcon)
│   ├── png/                                # Category icons
│   └── pricing_models/                     # Sample Excel pricing spreadsheets
├── bill_templates/
│   ├── logo_data_uri.js                    # Centralized default logo URI
│   ├── template_v7.js                      # v7 bill template (default)
│   └── template_fallback.js                # Fallback bill template
└── Security guide/                         # Historical security hardening guide & security-module.js
```

---

## Data Format

### Export Envelope (`schemaVersion: 1`)

```json
{
  "schemaVersion": 1,
  "app": "white-gold",
  "exportedAt": "2026-12-24T12:00:00.000Z",
  "source": "local",
  "data": []
}
```

### Pricing Model

```json
{
  "type": "pricingModel",
  "pricingModelName": "A_25-10_حريمي",
  "__backendId": "1714000000000",
  "pricingModelData": "{\"sizes\":[44,46,48,50,52,54],\"unitSystem\":\"package\",\"categories\":[{\"name\":\"سليب\",\"prices\":[{\"size\":44,\"price\":45},{\"size\":46,\"price\":50}]}]}"
}
```

### Bill (with Optional Per-Item Multi-Model Fields)

```json
{
  "type": "bill",
  "bn": "INV-1714000000000",
  "bd": "2026-12-22T12:00:00.000Z",
  "bc": "أحمد محمد",
  "mi": "model_id_primary",
  "mn": "A_25-10_حريمي",
  "unitSystem": "piece",
  "displayUnitSystem": "piece",
  "bi": [
    { "n": "سليب", "c": 0, "s": 46, "q": 2, "p": 65.00, "mid": "model_id_1", "mn": "A_25-10_حريمي" },
    { "n": "بنطلون قماش", "s": -1, "q": 4, "p": 115.00 },
    { "n": "خصم - نقدي", "s": -1, "q": 1, "p": -50.00 }
  ],
  "bt": 540.00,
  "__backendId": "1714000000001"
}
```

---

## Getting Started

### Requirements
- A modern browser (Chrome, Edge, Firefox, Safari)
- Node.js `>=18` when running the bundled Express server (`server.js` on port `3000`)
- An email/password or Google account (for **Login Mode** Cloud Firestore sync; not needed for **Local Mode**)

### Run Locally
1. Install dependencies: `npm install`
2. Start the server: `npm start` (or `npm run dev`)
3. Open `http://localhost:3000`
4. Click **`الإدارة`** on the landing page, then choose:
   - **Login Mode:** Sign in with Email/Password or Google (live Cloud Firestore)
   - **Local Mode:** Resume IndexedDB data, click **`بيانات تجريبية`**, or upload a `schemaVersion: 1` JSON file

### Firebase Console Configuration (for Login Mode)
1. **Authentication → Sign-in method:** Enable **Email/Password** and **Google** providers.
2. **Authentication → Authorized Domains:** Add `localhost`, `whitegold.page`, and any preview/deployment hostname.
3. **Cloud Firestore:** Keep `firestore.rules` deployed on project `white-gold-494421` (database `ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32`).

### Hosting Notes
- Run with `npm run build` + `npm start` (Express serves static files with dotfiles ignored, `Cache-Control: no-store` on HTML/JS/CSS, and `/api/firebase-config`).
- Note: Current cache-busting query versions in `index.html` are `wg-theme.css?v=20261224b`, `wg-engine.js?v=20261223a`, `wg-local-db.js?v=20261223d`, `wg-views.js?v=20261224b`, and `wg-firebase.js?v=20261223d`.

---

## Technology Stack

| Library / Tool | Purpose | Loading |
|---------|---------|---------|
| Tailwind CSS (compiled) | Utility-first styling (`assets/css/tailwind.css`) | Local static stylesheet |
| `wg-theme.css` | Light/Dark design tokens, auth, pipeline & model styles | Local static stylesheet |
| `WGIcon` (`assets/icons.js`) | Crisp SVG UI icons | Local static script |
| Express (`server.js`) | Node.js static host (port `3000`, `no-store`, `/api/firebase-config`) | Node server |
| IndexedDB (`wg-local-db.js`) | Isolated Local Mode persistence & JSON v1 validation | Browser-native API |
| Firebase Auth & Firestore | Email/Password + Google auth & live-only sync (`memoryLocalCache`) | Official gstatic CDN ESM (`v13.5.1`) |
| `html2pdf.js` | Invoice PDF generation | CDN (lazy + SRI) |
| `html2canvas` | Invoice PNG capture | CDN (lazy + preloaded on Bill View) |
| SheetJS (`xlsx`) | Excel import/export | CDN (lazy + SRI) |
| Cairo Font | Arabic typography | Google Fonts |

---

## Usage Notes

- **Cloud Mode is strictly online-only:** Firestore uses `memoryLocalCache()` — edits require an active internet connection. Use **Local Mode** (IndexedDB) for offline/sandbox work, then export JSON v1 or run the **Local → Account merge pipeline** when online.
- **No Google Drive backup in active UI:** Export/import uses standardized `schemaVersion: 1` JSON files.
- **Safe upgrades:** Moving Local Mode records into a cloud account never deletes existing cloud data; conflicts are flagged explicitly for manual resolution.
- **PNG Export Quality (`2x`, `3x`, `5x`)** is saved globally in `localStorage` and applies only to PNG exports (Bill PDF keeps its default settings).

---

## License

This project is licensed for private use by White Gold Factory.
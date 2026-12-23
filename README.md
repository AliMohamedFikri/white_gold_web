# White Gold Factory Management System
# نظام إدارة مصنع الذهب الأبيض للملابس

![Version](https://img.shields.io/badge/version-3.2-blue.svg)
![Status](https://img.shields.io/badge/status-active-success.svg)
![Platform](https://img.shields.io/badge/platform-web-orange.svg)
![License](https://img.shields.io/badge/license-private-green.svg)

---

## Overview

The **White Gold Factory Management System** is a comprehensive single-page Arabic web application for clothing factory operations. Built with HTML5, CSS3, and vanilla JavaScript modules (`index.html`, `assets/js/wg-engine.js`, `assets/js/wg-views.js`, `assets/js/wg-firebase.js`), it runs via the bundled Express server (`server.js` on port `3000`, serving `/api/firebase-config`) or statically, backed by **Firebase Authentication** and **Cloud Firestore** (real-time sync + IndexedDB offline persistence matching the Android client), with optional one-way Google Drive JSON backups and `localStorage` preview/offline fallback.

The entire interface is fully RTL (right-to-left) with isolated LTR spans for western numbers, negative discounts, and model keys. It combines a public-facing landing page, an authenticated management dashboard, pricing matrix tooling with cumulative adjustments, fabric/sewing costing calculators, professional billing with PNG/PDF sharing and printing, customer management, and company branding options.

---

## Architecture

| Layer | Technology |
|-------|-----------|
| Frontend | HTML5, CSS3, Vanilla JavaScript (`index.html`) |
| Styling | Precompiled Tailwind CSS (`assets/css/tailwind.css`), Custom CSS (Glassmorphism, Mesh gradients, Animations) |
| Icons | Centralized inline SVG icon library (`assets/icons.js` — `WGIcon`) |
| Server / Static Host | Express server (`server.js` on port `3000`, injecting `window.__WG_FIREBASE_CONFIG__` + serving `/api/firebase-config`) or static HTTPS host (`whitegold.page` fallback) |
| Real-Time Cloud DB | Cloud Firestore (named DB `ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32`, offline persistence enabled) |
| One-Way Cloud Backup | Google Drive API v3 (optional one-way JSON backup upload only) |
| Local Storage | `localStorage` / IndexedDB (Firebase persistent local cache + preview fallback) |
| Auth | Firebase Authentication (`signInWithPopup` via Google, SDK `v13.5.1` ESM) |
| Model PNG Export | Direct HTML5 `<canvas>` Renderer (`drawModelToCanvas`) |
| Bill PNG Export | `html2canvas` (lazy-loaded + preloaded in background on Bill View) |
| Bill PDF Export | `html2pdf.js` (lazy-loaded) |
| Excel Import / Export | SheetJS / `xlsx` (lazy-loaded) |
| Font | Cairo (Google Fonts, Arabic-optimized) |

---

## Features

### 1. Landing Page (Public)

The landing page is the first thing visitors see. It is fully public — no login is required or prompted. It serves as both a marketing page and the entry point to the management system.

- **Hero section** with animated orbs, grid overlay, and gradient backgrounds
- **Company branding** (logo, name, tagline)
- **Responsive navigation** with mobile hamburger menu (updated in-place without flashing)
- **Products showcase** displaying factory categories with image icons from `assets/png/`
- **About Us (من نحن)** — Bento grid layout with company statistics and feature cards
- **Contact section (تواصل معنا)** — phone number, address, and WhatsApp link
- **Admin entry button** — triggers session restore attempt before navigating to dashboard

### 2. Authentication & Session Recovery

- **Google Sign-In** via **Firebase Authentication** (`signInWithPopup` invoked synchronously inside the click gesture with in-flight deduplication and non-error recovery if the popup is closed or blocked, SDK `v13.5.1` ESM)
- **Session persistence** — handled natively by Firebase Auth (`onAuthStateChanged`) plus Cloud Firestore multi-tab IndexedDB persistence (`experimentalAutoDetectLongPolling: true`) against named database `ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32`
- **Silent session restore** — returning admins automatically restore their Firebase session without redundant popups; CSP permits `gstatic.com`, `firebaseapp.com`, and `firestore.googleapis.com`
- **On-demand Google Drive OAuth** — Drive tokens are requested only when clicking **"نسخ احتياطي إلى Drive"** and kept in memory only (revoked on logout)
- **Graceful fallback & Preview Mode** — preview/offline inspection runs in local sample/fallback mode; transient offline checks auto-retry (`online` listener + long-polling fallback) without emitting false Firebase configuration errors, and clear inline recovery controls appear without discarding unsaved UI state
- **Logout** with Firebase `signOut`, Google token revocation, and in-memory state cleanup
- **Inactivity timeout** — 30-minute timer dispatches a `CustomEvent` (`securitySessionTimeout`) for clean logout
- **Real-time sync indicator** showing Cloud Firestore live sync vs. local mode

### 3. Dashboard (لوحة التحكم)

- Summary stat cards for pricing models count, bills, customers, and sales totals
- Quick-create button for starting a new bill directly from the dashboard
- Recent bills table with bill number, date, client name, LTR-isolated total, and sync status
- **Monthly Analysis mode** — toggle displaying per-month cards with bill count, total items, and revenue
- Real-time Cloud Firestore connection status badge alongside Storage/Backup actions

### 4. Pricing Models (إدارة الأسعار)

Full CRUD and archive lifecycle for pricing matrices used in bill generation.

- Create, view, edit, archive, restore, duplicate, and permanently delete pricing models
- Active vs. Archived tab (`pricingTab`) to keep historical models hidden without losing invoice references
- Each model stores its own size range (created via from/to, or imported from Excel), so a 44–54 model is never padded with 22–42 or 56
- Price-model size labels show the standard tag before the numeric size: S 42, M 44, L 46, XL 48, XXL 50, 3XL 52, 4XL 54, 5XL 56
- Edit existing model names directly, with duplicate-name validation
- Fully flexible model headers: add, rename, or remove category columns when creating or editing a model
- Model view header layout controls: set the table width and the relative date, tag, and name column widths; long header text shrinks to fit without increasing the configured font size
- Model themes are selected by the first letter of the model name and support configurable accent, header, row, number, and size-tag colors
- Size tags share the model theme and divide their cell space evenly between the numeric size and its standard tag
- Model size-tag text colors are applied consistently in model views, editing and adjustment previews, settings previews, and shared model images; legacy light badge colors are migrated to readable theme colors
- Price matrix editor with inline number inputs and copy-per-category / copy-all helpers
- **Cumulative Advanced Price Adjustment (`تعديل الأسعار المتقدم`)**:
  - Stack multiple sequential adjustment steps (global percentage increase/decrease and category-specific or all-category size-range adjustments by fixed amount or percentage)
  - Preview combined cumulative price diffs before saving, remove/recompute individual steps without clearing previous steps, and save the result as a new model while keeping the original unchanged
- **Bulk Price Adjustment (`تحديث أسعار جماعي`)**: adjust multiple active pricing models in one workflow
- **Multi-file Excel import**: import one or multiple `.xlsx`/`.xls` files at once via SheetJS, review/edit names and unit systems in the import modal, and save together
- **Global PNG Export Quality (`جودة PNG`)**: choose between **Standard (`2x`)**, **High (`3x`, default)**, and **Ultra (`5x`)** — stored globally in `localStorage` (`wg_export_png_quality`) and synchronized across Pricing, Model View, and Bill View (applies to PNG exports only; Bill PDF keeps its default settings)
- **Direct Canvas PNG Export & Share**: renders pixel-perfect RTL tables via HTML5 `<canvas>` (clamped safely via `getSafeCanvasScale`) and uses the unified Share + Download pipeline (`deliverPngExport`)
- Each pricing model stores its reference count system: package of 12 (default) or single piece

### 5. Bills & Invoicing (الفواتير)

Complete billing workflow from creation to delivery.

- **4-step bill creation flow:** select pricing model → select package/piece count system → enter/select client → add items
- Model prices are automatically converted when the invoice count system differs from the model's reference system; invoices show the selected quantity and price units
- Piece-unit prices display to one decimal place
- Existing invoices can switch the displayed unit labels without changing line values, totals, or custom adjustments
- Standard items (pulled from pricing model) and custom one-off line items, with optional custom discounts that reduce the invoice total
- Bill archive with real-time client/number search (`#billSearch`) and sortable table
- View, edit, delete bills
- Print via native browser print with print-optimized CSS
- Download & Share PDF via `html2pdf.js` and `deliverPdfExport()` — invokes cached synchronous Web Share fast-path when available, suppresses `NotAllowedError` console errors if delayed PDF rendering expires the gesture window, downloads the PDF automatically, and presents `#wg-share-retry-bar` (**"مشاركة الآن"**)
- **LTR BiDi numeric isolation**: all invoice quantities, unit prices, line totals, discounts (`-250`), and grand totals render inside isolated LTR spans (`.bill-ltr` / `.wg-ltr` / `UiFormatters.isolateLtr`) so negative amounts display cleanly with the minus sign on the left
- **PNG Image Export & Share (`مشاركة صورة`)**:
  - Captures the bill view via `html2canvas` at the selected global PNG quality (`2x` / `3x` / `5x`), keeping Bill PDF defaults untouched
  - Simultaneously invokes Web Share API and triggers automatic `.png` download (`deliverPngExport`) with a `240s` (`240000ms`) share timeout
  - **Gesture-safe one-tap retry bar (`#wg-share-retry-bar`)**: if a slower High/Ultra export expires the browser's user-gesture window (`NotAllowedError`), the PNG still downloads automatically and a floating **"مشاركة الآن"** button opens the share sheet immediately on tap
  - Background preload (`scheduleBillPngPreload`) loads `html2canvas` and warms the rendered PNG blob on Bill View so exports complete rapidly inside the gesture window
- Invoice size tags retain their invoice-specific text styling without a background or border; model theme colors do not alter invoice rendering or sharing structure
- Auto-generated bill numbers, date tracking, and sync status badges per bill

### 6. Bill Template System

- Template registry pattern: `window.billTemplateRegistry[version]`
- **v7 template** (default) — modern design with accent bar, watermark, glassmorphism total box, rounded corners, print/PDF-optimized layout
- **Fallback template** — simpler design for maximum compatibility
- Dynamic style injection via `upsertBillTemplateStyles()`
- Asset preloading in v7 — logo SVG fetched and converted to base64 on init for reliable PDF/PNG capture
- Template switching via `BILL_TEMPLATE_VERSION` constant

### 7. Customers & Storage Management (العملاء والتخزين)

- **Customer directory (`العملاء`)**: create, edit, delete customers, assign a default pricing model per customer, and open customer detail pages (`viewCustomer`) showing linked billing history
- **Storage manager (`التخزين`)**: inspect saved records by entity type, export/import backups, restore deleted entries, and manage storage footprint

### 8. Company Settings (الإعدادات) & Centralized Logo System

- Company name, phone number, address, footer text
- Logo management — upload custom logo (SVG, PNG, JPG), live preview, remove to revert to default
- Settings logo overrides the default on all pages and invoices
- **Single source of truth:** `logo_data_uri.js` sets `window.__WHITE_GOLD_LOGO_DATA_URI__`
- **Priority chain** in `getLogoSource()`:
  1. `appState.companySettings.logo` (user-uploaded via Settings)
  2. `appState.logoDataUri` (preloaded by `template_v7` for PDF/PNG reliability)
  3. `window.__WHITE_GOLD_LOGO_DATA_URI__` (centralized default)
  4. `FALLBACK_LOGO_DATA_URI` (inline SVG fallback)
- `onerror` fallback on all logo `<img>` tags hides broken images gracefully

### 9. Data Storage & Sync

- **Cloud Firestore mode** — primary multi-device real-time sync scoped under `/users/{uid}/...` across 7 collections (`pricingModels`, `bills`, `customers`, `settings`, `fabricProfiles`, `sewingProfiles`, `costingEntries`) with offline IndexedDB persistence
- **Optional Google Drive Backup** — one-way JSON snapshot upload (`drive.file` scope), safely separated from primary sync
- **`localStorage` / IndexedDB offline cache** — automatic offline persistence and local preview fallback
- **Migration & Schema Parity** — legacy flat pricing model payloads normalize automatically on load, and JSON exports/imports validate and merge safely with a preview modal

### 10. Security Layer

Security has been hardened across multiple rounds of work (see `SECURITY.md` for full details):

- **Content Security Policy (CSP)** — strict `<meta>` tag with `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, no `'unsafe-eval'`, and explicit resource allowlists
- **Subresource Integrity (SRI)** — `integrity` + `crossorigin="anonymous"` hashes on `html2pdf.js` and `SheetJS`
- **XSS prevention & safe DOM helpers** — dynamic template outputs escaped with `escapeHtml()`, safe DOM construction (`textContent`) on dynamic floating controls (`#wg-share-retry-bar`), and input sanitization helpers
- **OAuth token security** — access token kept in memory only, never persisted to `localStorage` or `sessionStorage`, with `oauth_nonce` CSRF protection
- **Lazy session restore** — triggered only when clicking admin access (`handleAdminAccess()`), never on public landing loads
- **Inactivity timeout** — 30-minute timer dispatches `securitySessionTimeout` for clean logout
- **Express static server hygiene** — `server.js` ignores dotfiles and returns `404` for missing `/_sdk/*` or file extensions instead of serving HTML fallbacks as scripts
- **Permissions-Policy, Referrer-Policy, `X-Content-Type-Options`**, rate limiting, and `prefers-reduced-motion` support

### 11. UI/UX, Rendering Pipeline & Performance Optimizations

- **Persistent Dashboard Shell & Key-Aware DOM Morphing (`_doRender` / `morphHtmlInto` / `syncDashboardShell`)**:
  - `#wg-dashboard-shell`, `#wg-sidebar`, `#wg-reauth-slot`, and `#wg-main-scroll` remain mounted across dashboard navigation instead of tearing down `#app.innerHTML`
  - Same-view updates (`setLoading`, `onDataChanged`, modal previews/closes, auth banners) morph only changed DOM nodes with `.wg-no-animate`, preserving scroll offsets, active input focus/caret selection, uncontrolled search inputs, and live `<canvas>` bitmaps
  - Keyed lookahead prevents modal overlays (`.modal-overlay`) from destroying underlying view roots on open/close
  - `setLoading()` short-circuits redundant renders when loading state hasn't changed, and `toggleSidebar()` / `handleDriveAuthError()` update the shell in place
- **Canvas Preview Memoization (`getModelPreviewSig`)**: skips redrawing unchanged pricing model preview canvases during unrelated updates
- **Precompiled Tailwind CSS**: built locally into `assets/css/tailwind.css` via `tailwind.config.js` and `tailwind.input.css` (eliminating runtime Tailwind Play CDN overhead)
- **Lazy-loaded heavy libraries**: `html2pdf`, `html2canvas`, and `SheetJS` load only when needed; Bill View preloads `html2canvas` and warms the PNG blob cache in the background
- **Resource hints & font optimization**: `dns-prefetch`, `preconnect`, and streamlined Cairo font weights

---

## Project Structure

```
white_gold_web/
├── index.html                              # Main SPA entry point (UI + application logic)
├── server.js                               # Express server (port 3000 + /api/firebase-config)
├── package.json                            # Dependencies and npm scripts (start, dev, build, lint)
├── firebase-blueprint.json                 # Firestore collections schema blueprint
├── firestore.rules                         # Cloud Firestore security rules parity with Android
├── tailwind.config.js                      # Tailwind CSS build configuration
├── tailwind.input.css                      # Tailwind CSS entry file
├── README.md                               # Project documentation
├── SECURITY.md                             # Security audit and hardening report
├── assets/
│   ├── js/
│   │   ├── wg-engine.js                    # Pricing/costing & session calculation engine
│   │   ├── wg-views.js                     # Unified Arabic RTL dashboard & modal views
│   │   └── wg-firebase.js                  # Modular Firebase v13.5.1 Auth & Firestore adapter
│   ├── Logo white gold-Final-2.svg         # Default company logo
│   ├── og-preview.png                      # Open Graph share image
│   ├── icons.js                            # SVG icon helper library (WGIcon)
│   ├── css/
│   │   └── tailwind.css                    # Precompiled Tailwind utility styles
│   ├── png/                                # Category icons (.JPEG)
│   └── pricing_models/                     # Sample Excel pricing spreadsheets (A–E.xlsx)
├── bill_templates/
│   ├── logo_data_uri.js                    # Centralized default logo URI
│   ├── template_v7.js                      # v7 bill template (default, modern design)
│   └── template_fallback.js                # Fallback bill template (simple design)
└── Security guide/
    ├── security-module.js                  # Audit logging, inactivity monitoring
    ├── SECURITY_IMPROVEMENTS.md
    ├── INTEGRATION_GUIDE.md
    ├── QUICK_REFERENCE.md
    └── README.md
```

---

## Data Format

### Pricing Model

```json
{
  "type": "pricingModel",
  "pricingModelName": "نموذج التسعير الأساسي",
  "__backendId": "1714000000000",
  "pricingModelData": "{\"sizes\":[44,46,48,50,52,54],\"unitSystem\":\"package\",\"categories\":[{\"name\":\"سليب\",\"prices\":[{\"size\":44,\"price\":45},{\"size\":46,\"price\":50}]}]}"
}
```

`pricingModelData` is a JSON string containing the model's explicit `sizes` list, its `categories`, and `unitSystem` (`package` for a dozen or `piece` for a single item). Existing models without `unitSystem`, including legacy array payloads, default to `package`.

### Bill

```json
{
  "type": "bill",
  "bn": "INV-1714000000000",
  "bd": "2026-04-26T10:00:00.000Z",
  "bc": "أحمد محمد",
  "mn": "نموذج التسعير الأساسي",
  "unitSystem": "piece",
  "displayUnitSystem": "piece",
  "bi": [
    { "c": 0, "s": 46, "q": 2, "p": 65.00 },
    { "n": "بنطلون قماش", "s": -1, "q": 4, "p": 115.00 }
  ],
  "bt": 590.00,
  "__backendId": "1714000000001"
}
```

`unitSystem` stores the invoice's calculation basis (`package` or `piece`); item prices are stored in that unit. `displayUnitSystem` stores the unit shown in the invoice headings and can be changed without recalculating saved line items. Bill items use a compact format (`c`/`s`/`q`/`p`/`mid`/`mn` for standard items, `n`/`s`/`q`/`p` for custom items) compatible across Firestore documents and JSON backups.
Custom items with a negative unit price represent discounts; for example, `{ "n": "خصم - خصم نقدي", "s": -1, "q": 1, "p": -300 }` applies a 300 جنيه reduction (rendered inside isolated LTR spans so the minus sign stays on the left).

---

## Getting Started

### Requirements
- A modern browser (Chrome, Edge, Firefox, Safari)
- A Google account (for Firebase Authentication & Cloud Firestore sync)
- Node.js `>=18` when running the bundled Express server (`server.js` on port `3000`)

### Run Locally (with Node / Express)
1. Install dependencies: `npm install`
2. Start the server: `npm start` (or `npm run dev`)
3. Open `http://localhost:3000`
4. Click **"دخول الإدارة"** to sign in with Google via Firebase Auth (or enter Preview Mode locally)

### First-Time Setup
1. Click **"دخول الإدارة"** and sign in with Google
2. Go to **"الإعدادات"** to set company name, phone, address, logo
3. Go to **"إدارة الأسعار"** to create or import a pricing model (single or multi-file Excel)
4. Go to **"العملاء"** to add customers and optionally link default pricing models
5. Go to **"الفواتير"** to start creating, exporting, and sharing invoices

### Changing the Default Logo
1. Replace `assets/Logo white gold-Final-2.svg` with your logo file
2. Update the path in `bill_templates/logo_data_uri.js` to match
3. The new logo appears everywhere: favicon, landing page, dashboard, invoices

### Hosting & Firebase Authorized Domains
1. Configure Firebase Auth **Authorized Domains** in Firebase Console (`localhost`, custom domain, and deployment origin)
2. Ensure `firestore.rules` is deployed to project `white-gold-494421` (`ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32`)
3. Deploy via `npm run build` + `npm start` (or static HTTPS host with `/api/firebase-config` or fallback web config)

---

## Technology Stack

| Library / Tool | Purpose | Loading |
|---------|---------|---------|
| Tailwind CSS (compiled) | Utility-first styling (`assets/css/tailwind.css`) | Local static stylesheet |
| `WGIcon` (`assets/icons.js`) | Crisp SVG UI icons | Local static script |
| Express (`server.js`) | Optional Node.js static host (port 3000) | Node server |
| `html2pdf.js` | Invoice PDF generation | CDN (lazy + SRI) |
| `html2canvas` | Invoice PNG capture | CDN (lazy + preloaded on Bill View) |
| SheetJS (`xlsx`) | Excel import/export | CDN (lazy + SRI) |
| Firebase Auth & Firestore | Real-time Android/Web sync & Google Sign-In (`assets/js/wg-firebase.js`) | Official gstatic CDN ESM (`v13.5.1`) |
| Google Drive API v3 | Optional one-way JSON backup upload | GIS on-demand token (`drive.file`) |
| Cairo Font | Arabic typography | Google Fonts |

---

## Usage Notes

- Pricing models must exist before bills can be generated
- Bill items can be standard catalog items, custom lines, or negative discounts
- PNG Export Quality (`2x`, `3x`, `5x`) is saved globally in `localStorage` and applies to both Pricing Model and Bill PNG exports while leaving Bill PDF defaults untouched
- PDF generation uses the `v7` template by default and falls back cleanly if unavailable
- Cloud Firestore offline persistence caches data safely across browser sessions; Drive JSON backup provides an additional manual export option

---

## License

This project is licensed for private use by White Gold Factory.
# Project memory

## Product intent & audience

- Invoicing app; user creates invoices and needs customer data managed across sessions and devices.
- User is detail-oriented about data ownership: asked where data lives (Google Drive vs local), wants review before any changes are committed.

## Brand personality & voice

- Not yet established; no explicit brand guidance given.

## Visual design & UX direction

- Invoice creation includes a Customer name stage (Optional) supporting free-typed names or selection from the customers list.
- User favors recommended/managed workflows: a dedicated Customers management surface (add/edit/delete), not just inline selection on invoices.

## Decisions, constraints & rationale

- Add a managed Customers list (not auto-deriving names solely from past invoices).
- Typing a new customer name during invoice creation auto-saves that customer to the managed list.
- Customers list has its own screen for add/edit/delete management, in addition to invoice-time selection.
- Primary cloud persistence uses **Firebase Authentication** (Email/Password Sign In, Sign Up, Password Reset, and Google Sign-In) + **live-only Cloud Firestore** (`memoryLocalCache()`, NO offline Firestore cache; project `white-gold-494421`, database `ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32`) matching the Android app's schema and `firestore.rules`.
- **Local Mode** uses a completely separate browser IndexedDB (`white_gold_local_db` in `assets/js/wg-local-db.js`) with `schemaVersion: 1` JSON export/import validation, unsaved-changes warnings (`beforeunload` + in-app confirmation modal), and a **GitHub-style 4-stage non-destructive Local → Account merge pipeline** (ID + natural-key conflicts, Keep Account / Overwrite / Keep Both as Copy, zero cloud deletes, post-merge clear-vs-keep prompt).
- Google Drive backup and logged-in JSON import are removed from the active UI; `schemaVersion: 1` JSON export works in both Local and Login modes inside **Settings → التخزين والنسخ الاحتياطي**.
- Primary navigation uses **4 tabs** (`الرئيسية`, `التسعير`, `الفواتير`, `العملاء`) with Settings reached from the header icon (mobile) or rail footer (desktop `>= 840px`).
- Numbers, negative discount amounts, hex codes, emails, and model keys inside RTL Arabic screens use isolated LTR spans (`dir="ltr"`, `unicode-bidi: isolate`) so minus signs always appear on the left (`-250`).
- PDF and PNG shares use gesture-safe delivery helpers (`deliverPdfExport` / `deliverPngExport`) with automatic download + one-tap `#wg-share-retry-bar` retry.

## Status notes

- Customer defaults, multi-model bill items (`mid`/`mn`), fabric/sewing costing calculators, unified 3-layer Single/Bulk price update pipeline (`#wg-adjust-pipeline-host`), compact segmented Pricing Model Styles editor (`A / B / C / D / افتراضي` with paired picker + validated `#RRGGBB` hex inputs), and Account Profile updates (display name + password reset) are implemented and aligned with `firestore.rules`.
- Google Sign-In preserves the click user gesture by calling `signInWithPopup` synchronously when initialized, deduplicates concurrent popup requests (`_authPopupInFlight`), handles `auth/unauthorized-domain` with a copyable hostname + Firebase Console link banner, and treats `auth/popup-closed-by-user` / `auth/cancelled-popup-request` as benign cancellation feedback without console errors.
- `server.js` injects public Firebase Web identifiers into `window.__WG_FIREBASE_CONFIG__`, sets `Cache-Control: no-store` on HTML, `.js`, and `.css`, and serves `/api/firebase-config`. Current cache-bust tags in `index.html`: `wg-theme.css?v=20261224b`, `wg-engine.js?v=20261223a`, `wg-local-db.js?v=20261223d`, `wg-views.js?v=20261224b`, `wg-firebase.js?v=20261223d`.
- Reconciled UI parity applied on top of the pulled GitHub codebase (keeping `#wg-adjust-pipeline-host`, live-only Firestore `memoryLocalCache()`, `wg-local-db.js`, and 4-stage merge intact): Customers, Invoices (`الأحدث`/`الأعلى` sort toggle), and Pricing Models use grouped hairline `18px` surfaces with `116px+` FAB clearance; Column Manager uses a `44×44px` pointer drag handle pinned above `المقاس` with `dir="ltr"` preview strip and priced-column delete confirm; Profile Timeline active point uses emerald highlight; and `Data/DRIVE_JSON_SCHEMA.md` + `Data/FIRESTORE_SCHEMA.md` reflect `schemaVersion: 1` (`source`, `data[]`), IndexedDB Local Mode, and live-only Firestore.
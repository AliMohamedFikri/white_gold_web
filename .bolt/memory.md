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
- Primary cloud persistence uses **Firebase Authentication** + **Cloud Firestore** (project `white-gold-494421`, database `ai-studio-android-whitegol-828d14d6-1a2d-4a59-a55a-b080b7bada32`) matching the Android app's schema and `firestore.rules`, with multi-tab IndexedDB offline persistence.
- Google Drive (`drive.file` scope) is kept strictly as an optional one-way JSON backup upload.
- Numbers, negative discount amounts, and model keys inside RTL Arabic screens use isolated LTR spans (`dir="ltr"`, `unicode-bidi: isolate`) so minus signs always appear on the left (`-250`).
- PDF and PNG shares use gesture-safe delivery helpers (`deliverPdfExport` / `deliverPngExport`) with automatic download + one-tap `#wg-share-retry-bar` retry.

## Status notes

- Customer defaults, multi-model bill items (`mid`/`mn`), fabric/sewing costing calculators, and real-time Android/Web Firestore sync are implemented and aligned with `firestore.rules`.
- Google Sign-In preserves the click user gesture by calling `signInWithPopup` synchronously when initialized, deduplicates concurrent popup requests (`_authPopupInFlight`), and treats `auth/popup-closed-by-user` / `auth/cancelled-popup-request` as benign cancellation feedback without console errors.
- `server.js` injects public Firebase Web identifiers into `window.__WG_FIREBASE_CONFIG__` (with `no-cache` headers on JS/CSS) and `wg-firebase.js` (`?v=20261223b`) includes a `DEFAULT_FIREBASE_CONFIG` fallback for static hosts (`whitegold.page`, static shares), `experimentalAutoDetectLongPolling: true`, and offline-aware `testConnection()` retry + `online` recovery so restricted networks and offline tabs do not trigger false Firebase configuration errors.
# Web-to-Android Parity, Data Consistency & Schema Documentation Plan

Brings the latest **White Gold (الذهب الأبيض)** Web updates into the Android app—including root-hosted modals, 3-field **`A–D`** Arabic model naming, date-only price updates, true per-item multi-model bill persistence across Cloud Firestore and Google Drive JSON, and per-model invoice filtering on Customer Detail—while unifying Firestore/JSON schemas and documenting everything cleanly.

---

## User Review & Critical Decisions

> [!IMPORTANT] All four product decisions below were confirmed during clarification:

- **Confirmed Decision 1 — Dual Model Display (`Arabic Label + Compact LTR Key Badge`):** Everywhere models appear on UI cards, bill section headers, dialogs, and customer views, display the friendly Arabic label (e.g., **`علبة 1 • 25-10 • حريمي`**) paired with a compact isolated LTR canonical key badge (`A_25-10_حريمي`), while keeping storage keys and Excel sheet names in canonical `A_25-10_tag` format.
- **Confirmed Decision 2 — Legacy Non-Standard Model Names (`Manual Edit + Optional Convert`):** In Edit Model mode, existing non-standard model names (e.g., `"قائمة خاصة"`) preserve a safe manual text field alongside an optional **`التحويل للنظام الثلاثي (النوع + التاريخ + الوسم)`** button so legacy models remain intact unless the owner chooses to convert them.
- **Confirmed Decision 3 — Per-Item Multi-Model Persistence (`Firestore + Drive JSON`):** Add optional `sourceModelId` and `sourceModelName` fields directly onto non-custom bill items in Cloud Firestore and mirror them as additive optional `mid` / `mn` keys in `white_gold_app_data.json` so multi-model invoices round-trip identically across Android, Web, Firestore, and Google Drive.
- **Confirmed Decision 4 — Complete Parity Checklist (`WEB_SYNC_CHANGES.md`):** Mark all checklist items in the Web sync guide as done (`[x]`) with a clear bidirectional parity status summary and update all project Markdown guides alongside two new schema reference documents (`JSON` and `Firestore`) inside a dedicated `Data` folder.

---

## 1. Overview & Core Concept

- **What It Delivers:**
  1. **Unbroken Model Action Modals:** Root-level overlay hosting for **Advanced Price Update** (`تعديل متقدم`), **Bulk Price Update**, and **Excel Import Review** so dialogs never silently fail or get clipped behind sub-screen switches—staying cleanly over Model View until saved or dismissed.
  2. **3-Field Auto Model Naming (`A–D` Packaging System):** Structured dropdown + LTR date + optional tag builder for `A` (`علبة 1`), `B` (`علبة 2`), `C` (`كيس 1`), and `D` (`كيس 2`), plus **date-only replacement** on Advanced and Bulk price updates with Type & Tag locked.
  3. **True Per-Item Multi-Model Bills:** Multi-model invoices retain each non-custom row's individual source model in Firestore (`sourceModelId` / `sourceModelName`) and Drive JSON (`mid` / `mn`), allowing exact re-editing, separate color-coded editor boxes, and cross-client Web ↔ Android parity.
  4. **Customer Model Usage & Invoice Filtering:** Customer Detail aggregates multi-model bills toward **every** referenced model (active and archived), provides **`عرض الفواتير (N)`** filtering with crimson active highlight, smooth scroll to the invoice list, reset banner (`X / Total فاتورة`), and multi-model **`متعدد (N)`** gold badges.
  5. **Firestore & JSON Data Parity + Documentation Suite:** Eliminates subtle schema/sync gaps (including model export layout metadata preservation during Drive/JSON import) and documents every collection and JSON payload in dedicated `Data` reference guides alongside updated repository Markdown docs.
- **Target Audience / Persona:** Factory pricing managers and sales staff switching seamlessly between the Android app and Web dashboard with shared Firestore and Google Drive backups.

---

## 2. User Experience & Visual Design

- **Key User Flows:**
  1. **3-Field Model Creation & Editing:**
     - **Create Step 1:** Pick **1. النوع** (`علبة 1 (A)`, `علبة 2 (B)`, `كيس 1 (C)`, `كيس 2 (D)`), confirm/edit LTR **2. التاريخ (`DD-MM`)** (defaults to today), add optional **3. الوسم** (e.g., `حريمي`), and preview both the Arabic title (`علبة 1 • 25-10 • حريمي`) and isolated LTR storage key (`A_25-10_حريمي`) live before continuing.
     - **Edit Model:** Standard keys pre-populate the 3 fields with a subtle **`تعديل يدوي`** toggle; legacy keys open in manual mode with an optional **`التحويل للنظام الثلاثي (النوع + التاريخ + الوسم)`** button.
  2. **Root-Hosted Advanced & Bulk Price Updates:**
     - Tapping **`تعديل متقدم`** from Model View opens the modal directly over Model View (`WgSurface` panel with Light/Dark theme contrast), locking **1. النوع** and **3. الوسم** as read-only pills (`ثابت`) while editing **only 2. التاريخ (`DD-MM`)**, validating against duplicate names or unchanged dates, and keeping the user on Model View when dismissed.
     - **Bulk Update** applies a single **`التاريخ الجديد (DD-MM)`** across selected models while keeping every model's Type & Tag untouched and updating live previews (`oldKey ← newKey`) beside packaging badges.
  3. **Multi-Model Bills & Customer Filtering:**
     - Adding items from Model A and Model B inside one invoice attaches per-row model identity in both Firestore and Drive JSON; re-opening restores separate color-coded section boxes with exact per-row prices.
     - On **Customer Detail**, **`النماذج المستخدمة (نشطة ومؤرشفة)`** lists every model used by that customer's invoices, with Arabic packaging badge + LTR key badge + **`عرض الفواتير (N)`** button (disabled at `0`). Tapping it highlights the card in a crimson ring, scrolls smoothly to **`سجل الفواتير`**, displays the active filter banner with **`عرض كل الفواتير`** reset and `X / Total فاتورة` header pill, and tags multi-model invoice rows with all model chips plus **`متعدد (N)`**.
- **Visual Identity & Modal Contrast Rules (UI Only — Exports Isolated):**
  - **Adaptive Modal Palette (`Theme.kt`):**
    - Scrims: Light `rgba(27,27,29,0.48)` / Dark `rgba(0,0,0,0.68)`.
    - Panels & Nested Cards: Light `#FFFFFF` + `#EEE7DF` (borders `#8D8076` / `#B8ACA2`) vs. Dark `#211E1C` + `#2C2825` (borders `rgba(255,255,255,0.14)` / `rgba(255,255,255,0.08)`).
    - Inputs: `#F8F4EF` (Light) / `#26221F` (Dark) — never dark inputs inside light cards or pale light fills in Dark mode.
    - Step Badges: **`1`** (`#6366F1 → #7C3AED`, white ink), **`2`** (`#D97706 → #B45309`, white ink); save/summary strips (`#DCFCE7`/`#166534` Light, `#122B1B`/`#86EFAC` Dark); changed preview cells (`#FFF8DB`/`#6B4700` Light, `#332912`/`#FFE47A` Dark).
    - `A–D` Packaging Badges: Dedicated Light & Dark tinted pill specs (`A` warm amber, `B` warm orange, `C` mint emerald, `D` cobalt blue, `Other` stone/warm gray) with `maxLines = 1, softWrap = false`, minimum `48.dp` interactive height on dialog controls/close buttons, and `LayoutDirection.Ltr` isolation around every canonical model key and `DD-MM` date.
  - **Export Isolation:** PNG, PDF, printing, and `.xlsx` rendering palettes remain strictly light and print-ready, unaffected by UI Dark Mode.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — Root Modal Host vs. Screen-Local Dialog State**
  - *Chosen Approach:* Lift `CumulativeAdjustDialog`, `BulkAdjustDialog`, and `ExcelImportReviewDialog` into a root overlay host inside the top-level app shell, triggered via shared callbacks.
  - *Why:* Eliminates lost/hidden dialog state when launched from Model View or list screens and guarantees consistent scrim, backdrop preservation, and snackbar feedback across every screen.
- **Decision 2 — Additive Per-Item Model Persistence Across Firestore & Drive JSON**
  - *Chosen Approach:* Persist optional `sourceModelId` and `sourceModelName` on non-custom `BillItem` records in Firestore and compact/expand `mid`/`mn` in Drive JSON, paired with a deterministic `usedModels` deduplication helper (`id:<id>` else `name:<name>`, falling back to bill-level `modelId`/`modelName`).
  - *Why:* Fully backward-compatible with pre-existing Firestore documents and legacy JSON files while guaranteeing identical multi-model round-tripping on both Web and Android. Also extends Drive JSON ↔ Firestore sync to carry `exportTag`, `exportName`, `exportDateLabel`, `exportFontSize`, and `exportHeaderMode` cleanly during merges so no model metadata is dropped.
  - *Alternatives Considered:* Keeping per-item model info in UI memory only (rejected because reopening a saved multi-model invoice collapses prices under one model) or requiring breaking schema migrations (rejected to preserve older backups).

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

- **End-to-End Architecture & Overlay Flow:**
```
┌────────────────────────────────────────────────────────────────────────────┐
│                    ROOT APP SHELL & GLOBAL MODAL HOST                      │
│  Overlays above active screen:                                             │
│   • CumulativeAdjustDialog (Date-Only Mode, Step 1/2 badges, L/D tokens)   │
│   • BulkAdjustDialog (Date-Only batch rename + live target preview)        │
│   • ExcelImportReviewDialog (Theme-consistent Light/Dark review cards)     │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ Triggers & Callbacks
        ┌───────────────────────┼───────────────────────┐
        ▼                       ▼                       ▼
┌───────────────┐      ┌────────────────┐      ┌──────────────────────┐
│ Pricing Views │      │ Multi-Model    │      │ Customer Detail      │
│ • 3-Field     │      │ Bill Editor    │      │ • Multi-Model Usage  │
│   A-D Builder │      │ • Per-Row      │      │   Aggregation        │
│ • Edit Toggle │      │   sourceModel  │      │ • Filter + Scroll    │
│   / Convert   │      │ • usedModels() │      │ • متعدد (N) Badges   │
└───────┬───────┘      └────────┬───────┘      └──────────┬───────────┘
        │                       │                         │
        └───────────────────────┼─────────────────────────┘
                                ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                UNIFIED PERSISTENCE & BIDIRECTIONAL SYNC                    │
│                                                                            │
│   Firestore (`/users/{uid}/...`)  ◀══════▶  Drive JSON (`white_gold_...`)  │
│   • `BillItem`: +sourceModelId/Name          • `bi[]`: +optional mid/mn    │
│   • `PricingModel`: export* metadata         • Resolve `c` per row's model │
│   • Security rules + blueprint + tests       • Preserve all export* fields │
└────────────────────────────────────────────────────────────────────────────┘
```

- **Data Model, Schema Consistency & Security Rules:**
  - **`PricingUtils` Naming Engine:** `STANDARD_MODEL_REGEX` supporting `-` and `/` dates + underscore tags, `normalizeDate`, `normalizeTag`, `composeModelName`, `formatModelArabicLabel`, `buildDatedModelName` (date-only replacement), `packagingBadgeSpec(letter, isDark)` for `A` (`علبة 1`), `B` (`علبة 2`), `C` (`كيس 1`), `D` (`كيس 2`), and `getBillUsedModels(bill)` returning deduplicated model references.
  - **Firestore & Drive JSON Consistency:**
    - `BillItem` gains optional `sourceModelId` and `sourceModelName` (default `""`); Firestore repository writes/reads them safely without breaking existing docs lacking those keys.
    - Drive JSON compact serializer (`compactBillItems`) resolves category index `c` against each item's own model (`sourceModelId` → `sourceModelName` → bill primary model) and emits optional `mid`/`mn` on non-custom rows, plus `sourceModelId`/`sourceModelName` on readable `billItems`. JSON parser (`parseWebsiteJson`) resolves each row's category fallback against its own model (`mid`/`mn` → bill `mi`/`mn`) while keeping custom/discount rows model-free.
    - Drive/JSON import merge (`mergeParsedWebsiteData`) remaps per-item `sourceModelId` through resolved Firestore model IDs and persists `PricingModel` export layout metadata (`exportTag`, `exportName`, `exportDateLabel`, `exportFontSize`, `exportHeaderMode`) consistently on create and update.
    - Verify `firestore.rules`, `firebase-blueprint.json`, and `firestore.test.js` allow optional `sourceModelId`/`sourceModelName` inside bill item maps and optional pricing export metadata cleanly, re-running local rules unit tests and deploying updated rules if needed.
- **Documentation Deliverables:**
  - Create a `Data` folder containing two comprehensive, schema-aligned reference guides: one documenting the full `white_gold_app_data.json` Drive/Backup format (compact + readable fields, version grouping, `bi` item compaction, `effectivePoints`, backward-compatibility fallbacks) and one documenting every Cloud Firestore collection path, field constraint, security rule invariant, index/query behavior (`archived` lazy loading), and Field-by-Field Parity Matrix with Web/JSON.
  - Mark all items in `WEB_SYNC_CHANGES.md` as done (`[x]`) with an explicit bidirectional Web ↔ Android parity status note, and update the user, technical, design, and security Markdown guides to reflect every synced feature and schema update.

# White Gold Web Parity — 3-Layer Adjust Pipeline & Android UI Updates

Unifies the approved **Advanced Price Update 3-layer sliding pipeline modal** with every new update from the attached Android plans: redesigned grouped hairline lists for **Customers**, **Invoices**, and **Pricing Models**, a touch-friendly **pointer drag-handle (`=`) Column Manager**, **emerald active timeline styling**, and a dedicated **Data schema documentation suite**. Business logic, Firestore/Drive JSON structures, invoice math, and decoupled print/PNG/Excel exports remain strictly preserved.

### User Review & Critical Decisions

> [!IMPORTANT]
> All product decisions across both the pipeline request and the attached Android plans are confirmed and locked into this unified plan.

- **Confirmed — Combined Execution**: Deliver the **isolated 3-layer Advanced Price Update pipeline modal** together with all missing Android-to-Web updates in one cohesive pass.
- **Confirmed — Grouped Hairline List Redesign**: Rebuild **Customers (`العملاء`)**, **Invoices (`الفواتير`)**, and **Pricing Models (`إدارة الأسعار`)** as clean grouped rounded card surfaces (`18px` radius) with subtle inset hairline dividers, neutral primary typography & tabular totals, pure `•` dot metadata, at most **1 subtle borderless tonal badge** per row, and generous bottom FAB clearance (`116px+`).
- **Confirmed — Column Manager, Timeline & Docs Polish**: Upgrade the shared Column Manager to smooth mouse/touch pointer dragging strictly on the two-line handle (`=`), switch Profile Timeline active point highlights to **emerald**, and add complete **JSON & Firestore schema reference docs** inside the `Data` folder alongside updated project Markdown guides.
- **Already Verified In Parity (Preserved Intact)**: 3-phase full-screen Create Model wizard, default category order (`سليب → شورت → كلسون → كم → نصف كم → حماله` next to fixed `المقاس` on the right), bill smart-sort reading inward from `المقاس`, Profile Timeline ascending/descending sort defaulting to newest first without `نقطة X` badges, 3-field `A–D` model naming, date-only updates, root modal hosting, and per-item multi-model persistence (`sourceModelId` / `sourceModelName`, `mid` / `mn`, and export layout metadata).

---

### 1. Overview & Core Concept

- **What It Delivers**:
  1. **Isolated 3-Layer Advanced Price Update Pipeline (`1. قواعد التعديل` → `2. معاينة الفروق` → `3. التأكيد والحفظ`)**: Dedicated persistent modal host with smooth GPU sliding transitions and a pinned Save footer—interactions inside the modal never re-render the background page or replay entrance animations.
  2. **Clean, Restrained Grouped List Screens**: Eliminates visual pill clutter, dark-mode avatar contrast defects, raw timestamp title dominance, and FAB overlap across **Customers**, **Invoices**, and **Pricing Models**.
  3. **Precision Pointer Drag-and-Drop Column Ordering**: Scoped strictly to the two-line `=` handle so vertical dragging works seamlessly on both desktop mouse and mobile touchscreens without hijacking scrolling or input editing—clamped above the pinned **`المقاس`** reference row.
  4. **Emerald Timeline Active State & Schema Reference Docs**: Aligns active timeline point emphasis with the green semantic convention and documents both Drive JSON and Cloud Firestore schemas side-by-side inside a dedicated `Data` folder.
- **Target Audience / Persona**: Factory managers and pricing staff operating seamlessly across Arabic (RTL) desktop browsers, tablets, and Android phones.
- **Key Value**: Smooth flicker-free price adjustments, dramatically faster list scanning in Light and Dark themes, effortless one-motion column reordering on touch and desktop, and authoritative cross-platform data documentation.

---

### 2. User Experience & Visual Design

#### A. Isolated 3-Layer Advanced Price Update Pipeline
- **Persistent Shell**: Overlay, header (source model title, unit badge, and clickable 3-step pipeline bar), and pinned Save footer mount once on open and stay stationary across every action.
- **Layer 1 (`1. قواعد التعديل`)**: Global percentage rule and category + size-range rule builders. Clicking **إضافة للمعاينة** updates the cumulative preview state and smoothly slides to Layer 2.
- **Layer 2 (`2. معاينة الفروق`)**: Segmented toggle (**المتغيّر فقط** vs. **الجدول الكامل**), removable queued rule chips, undo/reset controls, and the sticky-column diff matrix with opaque row-parity fills and `tabular-nums` LTR prices.
- **Layer 3 (`3. التأكيد والحفظ`)**: Impact summary (net modified prices, affected categories, active rules list) plus the locked-Type/Tag date-only model name builder (`DD-MM`).
- **Persistent Save Footer**: Shows concise live delta metadata (`X تعديلات · Y سعر متغيّر`), Back/Next layer buttons, and an always-reachable primary Save trigger with inline spinner while saving.

#### B. Grouped Hairline List Screens (Customers, Invoices, Pricing Models)
- **Shared Container Style**: One softly bordered rounded container (`18px` radius, `var(--wg-surface)`, `1px` `var(--wg-outline)`, low elevation) wrapping list rows separated by subtle inset hairline dividers (`var(--wg-outline-variant)`), with `116px` + safe-area bottom scroll clearance so the Extended FAB never covers the final row.
- **Customers (`العملاء`)**:
  - *Visual Anchor*: `40px` soft neutral circular avatar with high-contrast text (`#EEE7DF` / `#1B1B1D` Light; `#38322E` / `#F5F0EB` Dark), deriving the initial after skipping an Arabic `"ال"` prefix when longer than 2 characters.
  - *Line 1*: Customer name (`weight 1`, max 2 lines) + neutral `tabular-nums` total (`0` hidden) + `⋮` overflow button (`40–48px` touch target).
  - *Line 2*: Quiet dot-separated metadata (`{count} • {LTR phone} • {clean Arabic model name}`) omitting duplicate raw coded keys, plus **at most 1 borderless tonal badge** (`دستة` / `قطعة`) only when a default unit override is set.
- **Invoices (`الفواتير`)**:
  - *Sort Toggle*: Compact sort control allowing **الأحدث** (default) or **الأعلى قيمة**.
  - *Line 1*: **Customer name promoted to primary title** (`أ/ ...` or `بدون عميل`) + neutral `tabular-nums` total + `⋮` overflow button.
  - *Line 2*: Dot-separated metadata (`{date} • {short LTR ref} • {unit} • {clean Arabic model name}`) replacing raw timestamp ID dominance and multi-pill noise.
  - *Single Optional Badge*: Subtle borderless tonal gold badge **`متعدد (N)`** shown *only* on multi-model invoices; single-model rows carry zero pills.
- **Pricing Models (`إدارة الأسعار`)**:
  - *Visual Anchor*: Thin `4px` vertical rounded accent bar tinted with the model's existing theme color.
  - *Line 1*: Clean Arabic-order model name with isolated date (`علبة 1 • 25-10 • حريمي` or friendly label) + `⋮` overflow button.
  - *Line 2*: Quiet dot-separated metadata (`{categories count} • {sizes count} • {unit}`) + **at most 1 subtle borderless tonal badge** (`معلب` / `مكيس`) when explicit.
  - *Restrained Header Controls*: Neutral tonal `PNG` quality chip and clean outlined toolbar actions (`استيراد Excel`, `تعديل جماعي`).

#### C. Column Manager Pointer Drag & Timeline Highlight
- **Shared Column Manager (Create Wizard Step 3 & Edit Model)**:
  - Smooth vertical **pointer-event drag strictly on the two-line `=` handle** (works across mouse, trackpad, and touch without blocking page scrolling or text editing inside inputs).
  - Active row subtly elevates (`scale(1.02)`, shadow, crimson border) and swaps live as the pointer crosses neighboring row midpoints, clamped strictly above the fixed **`المقاس • ثابت دائماً على اليمين`** locked reference row.
  - Live left-to-right header preview strip mirrors PNG & Excel exports verbatim.
  - Rejects blank/duplicate column names and prompts confirmation before deleting a column that holds non-zero prices in Edit Mode.
- **Profile Timeline Active State**:
  - Chronologically newest active point (`الأحدث • نشط`) switches to **emerald** (`--wg-emerald` / `--wg-success-bg` / `--wg-success-border` / `--wg-success-text`), keeping connectors strictly bound to visual top/bottom indices.

#### D. Visual Tokens & Motion Rules
- **Additive Design Tokens**: Add `--wg-avatar-soft-bg` / `--wg-avatar-on-soft` (`#EEE7DF`/`#1B1B1D` Light, `#38322E`/`#F5F0EB` Dark), grouped surface/divider tokens, subtle borderless tonal badge styles, and `116px` FAB bottom clearance—UI-only so light print/PNG/Excel exports remain completely unaffected.
- **Compositor-Only Motion**: Pipeline slide transitions animate `transform: translate3d(...)` and `opacity` in `200ms` (`cubic-bezier(0.16, 1, 0.3, 1)`), respecting RTL layout and `@media (prefers-reduced-motion: reduce)`.
- **Tabular & BiDi Discipline**: `font-variant-numeric: tabular-nums` and `dir="ltr"` isolation on every price, date, short invoice reference, and phone number.

---

### 3. Key Product Decisions & Trade-Offs

- **Decision 1: Dedicated Adjust Modal Host vs. Global Render Sync**
  - *Chosen Approach*: Isolate the Advanced Price Update modal inside its own persistent root mount slot and patch only the affected pipeline slots (`stepper`, `layer 2 preview`, `layer 3 summary`, `footer bar`).
  - *Why*: Eliminates full background DOM rebuilds, scroll jitter, and re-triggered backdrop entrance animations on every button click.
  - *Alternatives Considered*: Keeping global `render()` with keyed morphing—rejected because it still walks the background view and breaks smooth CSS track transitions.

- **Decision 2: Pre-Mounted 3-Pane Sliding Track vs. Conditional Swapping**
  - *Chosen Approach*: Keep all 3 pipeline layers mounted inside an `overflow: hidden` track with `aria-hidden` / `inert` on inactive panes.
  - *Why*: Enables continuous GPU slide transitions with zero blank frames and preserves typed draft values across layers.

- **Decision 3: Custom Pointer-Event Drag Handle vs. HTML5 Drag API**
  - *Chosen Approach*: Replace HTML5 `draggable="true"` with pointer events scoped strictly to the `=` handle (`setPointerCapture`).
  - *Why*: HTML5 drag fails on mobile touch browsers and interferes with inline input selection; pointer events deliver crisp 60fps mouse and touch reordering with zero external dependencies.

- **Decision 4: Grouped Hairline Lists Without Mutating Stored Keys**
  - *Chosen Approach*: Format customer initials, short invoice refs, and clean Arabic model names purely at render time; retain full canonical keys (`A_25-10_tag`, `INV-...`) in storage, search matching, exports, and Detail views.
  - *Why*: Dramatic visual clarity without breaking cross-device search, Firestore compatibility, or Drive JSON backups.

---

### 4. Technical Architecture & Data Strategy *(Technical Reference)*

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ Persistent Application Shell (Light & Dark Tokens, RTL Cairo Typography)    │
│  ├── Main Scroll Viewport (FAB Bottom Clearance >= 116px + safe-area)       │
│  │    ├── Customers: Grouped Hairline Surface + High-Contrast Avatar        │
│  │    ├── Invoices:  Grouped Hairline Surface + Client Title + Sort Toggle  │
│  │    ├── Pricing:   Grouped Hairline Surface + Accent Bar + Clean Label    │
│  │    ├── Column Mgr: Pointer Drag Handle (=) + Fixed [المقاس] Anchor       │
│  │    └── Timeline:  DESC Default + Emerald Active Highlight                │
│  └── Global Modals Host                                                     │
│       ├── Standard Modals Slot (morphed independently)                      │
│       └── Dedicated Adjust Modal Host (persistent while open)               │
│            └── 3-Layer Pipeline Track (translate3d + opacity, 200ms)        │
│                 ├── Layer 1: Rule Builders (All % / Section Range)          │
│                 ├── Layer 2: Changed/Full Toggle + Chips + Sticky Matrix    │
│                 └── Layer 3: Impact Summary + Date-Only Name Builder        │
│                 └── Persistent Footer: Live Delta · Prev/Next · Save Model  │
└─────────────────────────────────────────────────────────────────────────────┘
```

- **State & Lifecycle Mapping**:
  - **Adjust Pipeline**: `openAdjustModal` mounts the persistent dialog once; `setAdjustPipelineStep(0|1|2)` shifts the RTL track and updates active/completed stepper & footer labels directly; rule add/undo/remove/reset/scope toggle patch only Layer 2, Layer 3, stepper counts, and footer metadata with zero calls to global `render()`; `saveAdjustedModel` displays inline spinner, persists via existing `dataSdk`, and refreshes the background view once upon completion.
  - **Grouped Lists**: Pure display helpers compute avatar initials (stripping `"ال"`), short invoice reference labels (keeping full ref searchable), Arabic-order model labels (falling back safely on legacy keys), and multi-model counts (`getBillUsedModels`). All existing click handlers, overflow menus, search filters, archive lazy loading, and delete confirmations stay intact.
  - **Column Manager Pointer Drag**: Tracks `{ targetMode, fromIdx, currentIdx, pointerId, startY, rowRects }`, applies smooth Y translation during move, swaps cleanly on midpoint crossing (clamped strictly within category indices above `المقاس`), and commits the reordered array on pointer up/cancel. Includes priced-column confirmation before deleting a populated column in Edit Mode.
- **Data Documentation Suite (`Data` folder & Markdown Sync)**:
  - Add **Drive/Backup JSON Schema Reference** (documenting version grouping, `bi` item compaction with `mid`/`mn`, `effectivePoints`, export metadata, and backward-compatibility fallbacks).
  - Add **Cloud Firestore Schema Reference** (documenting all 7 owner-scoped collections, required/optional fields, `firestore.rules` invariants, archive indexing, and Web ↔ Android parity matrix).
  - Update repository Markdown guides (`ANDRIOD_SYNC_CHANGES.md`, `README.md`, and project memory notes) to record full parity across all plans.

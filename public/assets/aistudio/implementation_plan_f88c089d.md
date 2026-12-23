# Advanced Price Update — 3-Layer Pipeline Modal

Rebuild the Advanced Price Update workflow into an isolated, hardware-accelerated 3-layer pipeline (`1. Edit Rules` → `2. Preview Diff` → `3. Confirm & Save`) with a persistent bottom Save bar. Interactions inside the modal update only the targeted modal stage and table slots rather than re-rendering the background screen or tearing down the modal shell, delivering smooth 60fps navigation in both Light and Dark themes.

### User Review & Critical Decisions

> [!IMPORTANT]
> Confirmed workflow choices from clarification are locked in below. Review the 3-layer structure and persistent footer behavior before proceeding.

- **Confirmed Pipeline Structure**: **3-layer stepper** organizing the workflow into three distinct stages: **1. قواعد التعديل (Edit Rules)**, **2. معاينة الفروق (Preview Diff)**, and **3. التأكيد والحفظ (Confirm & Save)**.
- **Confirmed Isolation & Transitions**: **Isolated modal shell** with **smooth GPU slide transitions** (`transform` + `opacity`) between layers and a **persistent Save footer** anchored across every layer.
- **Recommended Default on First Rule Added**: Adding a rule from Layer 1 automatically updates the preview summary and smoothly slides to Layer 2 (`المتغيّر فقط` diff view) with one-click stepper/footer return to Layer 1 (`+ تعديل آخر`) or forward to Layer 3 (`التأكيد والحفظ`).

---

### 1. Overview & Core Concept

- **What It Does**: Transforms the Advanced Price Update dialog from a single re-rendered container into a self-contained, multi-layer visual pipeline where users configure cumulative price rules, inspect exact cell-level diffs, and confirm dated model creation without visual flicker or background redraws.
- **Target Audience / Persona**: Pricing managers and factory administrators adjusting multi-category, multi-size pricing matrices across dozens of sizes in Arabic RTL layout.
- **Key Value**: Eliminates full-page re-renders and modal entrance animation flashes on every button click, giving instant tactile feedback while keeping cumulative edits, diff inspection, and final save cleanly separated yet always one click apart.

---

### 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Open Modal (Smooth Single Entrance)**: Clicking Advanced Price Update mounts the overlay and panel once; the header displays the source model name, unit system label, and the 3-step pipeline bar (`1. قواعد التعديل` · `2. معاينة الفروق` · `3. التأكيد والحفظ`).
  2. **Layer 1 — قواعد التعديل (Edit Rules)**: Users enter a global percentage change or a targeted category + size-range adjustment and click **إضافة للمعاينة**. Only the adjustment state and Layer 2/Layer 3 slots update—no backdrop flash, no page scroll reset—and the viewport smoothly slides to Layer 2. Users can also inspect or jump directly between layers via the stepper.
  3. **Layer 2 — معاينة الفروق (Preview Diff)**: Users toggle between **المتغيّر فقط** (showing only modified categories and sizes) and **الجدول الكامل**, remove individual queued rule chips, undo the last rule, or reset. Only the preview toolbar, chip list, and diff table container patch in place; the modal frame, header, stepper, and persistent footer remain stationary.
  4. **Layer 3 — التأكيد والحفظ (Confirm & Save)**: Users review an impact summary (total modified prices, affected categories, active rule list) and finalize the new dated model name (`DD-MM`, with Type and Tag locked) before committing to cloud/local storage.
  5. **Persistent Save Footer (Always Accessible)**: Pinned across all 3 layers, showing concise live change counts as clean inline metadata (`3 تعديلات · 48 سعر متغيّر`), contextual Back/Next step navigation, and an always-reachable primary Save / Review Save trigger.

- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Crisp operational SaaS inspector matching the White Gold Design System across both Light (`--wg-surface`, `--wg-surface-variant`) and Dark (`data-wg-theme="dark"`) themes with single-elevation 1px hairline borders (`--wg-outline`, `--wg-outline-strong`) and generous breathing room.
  - *Color Palette & Mood*: 60% neutral surface canvas, 30% structured subtle borders and row striping, 10% purposeful crimson/amber/emerald semantic accents (`--wg-crimson` for active pipeline focus, `--wg-gold-soft` / `--wg-gold-text` for modified price deltas, `--wg-emerald` for final save CTA and unchanged baseline prices).
  - *Typography & Hierarchy*: Native `Cairo` Arabic UI hierarchy with `tabular-nums` (`wg-tabular`, `dir="ltr"`) on all currency deltas, percentage inputs, and matrix prices; clean `·` inline metadata separators instead of decorative pill clusters; single-line `whitespace-nowrap` stepper labels and action buttons.
  - *Sticky Table Integrity*: Sticky RTL category column uses opaque row-parity surface fills (`--wg-surface` / `--wg-surface-variant`) and crisp hairline dividers so horizontally scrolling sizes never bleed behind category labels.

- **Interactive Feedback & Motion**:
  - *Compositor-Only Pipeline Slide*: Horizontal 3-pane stage translates via `transform: translate3d(...)` and layer opacity settling in `200ms` (`cubic-bezier(0.16, 1, 0.3, 1)`), respecting RTL direction (`+` / `-` sign inversion) and `@media (prefers-reduced-motion: reduce)`.
  - *Zero-Re-Mount Continuity*: The modal overlay, panel frame, stepper bar, and persistent footer never unmount or replay `modalFadeIn` / `modalSlideUp` until the modal is explicitly closed.
  - *Inline Validation & Pending States*: Invalid inputs or duplicate target dates surface immediate non-blocking toast warnings without shifting layout; saving disables action triggers cleanly with an inline spinner inside the persistent Save button.

---

### 3. Key Product Decisions & Trade-Offs

- **Decision 1: Dedicated Modal Isolation Layer vs. Global Shell Sync**
  - *Chosen Approach*: Decouple the Advanced Price Update modal lifecycle from full-view `render()` and whole-container `innerHTML` replacement inside the global modals host. Maintain a dedicated persistent mount slot and update only changed sub-regions (`stepper`, `layer-2 preview`, `layer-3 summary`, `footer bar`) directly.
  - *Why*: Calling the app-wide render pipeline rebuilt the entire background page HTML and replaced the global modals container via `innerHTML`, causing DOM teardown, focus loss, and re-triggered backdrop animations on every button click.
  - *Alternatives Considered*: Keeping `render()` with tighter morph keys—rejected because even fast DOM morphing still unnecessarily walks and diffs the entire underlying pricing view and risks resetting active CSS transitions on the sliding track.

- **Decision 2: Pre-Mounted 3-Pane Sliding Track vs. Conditional Single-Layer Rendering**
  - *Chosen Approach*: Keep all 3 pipeline layers mounted inside an `overflow: hidden` stage track while toggling `aria-hidden` / `inert` on inactive layers and transitioning the active layer via GPU `transform` + `opacity` plus smooth height/scroll handling per pane.
  - *Why*: Pre-mounted panes allow genuine slide transitions between layers without blank frames, DOM destruction, or lost form inputs inside Layer 1 and Layer 3.
  - *Alternatives Considered*: Mounting only the active layer string—rejected because replacing one pane with another produces an abrupt swap instead of a continuous sliding pipeline.

- **Decision 3: Persistent Footer Save Action Behavior Across Layers**
  - *Chosen Approach*: Keep the Save bar pinned in the modal footer across all 3 layers: when on Layer 1 or Layer 2 with queued adjustments, users can either advance smoothly to Layer 3 (`متابعة للحفظ`) to verify/adjust the target date or save directly once a valid date draft is set, with validation highlighting Layer 3 automatically if the date needs attention.
  - *Why*: Satisfies both deliberate 3-step review workflows and rapid repeat adjustments without forcing redundant clicks.

---

### 4. Technical Architecture & Data Strategy *(Technical Reference)*

- **Architecture & Component Diagram**:

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│ Application Shell                                                           │
│  ├── Main Scroll Viewport (untouched during adjust modal interactions)     │
│  └── Global Modals Host                                                     │
│       ├── Standard Modals Slot (morphed only when non-adjust modals change) │
│       └── Dedicated Adjust Modal Host (persistent while modal is open)      │
│            └── .modal-overlay (mounts once, entrance animates once)         │
│                 └── .modal-panel (persistent flex column shell)             │
│                      ├── Persistent Header + Clickable 3-Step Pipeline Bar  │
│                      │    [1. قواعد التعديل] ─▶ [2. معاينة الفروق] ─▶ [3. الحفظ] │
│                      ├── Sliding Stage Viewport (overflow: hidden, RTL)     │
│                      │    └── .adjust-pipeline-track (translate3d + opacity)│
│                      │         ├── Layer 1 Pane: Rule Builders & Quick Jump │
│                      │         ├── Layer 2 Pane: Scope Tabs + Step Chips    │
│                      │         │               + Sticky Diff Matrix         │
│                      │         └── Layer 3 Pane: Impact Summary & Name/Date │
│                      └── Persistent Save Footer Bar                         │
│                           (Live delta summary · Prev/Next · Save Model)   │
└─────────────────────────────────────────────────────────────────────────────┘
```

- **Data Model & State**:
  - Modal pipeline state tracks: open flag, baseline model snapshot, active pipeline layer index (`0 | 1 | 2` mapping to `edit | preview | save`), queued adjustment steps (`_adjustSteps`), cumulative computed price matrix (`_adjustPreview`), net changed category indices & changed sizes summary (`_adjustChangedSummary`), preview scope (`changed | full`), and date-only model name draft (`_adjustNameDraft`).
  - Step mutations (`add`, `undo`, `remove`, `reset`) recompute the cumulative diff synchronously in memory without mutating the baseline model or persisting until explicit Save.

- **Interactive Component & State Mapping**:
  - **Open / Close Lifecycle**: `openAdjustModal` initializes state cleanly and mounts the persistent modal DOM once; `closeAdjustModal` plays/unmounts cleanly and resets state without flashing the background view.
  - **Pipeline Stepper & Nav Buttons**: `setAdjustPipelineStep(step)` updates `activeLayer`, applies `data-active-step` CSS transform offset (`0%`, `+100%` / `+200%` in RTL or equivalent logical track shift), resets only the entering pane's scroll top if needed, updates stepper active/completed classes and footer action labels—zero full-app `render()` calls.
  - **Rule Builders (Layer 1)**: `previewIncreaseAll` / `previewSectionAdjust` validate inputs, append the cumulative step, refresh Layer 2 & Layer 3 targeted DOM slots + stepper/footer badges, and smoothly transition `activeLayer` to Layer 2 (`preview`).
  - **Diff Controls (Layer 2)**: `setAdjustPreviewScope`, `undoAdjustStep`, `removeAdjustStep`, and `resetAdjustPreview` patch only the Layer 2 diff table/chips, Layer 3 summary, and stepper/footer counters in place. If all steps are removed, the pipeline smoothly slides back to Layer 1 (`edit`) and disables Layers 2–3 until a new rule is added.
  - **Save Flow (Layer 3 & Persistent Footer)**: `saveAdjustedModel` validates the dated model name against active models, toggles footer/Layer 3 spinner state in place, persists via the existing data SDK to Firestore/local storage, and triggers a clean post-save dashboard refresh upon completion.

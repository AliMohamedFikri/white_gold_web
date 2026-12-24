# Model Creation Wizard & Drag-and-Drop Column Ordering

Replace the oversized model creation dialog with a focused full-screen 3-phase wizard (matching the New Bill flow), reorder default categories so **حمالة** sits immediately next to the fixed **المقاس** column on the right, and upgrade column ordering in both Create Model and Edit Model to smooth press-and-drag reordering with a two-line drag handle and a pinned **المقاس** reference anchor.

## User Review & Critical Decisions

> [!IMPORTANT] All core preferences from your answers are locked in below. Review the pipeline steps, drag-and-drop interaction, and bill-sorting safeguard before approving.

- **Confirmed — Creation Flow:** Build a **full-screen step-by-step wizard** (same pattern as New Bill) with a compact progress indicator, Back/Next navigation, and final summary review before creating a model.
- **Confirmed — Default Category Order:** Reorder the default category list so **`حماله` sits on the right immediately beside `المقاس`**: left-to-right `[سليب] → [شورت] → [كلسون] → [كم] → [نصف كم] → [حماله] → [المقاس]`.
- **Confirmed — Shared Ordering UX:** Add the **two-line drag-and-drop handle (`=`)** and the **fixed, non-draggable `المقاس` reference row** to **both** the new Create Model wizard and the Edit Model Column Manager.
- **Safeguard — Smart Bill Sorting:** Keep bill row smart sorting reading right-to-left starting from the column next to `المقاس` (so `حماله` still sorts first in bills), independent of the new left-to-right default list order.

---

## 1. Overview & Core Concept

- **What It Does:**
  1. Breaks creating a pricing model into **3 bite-sized full-screen phases** instead of a tall scrolling popup:
     - **Phase 1 — البيانات الأساسية:** Model name (with optional quick format hint like `A_25-10`) and unit system (`دستة 12 قطعة` / `قطعة`).
     - **Phase 2 — نطاق المقاسات:** Start size (`من مقاس`), end size (`إلى مقاس`), and a live preview strip of the generated sizes (`S / M / L / ...` tags included).
     - **Phase 3 — أعمدة الفئات والترتيب:** Editable category columns with a **two-line drag handle (`=`)** for direct drag-and-drop reordering, add/delete/rename controls, a **pinned fixed `المقاس` anchor** directly beneath the draggable list (showing how `حماله` rests right beside `المقاس`), and a live left-to-right table header preview before saving.
  2. Replaces clunky one-by-one up/down arrow stepping in **both** Create Model and Edit Model with fluid vertical **hold-and-drag** reordering triggered by pressing the end drag handle (`=`).
  3. Updates the default template order so every newly created model naturally places **`حماله`** right beside **`المقاس`**, matching how factory price sheets are read.
- **Target Audience:** Factory owners and staff working on Arabic (RTL) phones and tablets who create or reorganize pricing models regularly.
- **Key Value:** Dramatically faster model setup with zero cramped modal scrolling, instant spatial clarity of how columns sit relative to `المقاس`, and effortless one-motion drag reordering.

---

## 2. User Experience & Visual Design

### Key User Flows

1. **Full-Screen New Model Wizard (3 Phases)**
   - Tapping the bottom-left **`نموذج جديد`** FAB opens the full-screen wizard with a top back arrow, clear title (`نموذج تسعير جديد`), and a 3-step visual progress bar (`1. الأساسيات` → `2. المقاسات` → `3. الأعمدة والترتيب`).
   - **Step 1 (البيانات الأساسية):** Focused card for model name and unit chips (`دستة (12 قطعة)` / `قطعة`). `التالي` validates a non-empty model name.
   - **Step 2 (نطاق المقاسات):** Focused card for `من مقاس` and `إلى مقاس` with numeric keyboard input and an instant chip preview showing the exact count and generated size sequence (including letter tags like `S`, `M`, `L` where applicable). Validates valid bounds before proceeding.
   - **Step 3 (أعمدة الفئات والترتيب):**
     - Defaults pre-populated with `[سليب, شورت, كلسون, كم, نصف كم, حماله]` so `حماله` automatically sits immediately above/next to the fixed `المقاس` reference row.
     - Drag the **two-line handle (`=`)** on any column row to smoothly lift, shadow, and swap it into any target slot in one motion.
     - Below the draggable rows sits a locked, visually distinct **`المقاس • ثابت على اليمين`** reference row with a lock badge so there is zero guesswork about column placement.
     - Directly above sits a live left-to-right mini header strip (`[سليب] [شورت] ... [حماله] [المقاس]`) mirroring the exact PNG and Excel export layout.
     - Inline rename, add new column, and delete column actions (keeping at least 1 category, rejecting duplicate/blank names).
     - Tapping **`إنشاء النموذج`** saves the model and opens it (or returns smoothly to the Pricing tab with confirmation toast).
   - Hardware/gesture Back and header Back step cleanly backwards (`Step 3 → Step 2 → Step 1 → Exit`).

2. **Edit Model Column Manager (Upgraded)**
   - Uses the **exact same shared drag-and-drop Column Manager** component as Step 3 of the creation wizard:
     - Two-line drag handle (`=`) on every row to reorder columns in a single drag gesture.
     - Pinned fixed **`المقاس • ثابت على اليمين`** anchor row directly below the draggable columns.
     - Live left-to-right header preview strip matching Preview, PNG, and Excel exports.
     - Stable internal column IDs so renaming, reordering, adding, or deleting never drops typed cell prices.
     - Delete confirmation dialog when removing a column that already contains prices.

### Visual Identity & Theme

- **Aesthetic Direction:** Matches the **Heritage Egyptian Cotton** White Gold design system (`Cairo` RTL typography, Warm Cotton Ivory light mode, Warm Espresso-Charcoal dark mode with `#211E1C` elevated surfaces and faint `rgba(255,255,255,0.08)` borders).
- **Wizard Step Indicator:** Active step uses `WgCrimson` / `WgCrimsonSoft`, completed steps show an emerald check indicator (`WgSuccessBg` / `WgEmerald`), upcoming steps stay muted (`WgSurfaceVariant` / `WgTextSecondary`).
- **Dragged Row Feedback:** Subtle scale (`1.02x`), elevated shadow, crimson highlight border (`WgCrimson`), and light haptic tick (`HapticFeedbackType.TextHandleMove` / `LongPress`) whenever the row crosses into a new slot.
- **Fixed Size Reference Row:** Anchored with `WgCrimsonSoft` / `WgIndigo` accent and a lock icon (`ثابت • يمين الجدول`) so it visually separates from draggable category rows.
- **Touch Targets & Controls:** Full `48.dp × 48.dp` touch target around every drag handle (`=`), delete button, and step button; `heightIn(min = 48.dp)` on Next/Back/Create buttons with high-contrast dark-mode-safe filled button colors.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Full-Screen Wizard Matching New Bill**
  - *Chosen Approach:* Route New Model as a full-screen destination (`AppScreen.NewModel`) instead of an `AlertDialog`.
  - *Why:* Gives drag-and-drop reordering plenty of room without fighting dialog scroll constraints or the software keyboard, and feels native alongside the New Bill flow.
  - *Alternatives Considered:* Keeping everything inside a cramped scrolling popup (poor drag UX on mobile screens).

- **Decision 2: Reorder Default Category Array + Preserve Bill Smart Sort**
  - *Chosen Approach:* Set the default template order to `[سليب, شورت, كلسون, كم, نصف كم, حماله]` so `حماله` sits at the rightmost category slot beside `المقاس` in Preview, PNG, and Excel without extra reversal hacks. Simultaneously keep bill row smart sorting anchored from the `المقاس` edge inward so bill items continue sorting `حماله → نصف كم → كم → كلسون → شورت → سليب`.
  - *Why:* One clean source of truth for model tables and exports with zero disruption to existing bill sorting behavior.
  - *Alternatives Considered:* Re-introducing `.reversed()` hacks in export renderers (contradicts the previous column-order alignment).

- **Decision 3: Custom Pointer-Drag Handle vs. Adding a Third-Party Library**
  - *Chosen Approach:* Implement a lightweight, zero-dependency Jetpack Compose drag-handle reorderable column using `pointerInput` vertical drag gestures scoped **strictly** to the two-line handle icon (`=`) with measured row offsets, animated elevation, live index swapping, and haptic ticks.
  - *Why:* Keeps APK size minimal, avoids external dependency version conflicts, and allows normal vertical page scrolling anywhere outside the drag handle without gesture fights.
  - *Alternatives Considered:* Long-press dragging across the whole row (conflicts with text input focus and page scrolling) or adding an external drag-and-drop library.

- **Decision 4: Shared Reusable Column Editor Component**
  - *Chosen Approach:* Power both Wizard Step 3 and Edit Model with the same drag-and-drop Column Manager and fixed Size reference component.
  - *Why:* Consistent muscle memory, identical visual order rules, and zero duplicated logic.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architecture & Component Diagram

```text
┌──────────────────────────────────────────────────────────────────────┐
│                         Pricing Screen (FAB)                         │
│                               │                                      │
│                               ▼  AppScreen.NewModel                  │
│   ┌──────────────────────────────────────────────────────────────┐   │
│   │               New Model Wizard (3-Phase Pipeline)            │   │
│   │  [1. البيانات الأساسية] ──► [2. نطاق المقاسات] ──► [3. الأعمدة] │   │
│   │                                                      │       │   │
│   │                      Shared Reorderable Column Manager ◄─────┼───┼── Edit Model
│   │                      ├─► Live L→R Preview Strip              │   │
│   │                      ├─► Draggable Rows (= handle, swap)     │   │
│   │                      └─► Fixed Locked Row: [المقاس • يمين]   │   │
│   └──────────────────────────────────────────────────────────────┘   │
│                               │                                      │
│                               ▼  Save ordered categories             │
│         [سليب, شورت, كلسون, كم, نصف كم, حماله] + المقاس (right)      │
│         ├──► Preview & PNG Export  (exact left→right match)          │
│         ├──► Excel (.xlsx) Export  (exact left→right match)          │
│         └──► Bill Smart Sort (reads right→left from المقاس inward)   │
└──────────────────────────────────────────────────────────────────────┘
```

### Data Model & State

- **Navigation:** Add `AppScreen.NewModel` routed from the Pricing FAB; Back steps cleanly through wizard phases (`3 → 2 → 1 → Pricing Tab`).
- **Default Categories:** Reorder `DEFAULT_CATEGORIES` to `listOf("سليب", "شورت", "كلسون", "كم", "نصف كم", "حماله")` (left→right with `حماله` adjacent to `المقاس` on the right), and preserve a dedicated `BILL_SORT_CATEGORIES = listOf("حماله", "نصف كم", "كم", "كلسون", "شورت", "سليب")` fallback list so smart bill sorting remains unchanged.
- **Drag State (inside shared Column Manager):**
  - Track `draggedId`, vertical `dragOffsetY`, measured row heights (`onSizeChanged`), and `hapticFeedback`.
  - Pressing and dragging the two-line handle (`=`) translates the active row smoothly on the Y axis and swaps adjacent columns as soon as displacement crosses half the neighbor row's height, clamping strictly within category bounds so nothing can drag past the pinned **`المقاس`** reference row.
  - Because each row holds a stable unique `colId`, typed names and cell prices follow the row seamlessly across every swap.
- **Persistence:** No changes to Firestore schema, security rules, or Google Drive JSON structure.

### Interactive Component & State Mapping

| User Interaction | State Mutation / Action | Safeguard / Feedback |
|---|---|---|
| Tap `نموذج جديد` FAB on Pricing | Opens full-screen `NewModelWizard` at Step 1 | Bottom nav hides for focused editing |
| Tap `التالي` in Step 1 | Advances to Step 2 | Blocks if model name is blank |
| Edit `من مقاس` / `إلى مقاس` in Step 2 | Recomputes size range preview live | Clamps valid even range and shows exact size count + tags |
| Drag `=` handle vertically in Step 3 or Edit | Lifts row, triggers subtle haptic, swaps order live | Clamped above fixed `المقاس` anchor; scrolling works outside handle |
| Rename / Add / Delete column | Mutates `editableColumns` by stable `colId` | Rejects blank/duplicate names; confirms before deleting priced column |
| Tap `إنشاء النموذج` (Step 3) | Creates model with ordered categories and exits wizard | Shows toast confirmation and displays updated model immediately |
| Save edits in Edit Model | Updates model categories in exact dragged order | Preview, PNG, and Excel update immediately to match |
| Add/sort bill rows | Reads model category index from `المقاس` edge inward | Keeps `حماله` sorting first before `نصف كم`, `كم`, `كلسون`, `شورت`, `سليب` |

# Profile Timeline Sort Toggle & Cleaner Cards

Add a compact ascending/descending chronological sort toggle above the timeline cards inside the **Profile Timeline** screen (shared by both **Fabric** and **Sewing** profiles), defaulting to **newest first** so the currently active point appears right at the top. Remove the numbered `نقطة X` labels for a cleaner, more scannable card layout.

## User Review & Critical Decisions

> [!IMPORTANT] All clarifying questions from Turn 1 are confirmed and locked into this plan.

- **Confirmed Decision 1 (Default Order):** Open with **newest first (latest active point at the top)**.
- **Confirmed Decision 2 (Point Labels):** **Remove** the numbered `نقطة 0`, `نقطة 1`, … labels completely.
- **Confirmed Decision 3 (Placement):** Place a **compact sort toggle right above the timeline cards** (between the Add button and the vertical timeline list).

## 1. Overview & Core Concept

- **What It Does:** Adds a compact count-and-sort bar above the vertical timeline cards showing total points on one side and an interactive sort toggle pill (`الأحدث أولاً ↓` / `الأقدم أولاً ↑`) on the other, while removing redundant numbered badges from every card.
- **Target Audience / Persona:** Factory managers maintaining long-running Fabric and Sewing pricing timelines (up to 60 dated points per profile) who want to see the currently active version immediately without scrolling to the bottom.
- **Key Value:** Faster access to the latest active settings, cleaner card hierarchy without confusing renumbering, and consistent sorting behavior matching the Exchange Rate and Costing history screens.

## 2. User Experience & Visual Design

- **Key User Flows:**
  1. Open **النقاط الزمنية** from any Fabric or Sewing profile's `⋮` menu → the **currently active point** (`الأحدث • نشط`) sits at the very top with its green highlight, followed by older versions in reverse chronological order.
  2. Tap the compact sort toggle pill (**الأحدث أولاً ↓**) above the list → switches to **الأقدم أولاً ↑**, placing the earliest starting point at the top and the active point at the bottom.
  3. Add, edit, or delete a point → date ranges (`2024-12-01 ← 2025-11-30` and `2026-12-01 ← الآن`) remain accurate and the green active styling always stays pinned to the chronologically newest point regardless of sort order.
  4. Tap a card body or its `⋮` menu to edit or delete a point — unchanged.
- **Visual Identity & Theme:**
  - *Aesthetic Direction:* Consistent White Gold precision cards with calm vertical rhythm.
  - *Sort Bar Styling:* Clean two-sided row above the cards — subtle muted count label (`4 نقاط`) on the right in RTL, and a compact pill (`WgSurface` / `WgOutline` border, `WgCrimson` directional arrow, `maxLines = 1, softWrap = false`, `48.dp` min touch target height) on the left.
  - *Cleaner Timeline Cards:* Without the `نقطة X` badge, older cards place their LTR-isolated date range (`2024-12-01 ← 2025-11-30`) directly on the top header row beside the `⋮` overflow menu to remove wasted vertical space. The chronologically newest card displays the single-line `الأحدث • نشط` emerald badge beside `⋮` with its date range right beneath it.
  - *Timeline Connectors:* Top and bottom vertical line segments always connect strictly based on visual position (no hanging line above the top card or below the bottom card), while node dot color and card tint always follow the chronologically latest active point.
- **Interactive Feedback & Motion:**
  - Material ripple feedback on the sort toggle pill, instant in-memory reordering, and clear TalkBack accessibility description announcing the current sort direction.

## 3. Key Product Decisions & Trade-Offs

- **Decision 1: Compute Active Ranges & Latest Flag Before Reversing**
  - *Chosen Approach:* Derive each point's `endDateText` (`previousDayKey(nextPoint.effectiveDate)`) and `isLatestActive` flag from the canonical ascending list first, then reverse for display when **newest first** is selected.
  - *Why:* Prevents reversed timelines from calculating bogus end dates or highlighting the oldest point in green.
  - *Alternatives Considered:* Reversing raw items before computing end dates — rejected because it would break date-range math and active badges.
- **Decision 2: Reuse Existing Sort Direction Enum**
  - *Chosen Approach:* Reuse the existing `HistorySortDirection` (`DESCENDING` / `ASCENDING`) state model already used by both history screens.
  - *Why:* Keeps terminology (`الأحدث أولاً` / `الأقدم أولاً`), icons (`↓` / `↑`), and behavior identical across the whole app.
- **Decision 3: Decouple Visual Connectors from Active Point State**
  - *Chosen Approach:* Use `isTopItem` / `isBottomItem` solely for vertical connector line visibility and bottom spacing, and `isLatestActive` solely for green active badge, node dot, and card border/background styling.
  - *Why:* Ensures the vertical timeline looks continuous and polished in both sort directions without stray lines.

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

- **Architecture & Component Diagram:**

```text
┌─────────────────────────────────────────────────────────────────────┐
│          ProfileTimelineScreen (Shared: Fabric & Sewing)            │
│  • Header (Back + Profile Name)                                     │
│  • Info Banner (Earliest active date explanation)                   │
│  • Add Timeline Point Button                                        │
│  • Count & Sort Bar: [X نقاط]  ─────────  [الأحدث أولاً ↓] (toggle)  │
│  • Vertical Timeline List                                           │
│     ├─ Top-to-bottom connectors driven by visual index              │
│     ├─ Green dot / card tint / "الأحدث • نشط" driven by active flag │
│     └─ Date range + optional note + summary + ⋮ menu (no "نقطة X")  │
└─────────────────────────────────────────────────────────────────────┘
                              ▲
                              │
┌─────────────────────────────┴───────────────────────────────────────┐
│                In-Memory Derived Timeline Entries                   │
│  Canonical ascending points ─▶ compute endDateText & isLatestActive │
│                             ─▶ reverse when DESCENDING (default)    │
└─────────────────────────────────────────────────────────────────────┘
```

- **Data Model & State:**
  - Lightweight internal `DisplayedTimelinePoint(point, endDateText, isLatestActive)` derived via `remember(items, sortDirection)`.
  - `sortDirection` defaults to `HistorySortDirection.DESCENDING` (newest first) in local screen state — zero changes to Firestore, DataStore, JSON backups, or costing calculations.
- **Interactive Component & State Mapping:**
  - Tapping the sort toggle pill (`profile_timeline_sort_toggle`) calls `sortDirection = sortDirection.toggle()`, immediately flipping arrow icon, label text, accessibility announcement, and visual card order.
  - Adding/editing/deleting points updates `items` as before; derived timeline entries recompute automatically while keeping the user's current sort direction.
  - Empty-state card fallback remains safe if `items` is empty; single-point timelines omit the delete menu option and hide vertical connector stubs cleanly.

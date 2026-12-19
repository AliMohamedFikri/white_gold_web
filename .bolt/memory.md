# Project memory

## Product intent & audience

- Invoicing app; user creates invoices and needs customer data managed across sessions and devices.
- User is detail-oriented about data ownership: asked where data lives (Google Drive vs local), wants review before any changes are committed.

## Brand personality & voice

- Not yet established; no explicit brand guidance given.

## Visual design & UX direction

- Invoice creation includes a Customer name stage (Optional) supporting either free-typed names or selection from a customers list.
- User favors recommended/managed workflows: a dedicated Customers management surface (add/edit/delete) is requested, not just inline selection on invoices.

## Decisions, constraints & rationale

- Add a managed Customers list (not auto-deriving names solely from past invoices).
- Typing a new customer name during invoice creation auto-saves that customer to the managed list.
- Customers list gets its own screen for add/edit/delete management, in addition to invoice-time selection.
- Customers data must use the same storage path as invoices: Google Drive (single JSON file) when signed in; localStorage fallback otherwise (device-local, not synced).
- Constraint: nothing is committed or changed before user review — research-only steps were performed; await explicit approval.

## Open questions & assumptions

- Assumption: storing customers inside the existing Drive-synced JSON data file is acceptable (not yet confirmed by user).
- Unconfirmed: whether offline/local-only customers should merge into Drive data on first sync, and how duplicates/name collisions should be handled.
- No explicit review/approval given yet for the Customers feature implementation.
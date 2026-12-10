# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences with different scope (confirmed): store staff entering production and waste quantities during a shift, and supervisors/admins reviewing the same accumulative data. The primary job is fast, repeatable quantity entry on a phone.

## Product Purpose

Accumulative daily production & waste tracking for a Gong Cha store (TP6). Each entry accumulates into a per-date "Sheet" total per SKU, replacing manual tallying. Success = staff can record a batch in seconds and the sheet total stays correct and auditable.

## Positioning

Accumulate-then-review model: every input is a draft that previews its effect on the recorded total (current + delta → new total) before a single review-and-save commit, with a per-date activity log. Not a form post — a running ledger.

## Operating Context

- Single-file prototype (`index.html`), mobile-shell layout (~430px), Bahasa Indonesia copy.
- Used across a shift; date picker defaults to yesterday before 18:00, today after (report for the closed day).
- Prototype goal: validate the flow before building the real app — speed over polish, but the UI should not undermine confidence in the data.

## Capabilities and Constraints

- Two report modes: Produksi / Waste. Waste flips Tea Base UOM GR → ML.
- Three operations: + Tambah Batch (accumulate), − Kurangi (clamp at 0), = Set Total (exact override).
- Search over SKU names + aliases; category chips incl. Tercatat/Draft filters; per-SKU step sizes.
- Draft state per mode; review sheet commits all drafts to simulated sheet totals and appends to activity log.
- **Preserve:** the SKU list, names, UOM, categories, and per-SKU step values are real product data — do not alter.
- Data is simulated in-memory (`state` object); no backend yet.

## Evidence on Hand

- `index.html` — working prototype with real SKU data (Tea Base, Coffee & Syrup, Toppings & Foam categories).

## Product Principles

- Speed of entry above all — stepper + typeable input per SKU, minimal friction.
- Never surprise the ledger — every edit previews its math before commit; review sheet before save.
- One running total per SKU per date — accumulation is the product.

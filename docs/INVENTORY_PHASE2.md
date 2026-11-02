# Inventory Phase 2: returns, conversions, cutting plans, reservations, reorder

Builds on Phase 1 (apply that patch first). Everything here is new files and two new tables;
the only existing code touched is the outward-approval route (an optional hook behind a flag)
and the live inventory list (one extra field).

## Deploy

1. `npx prisma db push` adds `stock_reservations` and `stock_postings`. Nothing existing changes.
2. Optional environment variables:

| Variable | Purpose |
| --- | --- |
| `STOCK_HONOR_RESERVATIONS=true` | Reserved stock is protected from other removals, and outward dispatches that carry a sales order use up that order's reservations. Off by default, so nothing about existing dispatching changes until you switch it on. |
| `REORDER_CRON_SECRET` | Lets a scheduled job call `POST /stock/reorder` with header `x-cron-secret`, without a user session. |
| `REORDER_LEAD_DAYS` | Days added to today for the required date on auto-created indents (default 7). |

## What the existing records do now

These records used to be notes only. They now have a step that changes stock. Nothing is posted
automatically: old records are untouched until someone calls the endpoint for them.

| Record | Endpoint | Stock effect |
| --- | --- | --- |
| Vendor return | `POST /vendor-returns/[id]/approve` `{ "warehouse_id": "...", "stage"?: "RM" }` | Removes the returned quantity from that warehouse (use `"stage": "REJECTED"` for goods that failed inspection). DRAFT becomes APPROVED. |
| | `POST /vendor-returns/[id]/reject` | DRAFT becomes REJECTED. No stock effect. |
| | `POST /vendor-returns/[id]/returned` | APPROVED becomes RETURNED. No stock effect (stock left at approval). |
| Material conversion | `POST /material-conversions/[id]/post` `{ "to_stage": "WIP", "from_stage"?: "RM", "warehouse_id"?: "...", "output_item_id"?: "...", "output_qty"?: 20 }` | Moves the recorded quantity from `from_stage` to `to_stage` in one warehouse (defaults to the machine's warehouse). If the process makes a different item, pass the output item and quantity. Can be posted once. |
| Cutting plan | `POST /cutting-plans/[id]/consume` `{ "warehouse_id": "...", "consumed"?, "waste"?, "reusable_offcut"? }` | Removes `consumed` (default: the plan's consumed, else stock needed) and puts the reusable offcut back as stock of the same item. OPEN or APPROVED becomes CONSUMED. `waste` is recorded on the plan only; it is part of `consumed`, not extra. |

All of these run in one database transaction, write ledger rows (movement types `VENDOR_RETURN`,
`CONVERSION_OUT`, `CONVERSION_IN`, `CUTTING_CONSUME`, `CUTTING_OFFCUT`) and refuse to run twice.
If stock is short, nothing is saved and the record stays as it was.

## Reservations

- `POST /stock/reservations` `{ "item_id", "warehouse_id", "qty", "stage"?, "reference"?, "reason"? }`
  sets stock aside. It fails when unreserved stock (current minus booked) is smaller than `qty`.
  Use the sales order number as `reference`.
- `POST /stock/reservations/[id]/release` gives the unused quantity back.
- `GET /stock/reservations` lists them (filters: `item_id`, `warehouse_id`, `status`, `reference`).
- The outstanding reserved quantity is kept in `live_inventory.booked`. `GET /live-inventory` now
  also returns `available` (current stock minus booked).
- With `STOCK_HONOR_RESERVATIONS=true`: an outward dispatch, vendor return, conversion or cutting
  plan cannot remove stock that is reserved for someone else, and an approved outward dispatch whose
  sales order matches a reservation consumes it (oldest first, partly if needed).

## Reorder

- `GET /stock/reorder?site_id=` previews what would be ordered. Creates nothing.
- `POST /stock/reorder` `{ "site_id"? }` creates one draft purchase indent (status FOR_APPROVAL,
  requested by "Auto Reorder") per site. Allowed for Admin, Manager, Supervisor, or a caller with
  the `x-cron-secret` header.
- Rules: only raw-material-stage stock of RAW_MATERIAL and TRADING items; a row triggers when
  available stock (current minus booked) is at or below its reorder level and the level is above 0;
  the quantity brings it up to the max level (or twice the reorder level if no max is set); quantity
  already on open indents (FOR_APPROVAL, APPROVED, ISSUED, PARTIALLY_RECEIVED) for the same site
  and item is subtracted, so running it again does not duplicate.
- Schedule it with any cron, for example once a day:
  `curl -X POST -H "x-cron-secret: $REORDER_CRON_SECRET" https://your-host/api/v1/stock/reorder`

## Known gaps

- There are no buttons for any of this yet. The endpoints are in place; the screens (approve a
  return, post a conversion, consume a plan, reserve stock, reorder preview) still need building.
- The "Adjust Stock" dialog can still overwrite `booked` by hand. A manual value will not match the
  sum of active reservations. Prefer reservations, or remove `booked` from that dialog.
- A partly received indent counts in full as "open", so the reorder quantity can be slightly low.
  Open purchase orders that were raised without an indent are not counted.
- Reorder looks at raw-material-stage stock only. Finished goods are not reordered.
- Quantities in existing tables are still `Float`; the new tables use `Decimal(18,4)`.

## Tests

`npm test` now runs 50 tests (Phase 1 plus Phase 2) against an in-memory fake database. They cover
each endpoint's success path, double-post protection, rollback when stock is short, reservation
behaviour with the flag on and off, reorder maths and the cron-secret access rules.
They do not exercise real MySQL locking.

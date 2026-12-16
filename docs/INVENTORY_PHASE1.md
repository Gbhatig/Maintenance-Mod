# Inventory Phase 1: stock ledger, transfers, adjustments, safer approvals and login

This change adds a stock ledger, warehouse transfers and reasoned adjustments, and fixes five
problems in the existing inventory and login code. Everything new lives in new files and new
tables; existing tables are not altered.

## Before you deploy

1. **Rotate the database password.** The old `Dockerfile` contained the production
   `DATABASE_URL` (user, password, host) in plain text, and it is still in the git history of a
   public repository. Treat that password as exposed. Change it on the database server.
2. Provide secrets when the container starts instead of baking them into the image:
   `docker run -e DATABASE_URL=... -e AUTH_SECRET=... -p 3000:3000 <image>`
3. Create the new tables: `npx prisma db push` (adds `stock_ledger`, `stock_adjustments`,
   `stock_transfers`, `stock_transfer_lines`; nothing existing is changed).
4. Give people passwords (see "Login rollout").

## What changed

| Area | Change |
| --- | --- |
| Stock service | `src/lib/stock-service.ts`: one function (`postMovement`) changes stock and writes a ledger row inside a single DB transaction. Removing stock is one guarded UPDATE, so two requests cannot both take the same stock. |
| Approve transaction | `transactions/[id]/approve` now runs in one DB transaction (status, stock and ledger together), claims the approval atomically so it cannot run twice, and refuses WITHDRAWN transactions. Responses and error text are unchanged. |
| PO received quantity | Approval no longer sets each PO line's received quantity to the ordered quantity. Quantities are added once, when the inward is created, and approval only re-evaluates the PO status from them. |
| Manual stock edits | `POST /live-inventory` and `PUT /live-inventory/[id]` still overwrite as before but now write a ledger row (who, how much, optional `reason`). |
| Delete-all | `DELETE /live-inventory` with no filter now needs `confirm=DELETE_ALL`. The "Clear all" button sends it. Removed rows that held stock are written off in the ledger first. |
| Login | Passwords are now checked (scrypt hashes), tokens are signed (HS256), and a `mm_session` cookie is set so the existing pages keep working. |
| Middleware | `src/middleware.ts` verifies the session and sets trusted `x-user-*` headers (it always strips client-sent ones). Sign-in is required by default: anonymous requests get 401 / redirect to `/login`. Set `AUTH_ENFORCE=false` only for local development. |
| System format | `POST /system/format` (wipes the database) is disabled in production unless `ALLOW_SYSTEM_FORMAT=true`, and needs the Admin role when sign-in is enforced. |
| Dockerfile | Removed the hard-coded `DATABASE_URL`. |

## New endpoints

All under `/api/v1/stock`.

**`GET /ledger`** movement history, newest first. Filters: `item_id`, `warehouse_id` (comma
separated ok), `site_id`, `stage`, `movement_type` (`GRN`, `MRN`, `TRANSFER_IN`, `TRANSFER_OUT`,
`ADJUSTMENT`, `MANUAL_EDIT`), `from`, `to`, `q` (reference no. or reason), `page`, `page_size`.

**`POST /adjustments`** correct stock with a mandatory reason.
```json
{ "item_id": "...", "warehouse_id": "...", "stage": "RM", "mode": "SET", "quantity": 120, "reason": "Cycle count 15 Oct" }
```
`mode` is `SET` (quantity is the new level) or `DELTA` (quantity is added or removed).
`GET /adjustments` lists them.

**`POST /transfers`** move stock between warehouses, all lines or none.
```json
{ "src_warehouse_id": "...", "dest_warehouse_id": "...", "items": [{ "item_id": "...", "qty": 10 }], "notes": "Restock yard" }
```
`stage` per line is optional (manufactured items default to `FG`, others to `RM`).
`GET /transfers` lists them.

## Login rollout

The app has no screen or API that creates a login user, and existing users may have no password,
so enforcement is opt-in:

1. Set `AUTH_SECRET` (16+ characters). Required in production.
2. Create or update logins: `npm run user:set-password -- <username> <password> [empCode]`
   (pass `empCode` to create a login for an existing employee), or seed a first admin with
   `SEED_ADMIN_PASSWORD='...' npm run db:seed` (note: the seed wipes the database, as before).
3. Check that signing in works. Sign-in is enforced by default (`AUTH_ENFORCE=false` turns it off for local development only).
4. Behind HTTPS also set `AUTH_COOKIE_SECURE=true`.

Users without a password cannot sign in. `AUTH_ALLOW_PASSWORDLESS=true` restores the old
"any password works" behaviour for them; use it only while migrating.
`AUTH_ENFORCE` and `AUTH_SECRET` must be set at build time and at run time because the
middleware runs on the edge runtime.

## Behaviour changes to confirm

- Approving an inward no longer forces PO line received quantities up to the ordered quantity.
  A PO is `RECEIVED` only when received >= ordered, otherwise `PARTIALLY_RECEIVED`.
- A user without a password can no longer sign in (unless `AUTH_ALLOW_PASSWORDLESS=true`).
- The login screen no longer pre-fills `admin` / `admin123`.
- `POST /system/format` is off in production by default.

## Known gaps (not part of this change)

- `POST /purchase-orders/[id]/receive` still updates PO quantities without moving stock, and the
  inward-transaction flow does the same counting; they are two separate receiving paths and
  should be merged into one.
- Shop-floor OTP login on the login page is still a stub (any 6 digits) and does not create a
  session; it needs an SMS provider.
- No login rate limiting or lockout counter. `User.isLocked` is respected but nothing sets it.
- Only the delete-all, delete-by-id and format endpoints check roles; other routes only require
  being signed in.
- Quantities are still `Float` in existing tables. Ledger, adjustment and transfer quantities are
  `Decimal(18,4)`.
- Ledger rows keep item and warehouse as plain ids (no foreign keys) so existing models are untouched.
- Return notes, material conversions and cutting plans did not change stock in Phase 1; see
  `INVENTORY_PHASE2.md`.

## Tests

`npm test` runs 25 unit tests (stock service, approve route against an in-memory fake database,
tokens, passwords, middleware). They do not need a database.

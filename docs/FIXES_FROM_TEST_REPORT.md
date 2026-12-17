# Fixes from the December 2026 test report

The app was tested against the warehouse flow: a sub-warehouse asks the Central
Warehouse for material; if Central has it, Central dispatches it; if not, HQ
approves and orders from a vendor; goods arrive at Central and are then sent on.
This branch fixes what that testing found.

## What changed

| # | Problem | Fix |
|---|---|---|
| 1 | With sign-in on, every stock move and approval failed with "not provisioned" | The login token now carries the employee login id (`eid`); permission checks use it. Admins are not limited by site grants. |
| 2 | Anyone could borrow another user's rights with the `x-employee-user-id` header | The middleware removes that header and sets it only from the verified token. |
| 3 | Site rules trusted the site id sent by the browser | Approvals and PO creation read the user's sites from the database (`lib/caller-sites.ts`). Rights are checked at the approver's Central/HQ site. |
| 4 | Busy moments gave server errors (deadlocks) | Stock transactions are retried on deadlock / write conflict (`retryOnConflict` in `lib/stock-service.ts`). |
| 5 | More goods than ordered could be received | Receipts against a PO are refused above the remaining quantity, and against DRAFT or CANCELLED POs. |
| 6 | The quality check could be skipped by sending a status | The server sets the starting status; inward notes always start as `IQC_PENDING`. |
| 7 | Password hashes were returned by the IAM endpoints | Removed from all IAM responses (`lib/sanitize.ts`). |
| 8 | Some API lists were frozen at build time | Every API route is marked `dynamic = 'force-dynamic'`. |
| 9 | Many create/change/delete routes had no role check | Role checks added to 52 handlers (Admin only for sites, users and IAM). |
| 10 | A sub-site warehouse could be labelled CENTRAL | A warehouse's role always follows its site type. |
| 11 | A sub-site could accept a Central delivery before Central approved the dispatch (stock appeared from nothing) | Acceptance is refused until the matching dispatch is approved. |
| 12 | Dispatch approval was checked at the destination site | Checked at the source warehouse's site for outward moves. |
| 13 | Two documents created in the same millisecond got the same GRN/MRN number | A random suffix is added (`MRN-123456K3F9`). |
| 14 | Indent stayed ISSUED after its PO was received; an indent could be approved twice | Indent follows the PO status; approval only from FOR_APPROVAL. |
| 15 | PO "approve" could reset a received PO to ISSUED; HQ could not approve | Only DRAFT POs can be approved, by HQ, with rights checked at HQ. |
| 16 | No limit on wrong passwords | 8 failures per username in 15 minutes gives 429 (`lib/login-throttle.ts`, in memory). |
| 17 | Raw database errors and broken JSON returned 500 | `lib/api-error.ts`: 400 for bad JSON, 409 for duplicates, 404 for missing records; database text is never sent. |
| 18 | Slow pages | Deadstock report: one query instead of one per stock row (4.4 s to 0.7 s). Live inventory reads only needed columns. Optional `page` / `page_size` on live inventory and indents. |
| 19 | Sign-in was off by default | On by default; `AUTH_ENFORCE=false` turns it off for local development. |
| 20 | Requisitions could be raised on another sub-warehouse | Requisitions must be raised on the Central Warehouse. |
| 21 | E2E script wrote to a fixed Windows path | Writes to `./e2e_results.json` (or `E2E_RESULTS_PATH`). |

## Before you deploy

- **Sign-in is now required by default.** Make sure every account has a password
  (`npm run user:set-password -- <user> <password>`) and `AUTH_SECRET` is set.
- **Users must sign in again** after deploy so their token carries the new `eid` claim.
- **Staff need site assignments:** Central/HQ approvers are recognised by the sites on
  their employee record.
- The login throttle is per server process; with several instances, move it to a shared store.

## Tests

- `npm test`: 100 tests pass (8 new in `tests/report-fixes.test.ts`).
- `tsc --noEmit` and `next build` pass; lint has 0 errors.
- Live API tests through the full flow (85 checks, sign-in on): all pass.
- Concurrency: 10 parallel dispatch approvals against limited stock give exactly the
  right number of successes and clean 400 refusals, 0 server errors; stock never goes negative.

## Second round (after the audit log / HQ approval / site inward update)

The new features were tested end to end (98 live checks, 118 unit tests). These problems were found and fixed:

| # | Problem | Fix |
|---|---|---|
| 22 | A site could book its own receipt of **any** quantity against an approved Central dispatch, or receive the same dispatch twice. In testing, 30 dispatched bearings became 1,060 at the site. | A site receipt must match the dispatch's item and warehouse, and all receipts together cannot exceed the dispatched quantity. Approval checks this again. |
| 23 | Every sign-in audit entry was lost: `audit_log.diff` was `VARCHAR(191)`, too short for the sign-in details. | `diff` is now `TEXT`. **Needs a schema update on deploy** (`npx prisma db push` or a migration). |
| 24 | Every "MRN rejected" audit entry was lost: the person's name was saved as `actor_id` (must be a user id). | Logs the signed-in user's id; the name goes in the details. |
| 25 | `PATCH /purchase-indents/:id` could set any status (e.g. APPROVED without the approval checks, or back to FOR_APPROVAL after a PO). | Only rejection (REJECTED_WITHDRAWN) is allowed there, and only before a PO exists. Approval uses `/approve`. |
| 26 | Read-only Operators could open the audit log (sign-in IPs and devices). | Admin, Manager, Supervisor and Storekeeper only (still limited to their own sites). |

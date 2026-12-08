# Epistemic Boundaries Ledger

Related: [[ERP_Master_Intent]] · [[UI_UX_Graph]]

| ID | Status | Scope | Deterministic Evidence / Open Boundary | Linked Notes | Timestamp |
|---|---|---|---|---|---|
| `BASE-TESTS-71` | `[DEFINITIVE_VERIFIED]` | Existing `tests/*.test.ts` suite (`71` tests) | `npx tsc --noEmit` + `npm test` (71/71 pass) | [[ERP_Master_Intent]], [[Masters-Vendors]] | 2026-12-07T01:02:23Z |
| `HEURISTIC-REORDER` | `[DEFINITIVE_VERIFIED]` | `src/lib/reorder-service.ts` (`computeReorderSuggestions`) | Resolved via Co-Scientist tournament (`H3_HybridLeadTimeBuffered`, Elo `1292` vs `H0_Baseline` `1122`, `4/4` passed, `MAE=0`, `0` under-orders); promoted formula deducts partial PO receipts (`PurchaseOrderItem.receivedQuantity`) & active `StockReservation`s under `STOCK_HONOR_RESERVATIONS` | [[Live-Inventory]], [[Purchase-Orders]] | 2026-12-07T02:38:00Z |
| `HEURISTIC-MAINT-KPI` | `[EPISTEMIC_BOUNDARY]` | `src/lib/maintenance-service.ts` (`calculateMaintenanceKpis`) | Fixed `720h` fleet assumption & `95.0%` fallback PM compliance; queued for Co-Scientist tournament | [[Maintenance-Vehicle-Life]] | 2026-12-07T01:02:23Z |
| `HEURISTIC-VEHICLE-LIFE` | `[EPISTEMIC_BOUNDARY]` | `src/lib/vehicle-life-service.ts` (`calculateItemLife`) | Static `warningThresholdPct = 80`; queued for Co-Scientist tournament | [[Maintenance-Vehicle-Life]] | 2026-12-07T01:02:23Z |
| `PHASE1-CHRYSALIS-STITCH` | `[DEFINITIVE_VERIFIED]` | `scripts/chrysalis/{janitor,gate-runner}.ts`, `scripts/stitch/{state-sync,patch-weaver}.ts`, `governance/PROJECT_STATE.yaml` (`revision: 2`) | `prisma validate` (0), `tsc --noEmit` (0), `npm test` (71/71), `janitor` (errors=0, warns=39), `verify-package.mjs --validate-state` (`PASS`), `subject_digest=f875dbeac8b337e80307639b4527050c2c9d5b901c7ee108916affcc02c2ee56` | [[ERP_Master_Intent]], [[Live-Inventory]], [[Cutting-Plans]] | 2026-12-07T01:08:00Z |
| `GAP-MACHINES-GET-405` | `[EPISTEMIC_BOUNDARY]` | `src/app/inventory/cutting-plans/page.tsx` -> `GET /api/v1/machines` | Returns HTTP `405` on `/inventory/cutting-plans` load; `machines/route.ts` needs `GET` or switch lookup to `/api/v1/machines/tree` | [[Cutting-Plans]] | 2026-12-07T01:08:00Z |
| `CAP-IAM-RBAC-CORE` | `[DEFINITIVE_VERIFIED]` | `prisma/schema.prisma`, `src/lib/iam-constants.ts`, `src/lib/employee-provisioning-service.ts`, `src/lib/stock-service.ts`, `src/app/api/v1/iam/**`, `tests/employee-provisioning-rbac.test.ts` | Chrysalis `gate-runner.ts` passed all 5 gates (`prisma_validate`, `typecheck`, `unit_tests`, `janitor` `errors=0`, `governance_verify`); `governance/PROJECT_STATE.yaml` `revision: 3` (`subject_digest=4b2f7cfd99ec725b7613017233d7b3a2acf213cc83861325cead61fccea43835`); `/masters/employees` live UI & role preview verified at `200 OK` | [[IAM-Employee-Access]], [[ERP_Master_Intent]], [[UI_UX_Graph]] | 2026-12-07T01:34:00Z |
| `IAM-DRAWER-LIVE-ROW` | `[DEFINITIVE_VERIFIED]` | `src/components/EmployeeIamDrawer.tsx` & `http://localhost:3000/masters/employees` | Onboarded `Arjun Verma` (`EMP-0004`, `STORE_KEEPER`), verified One-Time Credential Card (`step_130_shot_1.png`), toggled `canPostStockMovement` OFF in `EmployeeIamDrawer` (`step_136_shot_1.png`), verified `AccessAuditLog` (`step_136_shot_2.png`), and verified disabled `+ Adjust Stock` on `/inventory/live` (`step_145_shot_1_inventory_live_rbac.png`) | [[IAM-Employee-Access]], [[UI_UX_Graph]] | 2026-12-07T02:38:00Z |
| `PHASE2-RBAC-AST-TOURNAMENT` | `[DEFINITIVE_VERIFIED]` | `scripts/chrysalis/{janitor,ast-extract,gate-runner}.ts`, `scripts/co-scientist/{harness,meta-review}.ts`, `src/lib/csv-parser.ts` | Added `RBAC_UNPROTECTED_MUTATION` janitor rule & guarded all critical `/api/v1/` mutation routes; burned down janitor warnings (`39 -> 31`, `errors=0`); all 5 `gate-runner.ts` gates passed | [[ERP_Master_Intent]], [[Epistemic_Ledger]] | 2026-12-07T02:38:00Z |

## Co-Scientist Reorder Hypothesis Tournament (Elo Standings)

| Rank | Hypothesis | Elo | W-L-D | Passed | MAE | Under-Orders |
|---|---|---|---|---|---|---|
| 1 | `H3_HybridLeadTimeBuffered` | 1292 | 7-0-5 | 4/4 | 0 | 0 |
| 2 | `H2_ReservationAware` | 1220 | 4-3-5 | 2/4 | 25 | 2 |
| 3 | `H1_PartialIndentDeducted` | 1166 | 2-4-6 | 2/4 | 62.5 | 2 |
| 4 | `H0_Baseline` | 1122 | 0-6-6 | 1/4 | 75 | 3 |

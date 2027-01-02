# IAM-Employee-Access

Related: [[ERP_Master_Intent]] · [[UI_UX_Graph]] · [[Epistemic_Ledger]] · [[Live-Inventory]] · [[Purchase-Orders]] · [[Cutting-Plans]]

## Schema (`prisma/schema.prisma` — `AGENTS.md` §1 & §2 Compliant)
- `RoleTemplate`: 6 industrial ERP roles (`PLANT_ADMIN`, `PROCUREMENT_OFFICER`, `STORE_KEEPER`, `PRODUCTION_ENGINEER`, `MAINTENANCE_TECH`, `AUDITOR_READONLY`).
- `EmployeeUser`: Provisioned login identity (`employeeCode`, `username`, `passwordHash`, `mustResetPassword`, `siteId`, `department`, `roleTemplateId`, `status`) with composite `@@index([siteId, isDeleted])` & `@@index([siteId, status])`.
- `UserPermissionGrant`: Per-employee × per-site × per-module standard (`canAccess`, `canRead`, `canWrite`, `canDelete`) and task-responsibility (`canApprovePO`, `canPostStockMovement`, `canExecuteCuttingPlan`, `canRunMaterialConversion`, `canProcessVendorReturn`, `canBulkCsvImportExport`) flags + `isCustomOverride`.
- `AccessAuditLog`: Immutable `PROVISIONED` / `PERMISSION_UPDATED` ledger with `beforeState`, `afterState`, `actor`, and `siteId`.

## Super Administrator & Access Control (`/masters/access`)
- `SUPER_ADMIN` may do everything and is the only role that can manage administrators. Appoint the first one with `npm run user:make-super-admin -- <username>`.
- `ERP_MODULES` now has 27 features. A feature without its own `UserPermissionGrant` row follows its `parent` module, or for `adminOnly` features the role, so existing accounts keep their access.
- `src/lib/access-policy.ts` maps every API action to a feature. `refuseManaging()` in `src/lib/access.ts` stops people giving out access they do not have.

## Core Services & APIs
- `src/lib/iam-constants.ts` (client/server-safe module & role definitions)
- `src/lib/employee-provisioning-service.ts` (`createAndProvisionEmployee`, `updateEmployeePermissions`, `assertPermission`)
- `src/lib/stock-service.ts` (`postMovement` optional `permissionContext` enforcing `canPostStockMovement`)
- `src/app/api/v1/iam/roles/route.ts` · `src/app/api/v1/iam/employees/route.ts` · `src/app/api/v1/iam/employees/[id]/permissions/route.ts`

## UI & Relational UX
- `src/app/masters/employees/page.tsx`: Zero-touch role template onboarding, real-time responsibility preview, copyable one-time credential card, and `src/components/EmployeeIamDrawer.tsx` permission matrix & audit drawer.
- `src/context/UserContext.tsx` (`hasPermission`) propagated into `cutting-plans/page.tsx`, `live/page.tsx`, `vendors/page.tsx`, `items/page.tsx`, and `purchase-orders/page.tsx`.

## Verification Receipts (`[DEFINITIVE_VERIFIED]` / `[EPISTEMIC_BOUNDARY]`)
- **`[DEFINITIVE_VERIFIED]` Chrysalis Gate-Runner:** `node -r ts-node/register/transpile-only scripts/chrysalis/gate-runner.ts` passed all 5 gates (`prisma_validate`, `typecheck`, `unit_tests`, `janitor` with `errors=0, warns=39`, `governance_verify`).
- **`[DEFINITIVE_VERIFIED]` Governance State:** `scripts/stitch/state-sync.ts` bumped `governance/PROJECT_STATE.yaml` to `revision: 3` (`subject_digest=4b2f7cfd99ec725b7613017233d7b3a2acf213cc83861325cead61fccea43835`) and registered `CAP-IAM-RBAC` + `tests/employee-provisioning-rbac.test.ts`.
- **`[DEFINITIVE_VERIFIED]` Live UI (`/masters/employees`):** Loaded HTTP `200` with zero console errors, all IAM/Master APIs (`GET /api/v1/iam/roles`, `GET /api/v1/iam/employees`, `GET /api/v1/employees`) returned `200`, `RBAC & Access` column rendered, and `+ NEW EMPLOYEE` modal updated module capability preview badges in real time when switching between `STORE_KEEPER` and `PROCUREMENT_OFFICER`.
- **`[EPISTEMIC_BOUNDARY]` Live `EmployeeIamDrawer` Row Trigger:** `EmployeeIamDrawer` compiles cleanly and `updateEmployeePermissions()` is verified in `tests/employee-provisioning-rbac.test.ts`, but clicking an existing employee row's IAM drawer button in the live UI was not exercised because the Employees Master table currently has `0` rows.

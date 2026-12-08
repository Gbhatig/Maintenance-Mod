# Discrete Manufacturing ERP — Master Intent

- **Repository:** `d:\MM` (`discrete-manufacturing-erp`)
- **Governance:** [[Epistemic_Ledger]] · `governance/GOVERNANCE.md` (`v4.0.6-r3`) · `governance/PROJECT_STATE.yaml`
- **Database Rules:** `AGENTS.md` §1 (Composite `[siteId, isDeleted]` / `[siteId, status]` indexes, FK B-tree indexes, explicit `map:` constraint alignment)

## Core Architectural Laws
1. **Atomic Stock Ledger:** All `live_inventory` mutations must execute inside a single `prisma.$transaction` via `postMovement()` in `src/lib/stock-service.ts`.
2. **Multi-Tenant Site Isolation:** Every site-scoped table and API query enforces `siteId` / `isGlobal` boundaries.
3. **Chrysalis Kernel:** `scripts/chrysalis/janitor.ts` and `scripts/chrysalis/gate-runner.ts` enforce Prisma schema, TypeScript, and unit-test invariants.
4. **Stitch Recursive Loop:** `scripts/stitch/patch-weaver.ts` and `scripts/stitch/state-sync.ts` weave scoped diffs, upgrade connected seams, and synchronize `governance/PROJECT_STATE.yaml`.

## Linked Modules
- [[Masters-Items]]
- [[Masters-Vendors]]
- [[Purchase-Orders]]
- [[Live-Inventory]]
- [[Cutting-Plans]]
- [[Maintenance-Vehicle-Life]]
- [[UI_UX_Graph]]

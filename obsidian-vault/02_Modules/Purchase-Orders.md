# Purchase-Orders

Related: [[ERP_Master_Intent]] · [[Masters-Vendors]] · [[Live-Inventory]] · [[UI_UX_Graph]]

- **Primary UI:** `src/app/purchase-orders/page.tsx` (`4,108` lines)
- **APIs:** `src/app/api/v1/purchase-orders/*`, `src/app/api/v1/purchase-indents/*`
- **Invariants:** PO receive updates `live_inventory` via `postMovement()`, and PO `RECEIVED` status requires all ordered quantities arrived (`tests/approve-route.test.ts`).

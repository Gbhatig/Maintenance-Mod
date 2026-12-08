# Live-Inventory

Related: [[ERP_Master_Intent]] · [[Cutting-Plans]] · [[Purchase-Orders]] · [[UI_UX_Graph]] · [[Epistemic_Ledger]]

- **Primary UIs:** `src/app/inventory/live/page.tsx`, `src/app/inventory/transactions/page.tsx`, `src/app/inventory/transfers/page.tsx`
- **Core Services:** `src/lib/stock-service.ts` (`postMovement()`), `src/lib/reservation-service.ts`, `src/lib/reorder-service.ts`
- **Phase 2 UI Stitched (`[DEFINITIVE_VERIFIED]`):**
  - Toolbar **Reorder Check** button (with `lowStockCount` badge) + **Low-Stock Reorder Preview** modal (`GET /api/v1/stock/reorder` → `200`, `POST /api/v1/stock/reorder` indent generator).
  - Quick navigation link to `/inventory/cutting-plans` (**Cutting & Returns**).

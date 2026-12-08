# Cutting-Plans

Related: [[ERP_Master_Intent]] · [[Live-Inventory]] · [[UI_UX_Graph]] · [[Epistemic_Ledger]]

- **Primary UI:** `src/app/inventory/cutting-plans/page.tsx`
- **APIs:** `src/app/api/v1/cutting-plans/route.ts`, `src/app/api/v1/cutting-plans/[id]/consume/route.ts`, `src/app/api/v1/material-conversions/[id]/post/route.ts`, `src/app/api/v1/vendor-returns/[id]/{approve,reject,returned}/route.ts`
- **Phase 2 UI Stitched (`[DEFINITIVE_VERIFIED]`):**
  - **Cutting Plans:** `Actions` column + **Consume Plan** modal (warehouse, consumed, waste, reusable offcut).
  - **Material Conversion:** `Actions` column + **Post to Stock** modal (`from_stage`, `to_stage`, warehouse, output item/qty).
  - **Vendor Returns:** `Actions` column + **Approve & Deduct** modal (warehouse, stage), **Reject**, and **Mark Returned** workflow.
- **Observed Boundary (`[EPISTEMIC_BOUNDARY]`):** `GET /api/v1/machines` returns HTTP `405` on `/inventory/cutting-plans` load (pre-existing route `machines/route.ts` lacks `GET`; `/api/v1/machines/tree` serves `GET`).

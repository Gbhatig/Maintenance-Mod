# UI / UX Relational Graph

Related: [[ERP_Master_Intent]] · [[Live-Inventory]] · [[Cutting-Plans]] · [[Masters-Items]] · [[Masters-Vendors]] · [[Purchase-Orders]] · [[Maintenance-Vehicle-Life]]

## Shared Contexts & Components
- `src/context/SiteContext.tsx` (`activeSiteId`, `sites`, `activeWarehouses`)
- `src/context/UserContext.tsx` (signed `mm_session` user claims)
- `src/components/DataGrid.tsx`, `src/components/AddItemModal.tsx`, `src/components/SelectItemsModal.tsx`, `src/components/WorkOrderDetailDrawer.tsx`

## UI-to-UX Expansion Standard
1. Elevate triggers into complete operator flows (loading, disabled guards, validation, inline feedback, confirmation, and reload persistence).
2. Upgrade adjacent tables, filters, and KPI cards on the same or sibling routes.
3. Bind every UI action to its `/api/v1/*` route, `stock-service.ts` transaction, and `tests/` regression coverage.

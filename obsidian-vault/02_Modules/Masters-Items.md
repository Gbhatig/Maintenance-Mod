# Masters-Items

Related: [[ERP_Master_Intent]] · [[UI_UX_Graph]] · [[Live-Inventory]]

- **Primary UI:** `src/app/masters/items/page.tsx` (`4,094` lines — monolithic candidate for Chrysalis AST extraction)
- **APIs:** `src/app/api/v1/items/route.ts`, `src/app/api/v1/items/bulk-import/route.ts`, `src/app/api/v1/item-groups/bulk-import/route.ts`
- **Known Debt:** Inline `parseLine()` CSV parser at lines 774–794 duplicates `src/lib/` parsing.

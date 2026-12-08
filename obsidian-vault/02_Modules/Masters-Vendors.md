# Masters-Vendors

Related: [[ERP_Master_Intent]] · [[UI_UX_Graph]] · [[Purchase-Orders]]

- **Primary UI:** `src/app/masters/vendors/page.tsx` (`1,611` lines; includes Upload CSV/Excel & Format Adjustment modal)
- **Shared Logic:** `src/lib/vendor-csv.ts`, `src/lib/vendor-excel.ts`
- **APIs:** `src/app/api/v1/vendors/route.ts`, `src/app/api/v1/vendors/[id]/route.ts`, `src/app/api/v1/vendors/bulk-import/route.ts`
- **Tests:** `tests/vendor-csv.test.ts` (7 passing tests)

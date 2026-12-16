/**
 * Optional paging for list endpoints. Returns null when the caller did not ask
 * for a page, so existing callers keep getting the full list.
 *   ?page=2&page_size=50  -> { skip: 50, take: 50, page: 2, pageSize: 50 }
 */
export function optionalPaging(searchParams: URLSearchParams, maxPageSize = 500) {
  const rawPage = searchParams.get('page');
  const rawSize = searchParams.get('page_size');
  if (rawPage === null && rawSize === null) return null;
  const page = Math.max(1, Math.floor(Number(rawPage) || 1));
  const pageSize = Math.min(maxPageSize, Math.max(1, Math.floor(Number(rawSize) || 50)));
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function pagingMeta(paging: { page: number; pageSize: number }, total: number) {
  return { page: paging.page, page_size: paging.pageSize, total, total_pages: Math.ceil(total / paging.pageSize) || 1 };
}

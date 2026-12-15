export interface TransactionGroupItem {
  id: string;
  direction: 'INWARD' | 'OUTWARD';
  grn_no: string;
  mrn_type: string;
  partner_name?: string | null;
  po_id?: string | null;
  po_number?: string | null;
  sales_order?: string | null;
  dest_warehouse_id?: string | null;
  dest_warehouse_name?: string | null;
  dest_warehouse_site_name?: string | null;
  dest_warehouse_org_role?: string | null;
  src_warehouse_id?: string | null;
  src_warehouse_name?: string | null;
  src_warehouse_site_name?: string | null;
  src_warehouse_org_role?: string | null;
  request_group_no?: string | null;
  item_id?: string | null;
  item_code?: string | null;
  item_name?: string | null;
  qty: number;
  delivered_qty?: number | null;
  approved_qty?: number | null;
  rejected_qty?: number | null;
  unit: string;
  inspected_by?: string | null;
  truck_number?: string | null;
  invoice_number?: string | null;
  status: string;
  site_id?: string | null;
  txn_date: string;
  created_at: string;
}

export interface TransactionFolderGroup<T extends TransactionGroupItem = TransactionGroupItem> {
  key: string;
  baseRef: string;
  isFolder: boolean;
  direction: 'INWARD' | 'OUTWARD';
  partner_name: string;
  mrn_type: string;
  po_number?: string | null;
  sales_order?: string | null;
  src_warehouse_id?: string | null;
  src_warehouse_name?: string | null;
  src_warehouse_site_name?: string | null;
  dest_warehouse_id?: string | null;
  dest_warehouse_name?: string | null;
  dest_warehouse_site_name?: string | null;
  truck_number?: string | null;
  invoice_number?: string | null;
  inspected_by?: string | null;
  txn_date: string;
  items: T[];
}

/**
 * Extracts the base request reference number from line-suffixed GRN/MRN numbers
 * (e.g. "MRN-482910-1" -> "MRN-482910", "GRN-482910-2" -> "GRN-482910").
 */
export function extractRequestGroupNo(grnNo: string | null | undefined): string | null {
  if (!grnNo) return null;
  const match = grnNo.match(/^((?:GRN|MRN)-[A-Za-z0-9]+)-\d+$/);
  return match ? match[1] : grnNo;
}

/**
 * Formats a date/timestamp with both date and time for display in forms and ledgers.
 */
export function formatTransactionDateTime(val: Date | string | null | undefined): string {
  if (!val) return '-';
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

function lineSuffixNumber(grnNo?: string | null): number {
  if (!grnNo) return 0;
  const match = grnNo.match(/-(\d+)$/);
  return match ? parseInt(match[1], 10) : 0;
}

/**
 * Groups multi-item requests and central-to-site warehouse dispatches into single request folders.
 */
export function groupTransactionsIntoFolders<T extends TransactionGroupItem>(
  txns: T[]
): TransactionFolderGroup<T>[] {
  const groupMap = new Map<string, TransactionFolderGroup<T>>();
  const orderedKeys: string[] = [];

  for (const t of txns) {
    const baseRef = t.request_group_no || extractRequestGroupNo(t.grn_no) || t.grn_no || t.id;
    const parsedDate = new Date(t.txn_date);
    const secondBucket = Number.isNaN(parsedDate.getTime())
      ? String(t.txn_date || '')
      : parsedDate.toISOString().slice(0, 19);

    const key = [
      t.direction,
      baseRef,
      t.src_warehouse_id || '',
      t.dest_warehouse_id || '',
      t.partner_name || '',
      secondBucket,
    ].join('::');

    const existing = groupMap.get(key);
    if (existing) {
      existing.items.push(t);
    } else {
      orderedKeys.push(key);
      groupMap.set(key, {
        key,
        baseRef,
        isFolder: false,
        direction: t.direction,
        partner_name: t.partner_name || '-',
        mrn_type: t.mrn_type,
        po_number: t.po_number || null,
        sales_order: extractRequestGroupNo(t.sales_order) || t.sales_order || null,
        src_warehouse_id: t.src_warehouse_id || null,
        src_warehouse_name: t.src_warehouse_name || null,
        src_warehouse_site_name: t.src_warehouse_site_name || null,
        dest_warehouse_id: t.dest_warehouse_id || null,
        dest_warehouse_name: t.dest_warehouse_name || null,
        dest_warehouse_site_name: t.dest_warehouse_site_name || null,
        truck_number: t.truck_number || null,
        invoice_number: t.invoice_number || null,
        inspected_by: t.inspected_by || null,
        txn_date: t.txn_date,
        items: [t],
      });
    }
  }

  return orderedKeys.map((key) => {
    const group = groupMap.get(key)!;
    group.items.sort((a, b) => lineSuffixNumber(a.grn_no) - lineSuffixNumber(b.grn_no));
    const first = group.items[0];
    const isWarehouseTransfer =
      (first.direction === 'OUTWARD' && Boolean(first.dest_warehouse_id)) ||
      first.mrn_type === 'CENTRAL_TRANSFER';
    group.isFolder = group.items.length > 1 || isWarehouseTransfer;
    return group;
  });
}

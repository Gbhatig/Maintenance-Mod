export interface OutwardTxnLike {
  id: string;
  direction?: string;
  grn_no?: string | null;
  mrn_type?: string | null;
  partner_name?: string | null;
  truck_number?: string | null;
  item_id?: string | null;
  item_code?: string | null;
  item_name?: string | null;
  qty: number;
  unit?: string | null;
  status?: string | null;
  txn_date: string;
}

export interface VehicleIssuedItemOption {
  id: string;
  item_code: string;
  name: string;
  unit: string;
  available_stock: number;
  issueId: string;
  warehouse_name: string;
}

/**
 * Converts a Date or ISO timestamp into a local YYYY-MM-DD calendar date key.
 */
export function toLocalDateKey(val: Date | string | null | undefined): string {
  if (!val) return '';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())) {
    return val.trim();
  }
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Filters outward GRN/MRN transactions to items issued for the target vehicle on the same calendar day.
 */
export function getVehicleSameDayIssuedItems(params: {
  outwardTxns: OutwardTxnLike[];
  vehicleNumber?: string | null;
  targetDate: Date | string;
}): VehicleIssuedItemOption[] {
  const { outwardTxns, vehicleNumber, targetDate } = params;
  const targetVehNo = (vehicleNumber || '').trim().toUpperCase();
  const targetDay = toLocalDateKey(targetDate);
  if (!targetVehNo || !targetDay) return [];

  const byItem = new Map<string, VehicleIssuedItemOption>();

  for (const t of outwardTxns) {
    if (t.direction && t.direction !== 'OUTWARD') continue;
    if (t.status === 'WITHDRAWN') continue;
    if (!t.item_id) continue;
    if (toLocalDateKey(t.txn_date) !== targetDay) continue;

    const txnTruck = (t.truck_number || '').trim().toUpperCase();
    const txnPartner = (t.partner_name || '').trim().toUpperCase();
    const matchesVehicle =
      txnTruck === targetVehNo ||
      txnPartner === targetVehNo ||
      txnPartner.startsWith(`${targetVehNo} (`);

    if (!matchesVehicle) continue;

    const qty = Number(t.qty || 0);
    const existing = byItem.get(t.item_id);
    if (!existing) {
      byItem.set(t.item_id, {
        id: t.item_id,
        item_code: t.item_code || '',
        name: t.item_name || 'Item',
        unit: t.unit || 'Pcs',
        available_stock: qty,
        issueId: t.id,
        warehouse_name: t.grn_no || '',
      });
    } else {
      existing.available_stock = Number((existing.available_stock + qty).toFixed(4));
      if (t.grn_no && !existing.warehouse_name.includes(t.grn_no)) {
        existing.warehouse_name = existing.warehouse_name
          ? `${existing.warehouse_name}, ${t.grn_no}`
          : t.grn_no;
      }
    }
  }

  return Array.from(byItem.values()).sort((a, b) =>
    (a.item_code || '').localeCompare(b.item_code || '')
  );
}

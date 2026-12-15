/**
 * Reorder suggestions: which purchasable items are at or below their reorder
 * level, and how much to order.
 *
 * Rules
 *  - Only raw-material stage stock of RAW_MATERIAL and TRADING items is considered.
 *  - A stock row triggers when its available stock (current - booked) is at or below its
 *    reorder level, and the reorder level is above 0.
 *  - The quantity needed brings it up to the max level (or twice the reorder level when no max is set).
 *  - Quantity already on open purchase indents for the same site and item is subtracted.
 *    (An indent that is partly received still counts in full; that can under-order slightly.)
 *
 * Takes a Prisma client or transaction client so it can be tested without a database.
 */
import type { Tx } from './stock-service';
import { documentNumber, honorReservations, round4 } from './stock-service';

export const PURCHASABLE_ITEM_TYPES = ['RAW_MATERIAL', 'TRADING'];
export const OPEN_INDENT_STATUSES = ['FOR_APPROVAL', 'APPROVED', 'ISSUED', 'PARTIALLY_RECEIVED'];

export interface ReorderSuggestion {
  siteId: string;
  siteName: string | null;
  itemId: string;
  itemCode: string;
  itemName: string;
  unit: string;
  availableStock: number;
  reorderLevel: number;
  maxLevel: number;
  shortage: number;
  openIndentQty: number;
  suggestedQty: number;
  warehouses: string[];
}

export async function computeReorderSuggestions(
  db: Tx,
  opts: { siteId?: string | null; leadTimeSafetyFactor?: number } = {}
) {
  const rows = await db.liveInventory.findMany({
    where: {
      stage: 'RM',
      reorderLevel: { gt: 0 },
      item: { isDeleted: false, itemType: { in: PURCHASABLE_ITEM_TYPES } },
      ...(opts.siteId ? { warehouse: { siteId: opts.siteId } } : {}),
    },
    include: { item: true, warehouse: { include: { site: true } } },
  });

  // Co-Scientist H2/H3: deduct active StockReservations when STOCK_HONOR_RESERVATIONS=true
  const reservedByWhItem = new Map<string, number>();
  if (honorReservations() && (db as any).stockReservation?.findMany) {
    const reservations = await (db as any).stockReservation.findMany({
      where: { stage: 'RM', status: 'ACTIVE' },
    });
    for (const res of reservations) {
      const remaining = Math.max(0, round4(Number(res.qty) - Number(res.qtyConsumed ?? 0)));
      if (remaining <= 0) continue;
      const rk = `${res.warehouseId}|${res.itemId}`;
      reservedByWhItem.set(rk, round4((reservedByWhItem.get(rk) ?? 0) + remaining));
    }
  }

  const grouped = new Map<string, ReorderSuggestion>();
  for (const r of rows) {
    if ((r.warehouse as any)?.isDeleted || (r.warehouse as any)?.site?.isDeleted) continue;
    const activeReserved = reservedByWhItem.get(`${r.warehouseId}|${r.itemId}`) ?? 0;
    const available = Math.max(0, round4(r.currentStock - r.booked - activeReserved));
    if (available > r.reorderLevel) continue;

    const baseTarget = r.maxLevel > r.reorderLevel ? r.maxLevel : r.reorderLevel * 2;
    const safetyBuffer =
      opts.leadTimeSafetyFactor && opts.leadTimeSafetyFactor > 0
        ? round4(r.reorderLevel * opts.leadTimeSafetyFactor)
        : 0;
    const target = round4(baseTarget + safetyBuffer);
    const shortage = round4(target - available);
    const key = `${r.warehouse.siteId}|${r.itemId}`;
    const existing = grouped.get(key);

    if (existing) {
      existing.availableStock = round4(existing.availableStock + available);
      existing.reorderLevel = round4(existing.reorderLevel + r.reorderLevel);
      existing.maxLevel = round4(existing.maxLevel + r.maxLevel);
      existing.shortage = round4(existing.shortage + shortage);
      existing.warehouses.push(r.warehouse.name);
    } else {
      grouped.set(key, {
        siteId: r.warehouse.siteId,
        siteName: r.warehouse.site?.name ?? null,
        itemId: r.itemId,
        itemCode: r.item.itemCode,
        itemName: r.item.name,
        unit: r.item.unit,
        availableStock: available,
        reorderLevel: r.reorderLevel,
        maxLevel: r.maxLevel,
        shortage,
        openIndentQty: 0,
        suggestedQty: 0,
        warehouses: [r.warehouse.name],
      });
    }
  }

  const suggestions = Array.from(grouped.values());
  if (suggestions.length === 0) return suggestions;

  const itemIds = Array.from(new Set(suggestions.map((s) => s.itemId)));
  const siteIds = Array.from(new Set(suggestions.map((s) => s.siteId)));

  const open = await db.purchaseIndentItem.findMany({
    where: {
      itemId: { in: itemIds },
      indent: {
        isDeleted: false,
        siteId: { in: siteIds },
        status: { in: OPEN_INDENT_STATUSES },
      },
    },
    include: { indent: { select: { siteId: true } } },
  });

  // Co-Scientist H1/H3: deduct already-received PO quantities linked to open indents
  const receivedBySiteItem = new Map<string, number>();
  const openIndentIds = Array.from(new Set(open.map((l: any) => l.indentId).filter(Boolean)));
  if (openIndentIds.length > 0 && (db as any).purchaseOrderItem?.findMany) {
    const linkedPoItems = await (db as any).purchaseOrderItem.findMany({
      where: {
        itemId: { in: itemIds },
        purchaseOrder: {
          isDeleted: false,
          siteId: { in: siteIds },
          linkedIndentId: { in: openIndentIds },
        },
      },
      include: { purchaseOrder: { select: { siteId: true } } },
    });
    for (const poi of linkedPoItems) {
      const sId = poi.purchaseOrder?.siteId;
      if (!sId || !poi.itemId) continue;
      const pk = `${sId}|${poi.itemId}`;
      receivedBySiteItem.set(pk, round4((receivedBySiteItem.get(pk) ?? 0) + Number(poi.receivedQuantity ?? 0)));
    }
  }

  const openByKey = new Map<string, number>();
  for (const line of open) {
    const key = `${line.indent.siteId}|${line.itemId}`;
    openByKey.set(key, round4((openByKey.get(key) ?? 0) + (line.qtyPrimary || 0)));
  }

  for (const s of suggestions) {
    const key = `${s.siteId}|${s.itemId}`;
    const grossOpen = openByKey.get(key) ?? 0;
    const received = receivedBySiteItem.get(key) ?? 0;
    s.openIndentQty = Math.max(0, round4(grossOpen - received));
    s.suggestedQty = Math.max(0, round4(s.shortage - s.openIndentQty));
  }

  return suggestions
    .filter((s) => s.suggestedQty > 0)
    .sort((a, b) => (a.siteName ?? '').localeCompare(b.siteName ?? '') || a.itemCode.localeCompare(b.itemCode));
}

/** Create one draft purchase indent (FOR_APPROVAL) per site from the suggestions. */
export async function createReorderIndents(
  db: Tx,
  suggestions: ReorderSuggestion[],
  opts: { leadDays?: number; now?: Date } = {}
) {
  const now = opts.now ?? new Date();
  const lead = opts.leadDays ?? 7;
  const due = new Date(now.getTime() + lead * 24 * 60 * 60 * 1000);

  const bySite = new Map<string, ReorderSuggestion[]>();
  for (const s of suggestions) {
    bySite.set(s.siteId, [...(bySite.get(s.siteId) ?? []), s]);
  }

  const created = [];
  for (const [siteId, lines] of Array.from(bySite.entries())) {
    const indent = await db.purchaseIndent.create({
      data: {
        indentNumber: documentNumber('IND', now),
        siteId,
        indentType: 'Make to Stock',
        startDate: now,
        endDate: due,
        requiredDate: due,
        requiredBy: due,
        department: 'Purchase',
        requestedBy: 'Auto Reorder',
        priority: 'MEDIUM',
        status: 'FOR_APPROVAL',
        remarks: 'Created automatically because stock is at or below its reorder level',
        items: {
          create: lines.map((l) => ({
            itemId: l.itemId,
            itemCode: l.itemCode,
            itemName: l.itemName,
            qtyAlt: 0,
            qtyPrimary: l.suggestedQty,
            remarks: `Available ${l.availableStock}, reorder level ${l.reorderLevel}`,
          })),
        },
      },
      include: { items: true },
    });
    created.push(indent);
  }
  return created;
}

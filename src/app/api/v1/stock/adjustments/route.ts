import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import {
  documentNumber,
  lockInventoryRow,
  postMovement,
  retryOnUnique,
  round4,
  stageForItemType,
  StockError,
} from '@/lib/stock-service';
import { actorName, resolvePermissionContext } from '@/lib/request-user';
import { PermissionError } from '@/lib/employee-provisioning-service';

export const dynamic = 'force-dynamic';

const VALID_STAGES = ['RM', 'WIP', 'FG', 'REJECTED'];

/** GET /api/v1/stock/adjustments — recent adjustments (filters: item_id, warehouse_id, page, page_size) */
export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const itemId = searchParams.get('item_id');
    const warehouseId = searchParams.get('warehouse_id');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(200, Math.max(1, parseInt(searchParams.get('page_size') || '50', 10) || 50));

    const where: any = {};
    if (itemId && itemId !== 'ALL') where.itemId = itemId;
    if (warehouseId && warehouseId !== 'ALL') where.warehouseId = warehouseId;

    const [total, rows] = await Promise.all([
      prisma.stockAdjustment.count({ where }),
      prisma.stockAdjustment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const items = await prisma.item.findMany({
      where: { id: { in: Array.from(new Set(rows.map((r) => r.itemId))) } },
      select: { id: true, itemCode: true, name: true, unit: true },
    });
    const warehouses = await prisma.warehouse.findMany({
      where: { id: { in: Array.from(new Set(rows.map((r) => r.warehouseId))) } },
      select: { id: true, name: true },
    });
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const whMap = new Map(warehouses.map((w) => [w.id, w]));

    const data = rows.map((r) => ({
      id: r.id,
      adjustment_no: r.adjustmentNo,
      item_id: r.itemId,
      item_code: itemMap.get(r.itemId)?.itemCode ?? null,
      item_name: itemMap.get(r.itemId)?.name ?? null,
      unit: itemMap.get(r.itemId)?.unit ?? null,
      warehouse_id: r.warehouseId,
      warehouse_name: whMap.get(r.warehouseId)?.name ?? null,
      stage: r.stage,
      mode: r.mode,
      qty_before: Number(r.qtyBefore),
      qty_after: Number(r.qtyAfter),
      qty_change: Number(r.qtyChange),
      reason: r.reason,
      notes: r.notes,
      actor: r.actor,
      created_at: r.createdAt,
    }));

    return NextResponse.json({
      data,
      meta: { page, page_size: pageSize, total, total_pages: Math.ceil(total / pageSize) || 1 },
    });
  } catch (error: any) {
    console.error('Error in GET /api/v1/stock/adjustments:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

/**
 * POST /api/v1/stock/adjustments
 * Body: { item_id, warehouse_id, stage?, mode?: 'SET' | 'DELTA', quantity, reason, notes? }
 *   SET   — quantity is the new stock level (counted quantity)
 *   DELTA — quantity is added (positive) or removed (negative)
 * A reason is mandatory. The change is written to the stock ledger.
 */
export async function POST(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const { item_id, warehouse_id, mode = 'SET', reason, notes } = body;
    const quantity = Number(body.quantity);

    const fields: Record<string, string> = {};
    if (!item_id) fields.item_id = 'item_id is required';
    if (!warehouse_id) fields.warehouse_id = 'warehouse_id is required';
    if (mode !== 'SET' && mode !== 'DELTA') fields.mode = "mode must be 'SET' or 'DELTA'";
    if (body.quantity === undefined || body.quantity === null || body.quantity === '' || !Number.isFinite(quantity)) {
      fields.quantity = 'quantity must be a number';
    } else if (mode === 'SET' && quantity < 0) {
      fields.quantity = 'Stock level cannot be negative';
    }
    if (!reason || String(reason).trim().length < 3) fields.reason = 'A reason is required';
    if (body.stage !== undefined && !VALID_STAGES.includes(body.stage)) {
      fields.stage = `stage must be one of ${VALID_STAGES.join(', ')}`;
    }
    if (Object.keys(fields).length > 0) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Invalid adjustment request', fields } },
        { status: 400 }
      );
    }

    const [item, warehouse] = await Promise.all([
      prisma.item.findFirst({ where: { id: item_id, isDeleted: false } }),
      prisma.warehouse.findFirst({ where: { id: warehouse_id, isDeleted: false } }),
    ]);
    if (!item) {
      return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Item not found' } }, { status: 404 });
    }
    if (!warehouse) {
      return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Warehouse not found' } }, { status: 404 });
    }

    const stage = body.stage || stageForItemType(item.itemType);
    const actor = actorName(request);
    const key = { itemId: item.id, warehouseId: warehouse.id, stage };
    const permissionContext = resolvePermissionContext(request, {
      siteId: warehouse.siteId,
      moduleKey: 'INVENTORY_LIVE',
      capability: 'canPostStockMovement',
    });

    const adjustment = await retryOnUnique(() =>
      prisma.$transaction(async (tx) => {
        // Lock so the "before" figure cannot change underneath us.
        await lockInventoryRow(tx, key);
        const current = await tx.liveInventory.findUnique({
          where: { itemId_warehouseId_stage: key },
        });
        const before = current?.currentStock ?? 0;
        const delta = round4(mode === 'SET' ? quantity - before : quantity);

        if (delta === 0) {
          throw new StockError('NO_CHANGE', 'Stock already equals the requested quantity — nothing to adjust');
        }

        const adjustmentNo = documentNumber('ADJ');
        const record = await tx.stockAdjustment.create({
          data: {
            adjustmentNo,
            ...key,
            mode,
            qtyBefore: before,
            qtyAfter: round4(before + delta),
            qtyChange: delta,
            reason: String(reason).trim(),
            notes: notes ? String(notes).trim() : null,
            actor,
          },
        });

        await postMovement(tx, {
          ...key,
          qtyChange: delta,
          movementType: 'ADJUSTMENT',
          refType: 'STOCK_ADJUSTMENT',
          refId: record.id,
          refNo: adjustmentNo,
          reason: String(reason).trim(),
          actor,
          permissionContext,
        });

        return record;
      }, { timeout: 15000, maxWait: 10000 })
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          id: adjustment.id,
          adjustment_no: adjustment.adjustmentNo,
          item_id: adjustment.itemId,
          warehouse_id: adjustment.warehouseId,
          stage: adjustment.stage,
          mode: adjustment.mode,
          qty_before: Number(adjustment.qtyBefore),
          qty_after: Number(adjustment.qtyAfter),
          qty_change: Number(adjustment.qtyChange),
          reason: adjustment.reason,
          actor: adjustment.actor,
          created_at: adjustment.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    if (error instanceof PermissionError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }
    if (error instanceof StockError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }
    console.error('Error in POST /api/v1/stock/adjustments:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

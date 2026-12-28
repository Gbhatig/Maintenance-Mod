import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { documentNumber, retryOnUnique, stageForItemType } from '@/lib/stock-service';
import { reserveStock } from '@/lib/reservation-service';
import { actorName } from '@/lib/request-user';
import { errorResponse, HttpError } from '@/lib/route-helpers';

export const dynamic = 'force-dynamic';

const VALID_STAGES = ['RM', 'WIP', 'FG', 'REJECTED'];

function toApi(r: any, names?: { item?: any; warehouse?: any }) {
  const qty = Number(r.qty);
  const consumed = Number(r.qtyConsumed);
  return {
    id: r.id,
    reservation_no: r.reservationNo,
    item_id: r.itemId,
    item_code: names?.item?.itemCode ?? null,
    item_name: names?.item?.name ?? null,
    unit: names?.item?.unit ?? null,
    warehouse_id: r.warehouseId,
    warehouse_name: names?.warehouse?.name ?? null,
    stage: r.stage,
    qty,
    qty_consumed: consumed,
    qty_outstanding: Math.max(0, Math.round((qty - consumed) * 10000) / 10000),
    reference: r.reference,
    reason: r.reason,
    status: r.status,
    actor: r.actor,
    created_at: r.createdAt,
  };
}

/** GET /api/v1/stock/reservations — filters: item_id, warehouse_id, status, reference, page, page_size */
export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const where: any = {};
    for (const [param, field] of [
      ['item_id', 'itemId'],
      ['warehouse_id', 'warehouseId'],
      ['status', 'status'],
      ['reference', 'reference'],
    ] as const) {
      const v = searchParams.get(param);
      if (v && v !== 'ALL') where[field] = v;
    }
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(200, Math.max(1, parseInt(searchParams.get('page_size') || '50', 10) || 50));

    const [total, rows] = await Promise.all([
      prisma.stockReservation.count({ where }),
      prisma.stockReservation.findMany({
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

    return NextResponse.json({
      data: rows.map((r) => toApi(r, { item: itemMap.get(r.itemId), warehouse: whMap.get(r.warehouseId) })),
      meta: { page, page_size: pageSize, total, total_pages: Math.ceil(total / pageSize) || 1 },
    });
  } catch (error: any) {
    return errorResponse(error, 'GET /api/v1/stock/reservations');
  }
}

/**
 * POST /api/v1/stock/reservations
 * Body: { item_id, warehouse_id, qty, stage?, reference?, reason? }
 * Sets stock aside. Fails when the unreserved stock (current - booked) is smaller than qty.
 * Use the sales order number as `reference`: with STOCK_HONOR_RESERVATIONS=true an outward
 * dispatch carrying that sales order consumes the reservation.
 */
export async function POST(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const { item_id, warehouse_id, reference, reason } = body;
    const qty = Number(body.qty);

    const fields: Record<string, string> = {};
    if (!item_id) fields.item_id = 'item_id is required';
    if (!warehouse_id) fields.warehouse_id = 'warehouse_id is required';
    if (!Number.isFinite(qty) || qty <= 0) fields.qty = 'qty must be greater than 0';
    if (body.stage !== undefined && !VALID_STAGES.includes(body.stage)) {
      fields.stage = `stage must be one of ${VALID_STAGES.join(', ')}`;
    }
    if (Object.keys(fields).length > 0) {
      throw Object.assign(new HttpError(400, 'VALIDATION_ERROR', 'Invalid reservation request'), { fields });
    }

    const [item, warehouse] = await Promise.all([
      prisma.item.findFirst({ where: { id: item_id, isDeleted: false } }),
      prisma.warehouse.findFirst({ where: { id: warehouse_id, isDeleted: false } }),
    ]);
    if (!item) throw new HttpError(404, 'NOT_FOUND', 'Item not found');
    if (!warehouse) throw new HttpError(404, 'NOT_FOUND', 'Warehouse not found');

    const stage = body.stage || stageForItemType(item.itemType);
    const actor = actorName(request);

    const reservation = await retryOnUnique(() =>
      prisma.$transaction(
        (tx) =>
          reserveStock(tx, {
            itemId: item.id,
            warehouseId: warehouse.id,
            stage,
            qty,
            reservationNo: documentNumber('RSV'),
            reference: reference ? String(reference).trim() : null,
            reason: reason ? String(reason).trim() : null,
            actor,
          }),
        { timeout: 15000, maxWait: 10000 }
      )
    );

    return NextResponse.json(
      { success: true, data: toApi(reservation, { item, warehouse }) },
      { status: 201 }
    );
  } catch (error: any) {
    return errorResponse(error, 'POST /api/v1/stock/reservations');
  }
}

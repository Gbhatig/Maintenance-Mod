import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  documentNumber,
  postMovement,
  retryOnUnique,
  round4,
  stageForItemType,
  StockError,
} from '@/lib/stock-service';
import { actorName, requireRole, resolvePermissionContext } from '@/lib/request-user';
import { PermissionError } from '@/lib/employee-provisioning-service';

export const dynamic = 'force-dynamic';

const VALID_STAGES = ['RM', 'WIP', 'FG', 'REJECTED'];

/** GET /api/v1/stock/transfers — recent transfers (filters: warehouse_id, page, page_size) */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const warehouseId = searchParams.get('warehouse_id');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(200, Math.max(1, parseInt(searchParams.get('page_size') || '50', 10) || 50));

    const where: any = {};
    if (warehouseId && warehouseId !== 'ALL') {
      where.OR = [{ srcWarehouseId: warehouseId }, { destWarehouseId: warehouseId }];
    }

    const [total, rows] = await Promise.all([
      prisma.stockTransfer.count({ where }),
      prisma.stockTransfer.findMany({
        where,
        include: { lines: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const whIds = Array.from(new Set(rows.flatMap((r) => [r.srcWarehouseId, r.destWarehouseId])));
    const itemIds = Array.from(new Set(rows.flatMap((r) => r.lines.map((l) => l.itemId))));
    const [warehouses, items] = await Promise.all([
      prisma.warehouse.findMany({ where: { id: { in: whIds } }, select: { id: true, name: true } }),
      prisma.item.findMany({
        where: { id: { in: itemIds } },
        select: { id: true, itemCode: true, name: true, unit: true },
      }),
    ]);
    const whMap = new Map(warehouses.map((w) => [w.id, w.name]));
    const itemMap = new Map(items.map((i) => [i.id, i]));

    const data = rows.map((t) => ({
      id: t.id,
      transfer_no: t.transferNo,
      status: t.status,
      src_warehouse_id: t.srcWarehouseId,
      src_warehouse_name: whMap.get(t.srcWarehouseId) ?? null,
      dest_warehouse_id: t.destWarehouseId,
      dest_warehouse_name: whMap.get(t.destWarehouseId) ?? null,
      notes: t.notes,
      actor: t.actor,
      created_at: t.createdAt,
      lines: t.lines.map((l) => ({
        id: l.id,
        item_id: l.itemId,
        item_code: itemMap.get(l.itemId)?.itemCode ?? null,
        item_name: itemMap.get(l.itemId)?.name ?? null,
        unit: itemMap.get(l.itemId)?.unit ?? null,
        stage: l.stage,
        qty: Number(l.qty),
      })),
    }));

    return NextResponse.json({
      data,
      meta: { page, page_size: pageSize, total, total_pages: Math.ceil(total / pageSize) || 1 },
    });
  } catch (error: any) {
    console.error('Error in GET /api/v1/stock/transfers:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

/**
 * POST /api/v1/stock/transfers
 * Body: { src_warehouse_id, dest_warehouse_id, items: [{ item_id, qty, stage? }], notes? }
 * Moves stock between two warehouses in one transaction. If any line lacks stock
 * at the source, nothing is moved.
 */
export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper']);
    if (denied) return denied;

    const body = await request.json();
    const { src_warehouse_id, dest_warehouse_id, notes } = body;
    const rawItems: any[] = Array.isArray(body.items) ? body.items : [];

    const fields: Record<string, string> = {};
    if (!src_warehouse_id) fields.src_warehouse_id = 'src_warehouse_id is required';
    if (!dest_warehouse_id) fields.dest_warehouse_id = 'dest_warehouse_id is required';
    if (src_warehouse_id && src_warehouse_id === dest_warehouse_id) {
      fields.dest_warehouse_id = 'Source and destination warehouse must be different';
    }
    if (rawItems.length === 0) fields.items = 'At least one item line is required';
    for (let i = 0; i < rawItems.length; i++) {
      const it = rawItems[i];
      const qty = Number(it?.qty);
      if (!it?.item_id) fields[`items[${i}].item_id`] = 'item_id is required';
      if (!Number.isFinite(qty) || qty <= 0) fields[`items[${i}].qty`] = 'qty must be greater than 0';
      if (it?.stage !== undefined && !VALID_STAGES.includes(it.stage)) {
        fields[`items[${i}].stage`] = `stage must be one of ${VALID_STAGES.join(', ')}`;
      }
    }
    if (Object.keys(fields).length > 0) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Invalid transfer request', fields } },
        { status: 400 }
      );
    }

    const warehouses = await prisma.warehouse.findMany({
      where: { id: { in: [src_warehouse_id, dest_warehouse_id] }, isDeleted: false },
      select: { id: true, siteId: true },
    });
    if (warehouses.length !== 2) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Source or destination warehouse not found' } },
        { status: 404 }
      );
    }
    const srcSiteId = warehouses.find((w) => w.id === src_warehouse_id)?.siteId || '';
    const destSiteId = warehouses.find((w) => w.id === dest_warehouse_id)?.siteId || srcSiteId;
    const srcPermissionContext = resolvePermissionContext(request, {
      siteId: srcSiteId,
      moduleKey: 'INVENTORY_LIVE',
      capability: 'canPostStockMovement',
    });
    const destPermissionContext = resolvePermissionContext(request, {
      siteId: destSiteId,
      moduleKey: 'INVENTORY_LIVE',
      capability: 'canPostStockMovement',
    });

    const itemRows = await prisma.item.findMany({
      where: { id: { in: Array.from(new Set(rawItems.map((i) => i.item_id as string))) }, isDeleted: false },
      select: { id: true, itemType: true, itemCode: true },
    });
    const itemMap = new Map(itemRows.map((i) => [i.id, i]));
    const missing = rawItems.filter((i) => !itemMap.has(i.item_id)).map((i) => i.item_id);
    if (missing.length > 0) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: `Item not found: ${Array.from(new Set(missing)).join(', ')}` } },
        { status: 404 }
      );
    }

    // Merge duplicate item+stage lines, then process in a fixed order so two
    // overlapping transfers cannot deadlock each other.
    const merged = new Map<string, { itemId: string; stage: string; qty: number }>();
    for (const it of rawItems) {
      const stage = it.stage || stageForItemType(itemMap.get(it.item_id)!.itemType);
      const k = `${it.item_id}|${stage}`;
      const existing = merged.get(k);
      if (existing) existing.qty = round4(existing.qty + Number(it.qty));
      else merged.set(k, { itemId: it.item_id, stage, qty: round4(Number(it.qty)) });
    }
    const lines = Array.from(merged.values()).sort((a, b) =>
      `${a.itemId}|${a.stage}`.localeCompare(`${b.itemId}|${b.stage}`)
    );

    const actor = actorName(request);

    const transfer = await retryOnUnique(() =>
      prisma.$transaction(async (tx) => {
        const transferNo = documentNumber('TRF');
        const created = await tx.stockTransfer.create({
          data: {
            transferNo,
            srcWarehouseId: src_warehouse_id,
            destWarehouseId: dest_warehouse_id,
            status: 'COMPLETED',
            notes: notes ? String(notes).trim() : null,
            actor,
            lines: {
              create: lines.map((l) => ({ itemId: l.itemId, stage: l.stage, qty: l.qty })),
            },
          },
          include: { lines: true },
        });

        for (const l of lines) {
          try {
            await postMovement(tx, {
              itemId: l.itemId,
              warehouseId: src_warehouse_id,
              stage: l.stage,
              qtyChange: -l.qty,
              movementType: 'TRANSFER_OUT',
              refType: 'STOCK_TRANSFER',
              refId: created.id,
              refNo: transferNo,
              actor,
              permissionContext: srcPermissionContext,
            });
          } catch (err) {
            if (err instanceof StockError && err.code === 'INSUFFICIENT_STOCK') {
              const code = itemMap.get(l.itemId)?.itemCode || l.itemId;
              throw new StockError(
                'INSUFFICIENT_STOCK',
                `Not enough stock of ${code} (${l.stage}) in the source warehouse. (Available: ${err.details?.available ?? 0}, Requested: ${l.qty})`,
                400,
                err.details
              );
            }
            throw err;
          }

          await postMovement(tx, {
            itemId: l.itemId,
            warehouseId: dest_warehouse_id,
            stage: l.stage,
            qtyChange: l.qty,
            movementType: 'TRANSFER_IN',
            refType: 'STOCK_TRANSFER',
            refId: created.id,
            refNo: transferNo,
            actor,
            permissionContext: destPermissionContext,
          });
        }

        return created;
      }, { timeout: 30000, maxWait: 10000 })
    );

    return NextResponse.json(
      {
        success: true,
        data: {
          id: transfer.id,
          transfer_no: transfer.transferNo,
          status: transfer.status,
          src_warehouse_id: transfer.srcWarehouseId,
          dest_warehouse_id: transfer.destWarehouseId,
          lines: transfer.lines.map((l) => ({
            item_id: l.itemId,
            stage: l.stage,
            qty: Number(l.qty),
          })),
          created_at: transfer.createdAt,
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
    console.error('Error in POST /api/v1/stock/transfers:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  documentNumber,
  retryOnUnique,
  round4,
  stageForItemType,
  StockError,
} from '@/lib/stock-service';
import { actorName, requireRole } from '@/lib/request-user';
import { emitNotification } from '@/lib/notification-service';

export const dynamic = 'force-dynamic';

const VALID_STAGES = ['RM', 'WIP', 'FG', 'REJECTED'];

/** GET /api/v1/stock/transfers — recent requisitions/transfers (filters: warehouse_id, site_id, status, page, page_size) */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const warehouseId = searchParams.get('warehouse_id');
    const siteId = searchParams.get('site_id');
    const status = searchParams.get('status');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(200, Math.max(1, parseInt(searchParams.get('page_size') || '50', 10) || 50));

    const where: any = {};
    if (status && status !== 'ALL') {
      const statuses = status.split(',').map((s) => s.trim()).filter(Boolean);
      where.status = statuses.length === 1 ? statuses[0] : { in: statuses };
    }
    if (warehouseId && warehouseId !== 'ALL') {
      where.OR = [{ srcWarehouseId: warehouseId }, { destWarehouseId: warehouseId }];
    } else if (siteId && siteId !== 'ALL') {
      const siteWhs = await prisma.warehouse.findMany({
        where: { siteId, isDeleted: false },
        select: { id: true },
      });
      const whIds = siteWhs.map((w) => w.id);
      if (whIds.length > 0) {
        where.OR = [{ srcWarehouseId: { in: whIds } }, { destWarehouseId: { in: whIds } }];
      } else {
        where.id = '__NONE__';
      }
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
      prisma.warehouse.findMany({
        where: { id: { in: whIds } },
        select: { id: true, name: true, code: true, siteId: true, site: { select: { id: true, name: true, code: true } } },
      }),
      prisma.item.findMany({
        where: { id: { in: itemIds } },
        select: { id: true, itemCode: true, name: true, unit: true },
      }),
    ]);
    const whMap = new Map(warehouses.map((w) => [w.id, w]));
    const itemMap = new Map(items.map((i) => [i.id, i]));

    // Read fulfilled_qty directly via raw SQL so it works even before `prisma generate`
    const fulfilledMap = new Map<string, number>();
    const lineIds = rows.flatMap((r) => r.lines.map((l) => l.id));
    if (lineIds.length > 0 && typeof (prisma as any).$queryRawUnsafe === 'function') {
      try {
        const placeholders = lineIds.map(() => '?').join(',');
        const rawRows: Array<{ id: string; fulfilled_qty: any }> = await (prisma as any).$queryRawUnsafe(
          `SELECT id, fulfilled_qty FROM stock_transfer_lines WHERE id IN (${placeholders})`,
          ...lineIds
        );
        for (const r of rawRows) {
          fulfilledMap.set(r.id, Number(r.fulfilled_qty ?? 0));
        }
      } catch {
        // Ignore if column doesn't exist yet or in mocked DB
      }
    }

    const data = rows.map((t) => {
      const srcWh = whMap.get(t.srcWarehouseId);
      const destWh = whMap.get(t.destWarehouseId);
      return {
        id: t.id,
        transfer_no: t.transferNo,
        status: t.status,
        src_warehouse_id: t.srcWarehouseId,
        src_warehouse_name: srcWh?.name ?? null,
        src_site_id: srcWh?.siteId ?? null,
        src_site_name: srcWh?.site?.name ?? null,
        dest_warehouse_id: t.destWarehouseId,
        dest_warehouse_name: destWh?.name ?? null,
        dest_site_id: destWh?.siteId ?? null,
        dest_site_name: destWh?.site?.name ?? null,
        notes: t.notes,
        actor: t.actor,
        created_at: t.createdAt,
        lines: t.lines.map((l) => {
          const qty = Number(l.qty);
          const fulfilledQty = fulfilledMap.has(l.id)
            ? fulfilledMap.get(l.id)!
            : Number((l as any).fulfilledQty ?? 0);
          return {
            id: l.id,
            item_id: l.itemId,
            item_code: itemMap.get(l.itemId)?.itemCode ?? null,
            item_name: itemMap.get(l.itemId)?.name ?? null,
            unit: itemMap.get(l.itemId)?.unit ?? null,
            stage: l.stage,
            qty,
            fulfilled_qty: fulfilledQty,
            remaining_qty: Math.max(0, round4(qty - fulfilledQty)),
          };
        }),
      };
    });

    return NextResponse.json({
      data,
      meta: { page, page_size: pageSize, total, total_pages: Math.ceil(total / pageSize) || 1 },
    });
  } catch (error: any) {
    console.error('Error in GET /api/v1/stock/transfers:', error);
    return apiErrorResponse(error);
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
    const { src_warehouse_id, dest_warehouse_id, notes, person_requested } = body;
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
      include: { site: true },
    });
    if (warehouses.length !== 2) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Source or destination warehouse not found' } },
        { status: 404 }
      );
    }

    const srcWh = warehouses.find((w) => w.id === src_warehouse_id)!;
    const destWh = warehouses.find((w) => w.id === dest_warehouse_id)!;
    const destSiteType = (destWh.site as any)?.siteType || (destWh.site?.isGlobal ? 'HQ' : 'SUB_SITE');
    if (
      destWh.orgRole === 'CENTRAL' ||
      destWh.orgRole === 'HQ' ||
      destSiteType === 'CENTRAL' ||
      destSiteType === 'HQ'
    ) {
      return NextResponse.json(
        {
          error: {
            code: 'SITE_REQUISITION_ONLY',
            message: 'Material requisition requests can only be created by site warehouses (excluding Central and HQ).',
          },
        },
        { status: 403 }
      );
    }

    // Per the flow, a site warehouse requests material from the Central Warehouse only
    // (not from another site warehouse). Central dispatches it via Outward Dispatch.
    const srcSiteType = (srcWh.site as any)?.siteType || 'SUB_SITE';
    if (srcWh.orgRole !== 'CENTRAL' && srcSiteType !== 'CENTRAL') {
      return NextResponse.json(
        {
          error: {
            code: 'CENTRAL_SOURCE_ONLY',
            message: 'Material requisitions must be raised on the Central Warehouse.',
          },
        },
        { status: 403 }
      );
    }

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

    // Merge duplicate item+stage lines cleanly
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

    const actor = (person_requested && String(person_requested).trim()) || actorName(request);

    // Create as PENDING requisition; Central Warehouse fulfills & approves via Outward Dispatch
    const transfer = await retryOnUnique(() =>
      prisma.stockTransfer.create({
        data: {
          transferNo: documentNumber('TRF'),
          srcWarehouseId: src_warehouse_id,
          destWarehouseId: dest_warehouse_id,
          status: 'PENDING',
          notes: notes ? String(notes).trim() : null,
          actor,
          lines: {
            create: lines.map((l) => ({ itemId: l.itemId, stage: l.stage, qty: l.qty })),
          },
        },
        include: { lines: true },
      })
    );

    // Notify Central site in Transactions / Outward Dispatches
    const destSiteLabel = destWh.site?.name ? `${destWh.name} (${destWh.site.name})` : destWh.name;
    await emitNotification(prisma, {
      siteId: srcWh.siteId,
      type: 'MATERIAL_REQUISITION_REQUEST',
      severity: 'INFO',
      title: `New Material Requisition (${transfer.transferNo})`,
      message: `${destSiteLabel} requested ${lines.length} item(s) via ${transfer.transferNo}${actor ? ` (Requested by ${actor})` : ''}. Open Outward Dispatches to review and initiate dispatch.`,
      docType: 'MATERIAL_REQUISITION',
      docId: transfer.id,
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          id: transfer.id,
          transfer_no: transfer.transferNo,
          status: transfer.status,
          src_warehouse_id: transfer.srcWarehouseId,
          dest_warehouse_id: transfer.destWarehouseId,
          actor: transfer.actor,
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
    if (error instanceof StockError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }
    console.error('Error in POST /api/v1/stock/transfers:', error);
    return apiErrorResponse(error);
  }
}

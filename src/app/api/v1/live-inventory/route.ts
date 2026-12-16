import { optionalPaging, pagingMeta } from '@/lib/paging';
import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { lockInventoryRow, recordLedger, round4, retryOnConflict } from '@/lib/stock-service';
import { actorName, requireRole } from '@/lib/request-user';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const warehouseId = searchParams.get('warehouse_id');
    const siteId = searchParams.get('site_id');
    const stage = searchParams.get('stage'); // RM | WIP | FG | REJECTED
    const q = searchParams.get('q');

    let effectiveSiteFilter: any = siteId && siteId !== 'ALL' ? { siteId } : {};
    let hqCentralWhIds: string[] | null = null;
    if (siteId && siteId !== 'ALL') {
      const siteRows: Array<{ site_type: string }> = await prisma.$queryRaw`
        SELECT site_type FROM sites WHERE id = ${siteId} LIMIT 1
      `;
      if (siteRows[0]?.site_type === 'HQ') {
        // HQ has no physical warehouse; link HQ to view Central Warehouse live inventory
        const centralWhRows: Array<{ id: string }> = await prisma.$queryRaw`
          SELECT w.id
          FROM warehouses w
          LEFT JOIN sites s ON s.id = w.site_id
          WHERE w.is_deleted = false AND (w.org_role = 'CENTRAL' OR s.site_type = 'CENTRAL')
        `;
        hqCentralWhIds = centralWhRows.map((r) => r.id);
        effectiveSiteFilter = {};
      }
    }

    const where: any = {
      warehouse: {
        isDeleted: false,
        site: { isDeleted: false },
        ...effectiveSiteFilter,
      },
      item: {
        isDeleted: false,
      },
    };

    if (hqCentralWhIds !== null) {
      where.warehouseId = { in: hqCentralWhIds.length > 0 ? hqCentralWhIds : ['__NONE__'] };
    }

    if (stage && stage !== 'ALL') {
      where.stage = stage;
    }

    if (warehouseId && warehouseId !== 'ALL') {
      const whIds = warehouseId.split(',').map((s) => s.trim()).filter(Boolean);
      if (whIds.length === 1) {
        where.warehouseId = whIds[0];
      } else if (whIds.length > 1) {
        where.warehouseId = { in: whIds };
      }
    }

    if (q && q.trim()) {
      where.item.OR = [
        { itemCode: { contains: q.trim() } },
        { name: { contains: q.trim() } },
        { itemGroup: { name: { contains: q.trim() } } },
      ];
    }

    const paging = optionalPaging(searchParams);
    const [records, total] = await Promise.all([
      prisma.liveInventory.findMany({
        where,
        // Only the columns the response needs (was: whole item, group, warehouse and site rows).
        select: {
          id: true,
          itemId: true,
          warehouseId: true,
          stage: true,
          currentStock: true,
          booked: true,
          onHand: true,
          subconQty: true,
          reorderLevel: true,
          maxLevel: true,
          updatedAt: true,
          item: { select: { itemCode: true, name: true, unit: true, itemGroup: { select: { name: true } } } },
          warehouse: { select: { name: true, siteId: true, site: { select: { name: true } } } },
        },
        orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
        ...(paging ? { skip: paging.skip, take: paging.take } : {}),
      }),
      paging ? prisma.liveInventory.count({ where }) : Promise.resolve(0),
    ]);

    const data = records.map((r) => ({
      id: r.id,
      item_id: r.itemId,
      item_code: r.item.itemCode,
      item_name: r.item.name,
      item_group: r.item.itemGroup.name,
      warehouse_id: r.warehouseId,
      warehouse_name: r.warehouse.name,
      site_id: r.warehouse.siteId,
      site_name: r.warehouse.site.name,
      stage: r.stage,
      current_stock: r.currentStock,
      booked: r.booked,
      on_hand: r.onHand,
      available: Math.max(0, round4(r.currentStock - r.booked)),
      subcon_qty: r.subconQty,
      reorder_level: r.reorderLevel,
      max_level: r.maxLevel,
      unit: r.item.unit,
      is_reorder: r.currentStock <= r.reorderLevel,
      updated_at: r.updatedAt,
    }));

    return NextResponse.json(
      paging ? { data, count: data.length, meta: pagingMeta(paging, total) } : { data, count: data.length }
    );
  } catch (error: any) {
    console.error('Error in GET /api/v1/live-inventory:', error);
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['admin', 'manager', 'storekeeper']);
    if (denied) return denied;

    const body = await request.json();
    const {
      item_id,
      warehouse_id,
      stage,
      current_stock,
      booked = 0,
      on_hand,
      subcon_qty = 0,
      reorder_level = 0,
      max_level = 0,
      reason,
    } = body;

    if (!item_id || !warehouse_id || !stage || current_stock === undefined || isNaN(Number(current_stock))) {
      return NextResponse.json(
        { error: { message: 'item_id, warehouse_id, stage, and valid current_stock are required' } },
        { status: 400 }
      );
    }

    const effectiveOnHand = on_hand !== undefined ? Number(on_hand) : Number(current_stock);
    const key = { itemId: item_id, warehouseId: warehouse_id, stage };

    // Same overwrite behaviour as before, but now the change is recorded in the
    // stock ledger (who, how much, why) inside the same transaction.
    const record = await retryOnConflict(() => prisma.$transaction(async (tx) => {
      await lockInventoryRow(tx, key);
      const before = await tx.liveInventory.findUnique({
        where: { itemId_warehouseId_stage: key },
      });

      const saved = await tx.liveInventory.upsert({
        where: { itemId_warehouseId_stage: key },
        update: {
          currentStock: Number(current_stock),
          booked: Number(booked),
          onHand: effectiveOnHand,
          subconQty: Number(subcon_qty),
          reorderLevel: Number(reorder_level),
          maxLevel: Number(max_level),
        },
        create: {
          itemId: item_id,
          warehouseId: warehouse_id,
          stage,
          currentStock: Number(current_stock),
          booked: Number(booked),
          onHand: effectiveOnHand,
          subconQty: Number(subcon_qty),
          reorderLevel: Number(reorder_level),
          maxLevel: Number(max_level),
        },
        include: {
          item: true,
          warehouse: true,
        },
      });

      const delta = round4(saved.currentStock - (before?.currentStock ?? 0));
      if (delta !== 0) {
        await recordLedger(tx, {
          ...key,
          movementType: 'MANUAL_EDIT',
          qtyChange: delta,
          balanceAfter: saved.currentStock,
          refType: 'LIVE_INVENTORY',
          refId: saved.id,
          reason: reason || 'Manual edit via Live Inventory',
          actor: actorName(request),
        });
      }
      return saved;
    }));

    return NextResponse.json({ data: record, success: true });
  } catch (error: any) {
    console.error('Error in POST /api/v1/live-inventory:', error);
    return apiErrorResponse(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const denied = requireRole(request, ['admin', 'manager']);
    if (denied) return denied;

    const { searchParams } = new URL(request.url);
    const stage = searchParams.get('stage');
    const warehouseId = searchParams.get('warehouse_id');

    const where: any = {};
    if (stage && stage !== 'ALL') where.stage = stage;
    if (warehouseId && warehouseId !== 'ALL') where.warehouseId = warehouseId;

    // Without any filter this would remove EVERY inventory record, so it has to be asked for explicitly.
    if (Object.keys(where).length === 0 && searchParams.get('confirm') !== 'DELETE_ALL') {
      return NextResponse.json(
        {
          error: {
            code: 'CONFIRMATION_REQUIRED',
            message:
              'This would remove all inventory records. Filter by stage or warehouse_id, or add confirm=DELETE_ALL to proceed.',
          },
        },
        { status: 400 }
      );
    }

    const actor = actorName(request);
    const count = await retryOnConflict(() => prisma.$transaction(async (tx) => {
      // Keep a trail: every row that still holds stock is written off in the ledger before it is removed.
      const rows = await tx.liveInventory.findMany({ where });
      const writeOffs = rows
        .filter((r) => r.currentStock !== 0)
        .map((r) => ({
          itemId: r.itemId,
          warehouseId: r.warehouseId,
          stage: r.stage,
          movementType: 'MANUAL_EDIT',
          qtyChange: round4(-r.currentStock),
          balanceAfter: 0,
          refType: 'LIVE_INVENTORY',
          refId: r.id,
          reason: 'Inventory record removed',
          actor,
        }));
      if (writeOffs.length > 0) {
        await tx.stockLedger.createMany({ data: writeOffs });
      }
      const result = await tx.liveInventory.deleteMany({ where });
      return result.count;
    }, { timeout: 60000, maxWait: 10000 }));

    return NextResponse.json({
      success: true,
      count,
      message: `Removed ${count} inventory records`,
    });
  } catch (error: any) {
    console.error('Error in DELETE /api/v1/live-inventory:', error);
    return apiErrorResponse(error);
  }
}


// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

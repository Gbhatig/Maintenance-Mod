import { optionalPaging, pagingMeta } from '@/lib/paging';
import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { lockInventoryRow, recordLedger, round4, retryOnConflict } from '@/lib/stock-service';
import { actorName, requireRole } from '@/lib/request-user';
import { findCallerSite, getCallerSites } from '@/lib/caller-sites';
import { resolveSiteType } from '@/lib/site-helpers';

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

function clearForbiddenResponse(message = 'Clearing live inventory is only allowed for Central Warehouse and HQ.') {
  return NextResponse.json(
    { error: { code: 'CLEAR_NOT_ALLOWED', message } },
    { status: 403 }
  );
}

export async function DELETE(request: NextRequest) {
  try {
    const denied = requireRole(request, ['admin', 'manager']);
    if (denied) return denied;

    const callerSites = await getCallerSites(request, prisma);
    if (callerSites.kind === 'user' && !findCallerSite(callerSites.sites, ['CENTRAL', 'HQ'])) {
      return clearForbiddenResponse();
    }

    const { searchParams } = new URL(request.url);
    const stage = searchParams.get('stage');
    const warehouseId = searchParams.get('warehouse_id');
    const siteId = searchParams.get('site_id');
    const confirmDeleteAll = searchParams.get('confirm') === 'DELETE_ALL';

    let requestedSiteType: 'HQ' | 'CENTRAL' | 'SUB_SITE' | null = null;
    if (siteId && siteId !== 'ALL') {
      const site = await prisma.site.findUnique({
        where: { id: siteId },
        select: { id: true, siteType: true, isGlobal: true, isDeleted: true },
      });
      if (!site || site.isDeleted) {
        return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Site not found' } }, { status: 404 });
      }
      requestedSiteType = resolveSiteType(site);
      if (requestedSiteType !== 'CENTRAL' && requestedSiteType !== 'HQ') {
        return clearForbiddenResponse('Clearing live inventory is only allowed for Central Warehouse and HQ sites.');
      }
    }

    const whIds =
      warehouseId && warehouseId !== 'ALL'
        ? warehouseId.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
    if (whIds.length > 0) {
      const targetWarehouses = await prisma.warehouse.findMany({
        where: { id: { in: whIds }, isDeleted: false },
        select: {
          id: true,
          siteId: true,
          orgRole: true,
          site: { select: { id: true, siteType: true, isGlobal: true } },
        },
      });
      if (targetWarehouses.length !== whIds.length) {
        return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Warehouse not found' } }, { status: 404 });
      }
      const hasSubSiteWh = targetWarehouses.some((w) => {
        const wSiteType = w.site ? resolveSiteType(w.site) : 'SUB_SITE';
        return w.orgRole !== 'CENTRAL' && wSiteType !== 'CENTRAL' && wSiteType !== 'HQ';
      });
      if (hasSubSiteWh) {
        return clearForbiddenResponse();
      }
      if (requestedSiteType === 'CENTRAL' && targetWarehouses.some((w) => w.siteId !== siteId)) {
        return clearForbiddenResponse('Selected warehouse does not belong to the Central site.');
      }
    }

    const hasStageFilter = Boolean(stage && stage !== 'ALL');
    const hasSiteFilter = Boolean(siteId && siteId !== 'ALL');
    const hasWarehouseFilter = whIds.length > 0;

    // Without any filter this would remove EVERY inventory record, so it has to be asked for explicitly.
    if (!hasStageFilter && !hasSiteFilter && !hasWarehouseFilter && !confirmDeleteAll) {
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

    const where: any = {};
    if (hasStageFilter) where.stage = stage;

    if (whIds.length === 1) {
      where.warehouseId = whIds[0];
    } else if (whIds.length > 1) {
      where.warehouseId = { in: whIds };
    } else if (requestedSiteType === 'CENTRAL' && siteId) {
      const centralSiteWhs = await prisma.warehouse.findMany({
        where: { isDeleted: false, siteId },
        select: { id: true },
      });
      where.warehouseId = { in: centralSiteWhs.length > 0 ? centralSiteWhs.map((w) => w.id) : ['__NONE__'] };
    } else if (requestedSiteType === 'HQ' || !confirmDeleteAll) {
      // HQ views Central Warehouses; default unfiltered stage clear also stays scoped to Central/HQ warehouses.
      const centralWhs = await prisma.warehouse.findMany({
        where: {
          isDeleted: false,
          OR: [
            { orgRole: 'CENTRAL' },
            { site: { siteType: { in: ['CENTRAL', 'HQ'] }, isDeleted: false } },
          ],
        },
        select: { id: true },
      });
      where.warehouseId = { in: centralWhs.length > 0 ? centralWhs.map((w) => w.id) : ['__NONE__'] };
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

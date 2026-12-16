import { Prisma } from '@prisma/client';
import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const daysThreshold = Math.max(1, parseInt(searchParams.get('days') || '90', 10));
    const warehouseId = searchParams.get('warehouse_id');
    const siteId = searchParams.get('site_id');

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysThreshold);

    // Build warehouse filter
    const whWhere: any = { isDeleted: false };
    if (warehouseId && warehouseId !== 'ALL') {
      whWhere.id = warehouseId;
    }
    if (siteId && siteId !== 'ALL') {
      whWhere.siteId = siteId;
    }

    const warehouses = await prisma.warehouse.findMany({
      where: whWhere,
      select: { id: true, name: true, code: true, site: { select: { id: true, name: true } } },
    });
    const validWhIds = warehouses.map((w) => w.id);

    if (validWhIds.length === 0) {
      return NextResponse.json({
        summary: { totalDormantSkus: 0, totalDormantQty: 0, totalTrappedValuation: 0, daysThreshold },
        warehouseBreakdown: [],
        items: [],
      });
    }

    // Find all positive stock records in the selected warehouses
    const stockRows = await prisma.liveInventory.findMany({
      where: {
        warehouseId: { in: validWhIds },
        currentStock: { gt: 0 },
        item: { isDeleted: false },
      },
      include: {
        item: {
          select: {
            id: true,
            itemCode: true,
            name: true,
            unit: true,
            itemType: true,
            createdAt: true,
            poItems: {
              take: 1,
              orderBy: { createdAt: 'desc' },
              select: { unitPrice: true },
            },
          },
        },
        warehouse: {
          select: {
            id: true,
            name: true,
            code: true,
            site: { select: { id: true, name: true } },
          },
        },
      },
    });

    const now = Date.now();
    const deadstockItems: any[] = [];
    let totalDormantQty = 0;
    let totalTrappedValuation = 0;
    const warehouseMap: Record<string, { warehouseName: string; skus: number; qty: number; valuation: number }> = {};

    // Latest ledger movement (date + type) per (item, warehouse, stage) in ONE query,
    // instead of one query per stock row (which took seconds on large stores).
    const lastMoves: Array<{ item_id: string; warehouse_id: string; stage: string; last_at: Date; movement_type: string | null }> =
      await prisma.$queryRaw`
        SELECT sl.item_id, sl.warehouse_id, sl.stage, sl.created_at AS last_at, MAX(sl.movement_type) AS movement_type
        FROM stock_ledger sl
        JOIN (
          SELECT item_id, warehouse_id, stage, MAX(created_at) AS mx
          FROM stock_ledger
          WHERE warehouse_id IN (${Prisma.join(validWhIds)})
          GROUP BY item_id, warehouse_id, stage
        ) m ON m.item_id = sl.item_id AND m.warehouse_id = sl.warehouse_id AND m.stage = sl.stage AND m.mx = sl.created_at
        GROUP BY sl.item_id, sl.warehouse_id, sl.stage, sl.created_at
      `;
    const moveKey = (itemId: string, warehouseId: string, stage: string) => `${itemId}|${warehouseId}|${stage}`;
    const lastMoveAt = new Map<string, Date>();
    const lastMoveType = new Map<string, string>();
    for (const m of lastMoves) {
      const k = moveKey(m.item_id, m.warehouse_id, m.stage);
      lastMoveAt.set(k, new Date(m.last_at));
      if (m.movement_type) lastMoveType.set(k, m.movement_type);
    }

    const dormantRows = stockRows.filter((inv) => {
      const at = lastMoveAt.get(moveKey(inv.itemId, inv.warehouseId, inv.stage));
      return (at ? new Date(at) : new Date(inv.item.createdAt)) < cutoffDate;
    });

    for (const inv of dormantRows) {
      const k = moveKey(inv.itemId, inv.warehouseId, inv.stage);
      const lastMovement = lastMoveAt.has(k)
        ? { createdAt: lastMoveAt.get(k)!, movementType: lastMoveType.get(k) || null }
        : null;

      const lastDate = lastMovement?.createdAt ? new Date(lastMovement.createdAt) : new Date(inv.item.createdAt);
      const isDormant = lastDate < cutoffDate;

      if (isDormant) {
        const daysDormant = Math.floor((now - lastDate.getTime()) / (1000 * 60 * 60 * 24));
        const unitPrice = inv.item.poItems[0]?.unitPrice ? Number(inv.item.poItems[0].unitPrice) : 120.0;
        const valuation = Math.round(inv.currentStock * unitPrice * 100) / 100;

        totalDormantQty += inv.currentStock;
        totalTrappedValuation += valuation;

        const whKey = inv.warehouse.id;
        if (!warehouseMap[whKey]) {
          warehouseMap[whKey] = {
            warehouseName: `${inv.warehouse.name} (${inv.warehouse.code || 'WH'})`,
            skus: 0,
            qty: 0,
            valuation: 0,
          };
        }
        warehouseMap[whKey].skus += 1;
        warehouseMap[whKey].qty += inv.currentStock;
        warehouseMap[whKey].valuation += valuation;

        deadstockItems.push({
          itemId: inv.itemId,
          itemCode: inv.item.itemCode,
          itemName: inv.item.name,
          itemType: inv.item.itemType,
          unit: inv.item.unit,
          stage: inv.stage,
          warehouseId: inv.warehouseId,
          warehouseName: inv.warehouse.name,
          warehouseCode: inv.warehouse.code,
          siteName: inv.warehouse.site?.name || 'General Site',
          currentStock: inv.currentStock,
          estimatedUnitCost: unitPrice,
          valuation,
          daysDormant,
          lastMovementDate: lastDate.toISOString(),
          lastMovementType: lastMovement?.movementType || 'INITIAL_STOCK',
        });
      }
    }

    // Sort by valuation descending
    deadstockItems.sort((a, b) => b.valuation - a.valuation);

    return NextResponse.json({
      summary: {
        totalDormantSkus: deadstockItems.length,
        totalDormantQty,
        totalTrappedValuation: Math.round(totalTrappedValuation * 100) / 100,
        daysThreshold,
      },
      warehouseBreakdown: Object.values(warehouseMap),
      items: deadstockItems,
    });
  } catch (error: any) {
    console.error('Error in GET /api/v1/reports/deadstock:', error);
    return apiErrorResponse(error);
  }
}

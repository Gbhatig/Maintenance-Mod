import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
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

    for (const inv of stockRows) {
      // Find latest outbound movement or any movement in stock ledger
      const lastMovement = await prisma.stockLedger.findFirst({
        where: {
          itemId: inv.itemId,
          warehouseId: inv.warehouseId,
          stage: inv.stage,
        },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true, movementType: true },
      });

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
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

/**
 * GET /api/v1/stock/ledger
 * Movement history for stock, newest first.
 * Filters: item_id, warehouse_id (comma separated ok), site_id, stage, movement_type,
 *          from / to (ISO dates), q (reference no. or reason), page, page_size (max 200)
 */
export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const itemId = searchParams.get('item_id');
    const warehouseId = searchParams.get('warehouse_id');
    const siteId = searchParams.get('site_id');
    const stage = searchParams.get('stage');
    const movementType = searchParams.get('movement_type');
    const from = searchParams.get('from');
    const to = searchParams.get('to');
    const q = searchParams.get('q');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(200, Math.max(1, parseInt(searchParams.get('page_size') || '50', 10) || 50));

    const and: any[] = [];

    if (itemId && itemId !== 'ALL') and.push({ itemId });
    if (stage && stage !== 'ALL') and.push({ stage });
    if (movementType && movementType !== 'ALL') and.push({ movementType });

    let warehouseIds: string[] | null = null;
    if (warehouseId && warehouseId !== 'ALL') {
      warehouseIds = warehouseId.split(',').map((s) => s.trim()).filter(Boolean);
    }
    if (siteId && siteId !== 'ALL') {
      const siteWarehouses = await prisma.warehouse.findMany({
        where: { siteId },
        select: { id: true },
      });
      const siteIds = siteWarehouses.map((w) => w.id);
      warehouseIds = warehouseIds ? warehouseIds.filter((id) => siteIds.includes(id)) : siteIds;
    }
    if (warehouseIds) and.push({ warehouseId: { in: warehouseIds } });

    if (from || to) {
      const createdAt: any = {};
      if (from) {
        const d = new Date(from);
        if (!isNaN(d.getTime())) createdAt.gte = d;
      }
      if (to) {
        const d = new Date(to);
        if (!isNaN(d.getTime())) {
          // A bare date means "through the end of that day".
          if (/^\d{4}-\d{2}-\d{2}$/.test(to)) d.setUTCHours(23, 59, 59, 999);
          createdAt.lte = d;
        }
      }
      if (Object.keys(createdAt).length) and.push({ createdAt });
    }

    if (q && q.trim()) {
      and.push({
        OR: [{ refNo: { contains: q.trim() } }, { reason: { contains: q.trim() } }],
      });
    }

    const where = and.length ? { AND: and } : {};

    const [total, rows] = await Promise.all([
      prisma.stockLedger.count({ where }),
      prisma.stockLedger.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const itemIds = Array.from(new Set(rows.map((r) => r.itemId)));
    const whIds = Array.from(new Set(rows.map((r) => r.warehouseId)));
    const [items, warehouses] = await Promise.all([
      prisma.item.findMany({
        where: { id: { in: itemIds } },
        select: { id: true, itemCode: true, name: true, unit: true },
      }),
      prisma.warehouse.findMany({
        where: { id: { in: whIds } },
        select: { id: true, name: true, siteId: true },
      }),
    ]);
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const whMap = new Map(warehouses.map((w) => [w.id, w]));

    const data = rows.map((r) => ({
      id: r.id,
      created_at: r.createdAt,
      item_id: r.itemId,
      item_code: itemMap.get(r.itemId)?.itemCode ?? null,
      item_name: itemMap.get(r.itemId)?.name ?? null,
      unit: itemMap.get(r.itemId)?.unit ?? null,
      warehouse_id: r.warehouseId,
      warehouse_name: whMap.get(r.warehouseId)?.name ?? null,
      site_id: whMap.get(r.warehouseId)?.siteId ?? null,
      stage: r.stage,
      movement_type: r.movementType,
      qty_change: Number(r.qtyChange),
      balance_after: Number(r.balanceAfter),
      ref_type: r.refType,
      ref_id: r.refId,
      ref_no: r.refNo,
      reason: r.reason,
      actor: r.actor,
    }));

    return NextResponse.json({
      data,
      meta: {
        page,
        page_size: pageSize,
        total,
        total_pages: Math.ceil(total / pageSize) || 1,
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/v1/stock/ledger:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

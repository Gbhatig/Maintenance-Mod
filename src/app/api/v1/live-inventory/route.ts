import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const warehouseId = searchParams.get('warehouse_id');
    const siteId = searchParams.get('site_id');
    const stage = searchParams.get('stage'); // RM | WIP | FG | REJECTED
    const q = searchParams.get('q');

    const where: any = {};

    if (stage && stage !== 'ALL') {
      where.stage = stage;
    }

    if (siteId && siteId !== 'ALL') {
      where.warehouse = { siteId };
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
      where.item = {
        OR: [
          { itemCode: { contains: q.trim() } },
          { name: { contains: q.trim() } },
          { itemGroup: { name: { contains: q.trim() } } },
        ],
      };
    }

    const records = await prisma.liveInventory.findMany({
      where,
      include: {
        item: {
          include: {
            itemGroup: true,
          },
        },
        warehouse: {
          include: {
            site: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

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
      subcon_qty: r.subconQty,
      reorder_level: r.reorderLevel,
      max_level: r.maxLevel,
      unit: r.item.unit,
      is_reorder: r.currentStock <= r.reorderLevel,
      updated_at: r.updatedAt,
    }));

    return NextResponse.json({ data, count: data.length });
  } catch (error: any) {
    console.error('Error in GET /api/v1/live-inventory:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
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
    } = body;

    if (!item_id || !warehouse_id || !stage || current_stock === undefined || isNaN(Number(current_stock))) {
      return NextResponse.json(
        { error: { message: 'item_id, warehouse_id, stage, and valid current_stock are required' } },
        { status: 400 }
      );
    }

    const effectiveOnHand = on_hand !== undefined ? Number(on_hand) : Number(current_stock);

    const record = await prisma.liveInventory.upsert({
      where: {
        itemId_warehouseId_stage: {
          itemId: item_id,
          warehouseId: warehouse_id,
          stage,
        },
      },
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

    return NextResponse.json({ data: record, success: true });
  } catch (error: any) {
    console.error('Error in POST /api/v1/live-inventory:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const stage = searchParams.get('stage');
    const warehouseId = searchParams.get('warehouse_id');

    const where: any = {};
    if (stage && stage !== 'ALL') where.stage = stage;
    if (warehouseId && warehouseId !== 'ALL') where.warehouseId = warehouseId;

    const result = await prisma.liveInventory.deleteMany({ where });
    return NextResponse.json({
      success: true,
      count: result.count,
      message: `Removed ${result.count} inventory records`,
    });
  } catch (error: any) {
    console.error('Error in DELETE /api/v1/live-inventory:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}


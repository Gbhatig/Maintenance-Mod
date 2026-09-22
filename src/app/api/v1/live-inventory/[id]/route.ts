import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const body = await request.json();
    const {
      current_stock,
      booked,
      on_hand,
      subcon_qty,
      reorder_level,
      max_level,
      stage,
    } = body;

    const data: any = {};
    if (current_stock !== undefined) data.currentStock = Number(current_stock);
    if (booked !== undefined) data.booked = Number(booked);
    if (on_hand !== undefined) data.onHand = Number(on_hand);
    if (subcon_qty !== undefined) data.subconQty = Number(subcon_qty);
    if (reorder_level !== undefined) data.reorderLevel = Number(reorder_level);
    if (max_level !== undefined) data.maxLevel = Number(max_level);
    if (stage !== undefined) data.stage = stage;

    const updated = await prisma.liveInventory.update({
      where: { id },
      data,
      include: {
        item: true,
        warehouse: true,
      },
    });

    return NextResponse.json({ data: updated, success: true });
  } catch (error: any) {
    console.error('Error in PUT /api/v1/live-inventory/[id]:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    await prisma.liveInventory.delete({
      where: { id },
    });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error in DELETE /api/v1/live-inventory/[id]:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

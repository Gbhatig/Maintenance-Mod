import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const poId = searchParams.get('po_id');
    const warehouseId = searchParams.get('warehouse_id');

    const where: any = {};
    if (poId) where.purchaseOrderId = poId;
    if (warehouseId) where.warehouseId = warehouseId;

    const schedules = await prisma.purchaseOrderReceiptSchedule.findMany({
      where,
      include: {
        purchaseOrder: {
          include: { vendor: true },
        },
        warehouse: true,
      },
      orderBy: { scheduledDate: 'asc' },
    });

    return NextResponse.json({ data: schedules });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const {
      purchase_order_id,
      lot_number,
      scheduled_date,
      lot_quantity,
      warehouse_id,
      notes,
    } = body;

    if (!purchase_order_id || !lot_quantity || !scheduled_date) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'PO ID, scheduled date, and lot quantity are required' } },
        { status: 400 }
      );
    }

    const schedule = await prisma.purchaseOrderReceiptSchedule.create({
      data: {
        purchaseOrderId: purchase_order_id,
        lotNumber: lot_number || `LOT-${Date.now().toString().slice(-4)}`,
        scheduledDate: new Date(scheduled_date),
        lotQuantity: parseFloat(lot_quantity),
        warehouseId: warehouse_id || null,
        notes: notes || null,
        status: 'PENDING',
      },
      include: {
        purchaseOrder: { include: { vendor: true } },
        warehouse: true,
      },
    });

    return NextResponse.json(schedule, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

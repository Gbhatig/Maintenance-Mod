import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const body = await request.json();
    const { receipts = [], received_by = 'Saurav Khari' } = body;

    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!po || po.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Purchase Order not found' } },
        { status: 404 }
      );
    }

    // Process receipts: receipts is array of { item_id: string, quantity_received: number }
    for (const receipt of receipts) {
      const line = po.items.find((i) => i.id === receipt.item_id);
      if (line) {
        const newReceivedQty = line.receivedQuantity + parseFloat(receipt.quantity_received || 0);
        await prisma.purchaseOrderItem.update({
          where: { id: line.id },
          data: {
            receivedQuantity: Math.min(line.orderedQuantity, Math.max(0, newReceivedQty)),
          },
        });
      }
    }

    // Refetch items to evaluate overall fulfillment
    const updatedItems = await prisma.purchaseOrderItem.findMany({
      where: { purchaseOrderId: id },
    });

    const totalOrdered = updatedItems.reduce((acc, i) => acc + i.orderedQuantity, 0);
    const totalReceived = updatedItems.reduce((acc, i) => acc + i.receivedQuantity, 0);

    let newStatus = po.status;
    if (totalReceived >= totalOrdered && totalOrdered > 0) {
      newStatus = 'RECEIVED';
    } else if (totalReceived > 0) {
      newStatus = 'PARTIALLY_RECEIVED';
    }

    const updatedPo = await prisma.purchaseOrder.update({
      where: { id },
      data: {
        status: newStatus,
        updatedBy: received_by,
      },
      include: {
        vendor: true,
        items: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Goods receipt recorded successfully. Status updated to ${newStatus}.`,
      data: updatedPo,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

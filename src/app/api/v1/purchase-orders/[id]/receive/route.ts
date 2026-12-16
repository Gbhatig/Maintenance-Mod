import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, actorName, assertRoutePermission } from '@/lib/request-user';
import { PermissionError } from '@/lib/employee-provisioning-service';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper']);
    if (denied) return denied;

    const { id } = params;
    const body = await request.json();
    const receipts = body.receipts || [];
    const received_by = actorName(request, body.received_by);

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

    await assertRoutePermission(request, prisma, {
      siteId: po.siteId || '',
      moduleKey: 'PURCHASE_ORDERS',
      capability: 'canWrite',
    });

    if (body.warehouse_id) {
      const targetWh = await prisma.warehouse.findUnique({
        where: { id: body.warehouse_id },
        select: { id: true, orgRole: true, isStockHolding: true },
      });
      if (!targetWh) {
        return NextResponse.json(
          { error: { code: 'NOT_FOUND', message: 'Target warehouse not found' } },
          { status: 404 }
        );
      }
      if (targetWh.orgRole === 'HQ' || targetWh.isStockHolding === false) {
        return NextResponse.json(
          { error: { code: 'FORBIDDEN_WAREHOUSE', message: 'HQ is a non-stock-holding unit and cannot receive vendor material.' } },
          { status: 403 }
        );
      }
      const centralCount = await prisma.warehouse.count({
        where: { orgRole: 'CENTRAL', isDeleted: false },
      });
      if (centralCount > 0 && targetWh.orgRole !== 'CENTRAL') {
        return NextResponse.json(
          { error: { code: 'CENTRAL_RECEIPT_ONLY', message: 'All vendor material must be received at the Central Warehouse.' } },
          { status: 403 }
        );
      }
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
    if (error instanceof PermissionError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

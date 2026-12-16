import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, actorName } from '@/lib/request-user';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Engineer', 'Supervisor', 'Maintenance']);
    if (denied) return denied;

    const { id } = params;
    const body = await request.json();
    const { partId, quantityConsumed = 1 } = body;
    const actor = actorName(request, body.consumed_by);

    const wo = await prisma.workOrder.findUnique({
      where: { id },
      include: { spares: true },
    });
    if (!wo) {
      return NextResponse.json({ error: 'Work Order not found' }, { status: 404 });
    }

    // Try finding existing spare line or create a new one
    let targetSpare = wo.spares.find((s) => s.itemId === partId || s.id === partId);
    if (targetSpare) {
      targetSpare = await prisma.workOrderSpare.update({
        where: { id: targetSpare.id },
        data: {
          qtyIssued: targetSpare.qtyIssued + Number(quantityConsumed),
        },
      });
    } else {
      // Find item details from Item table
      const item = await prisma.item.findUnique({ where: { id: partId } }).catch(() => null);
      targetSpare = await prisma.workOrderSpare.create({
        data: {
          workOrderId: id,
          itemId: item?.id || null,
          itemCode: item?.itemCode || 'PART-SPARE',
          itemName: item?.name || 'Logged Spare Part',
          qtyRequired: Number(quantityConsumed),
          qtyIssued: Number(quantityConsumed),
          unit: item?.unit || 'Pcs',
        },
      });
    }

    await prisma.workOrder.update({
      where: { id },
      data: { updatedBy: actor },
    });

    return NextResponse.json({
      success: true,
      message: `Logged ${quantityConsumed} part(s) consumption against Work Order`,
      data: targetSpare,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { authorize, refuseOwnApproval } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { actorName, assertRoutePermission } from '@/lib/request-user';
import { PermissionError } from '@/lib/employee-provisioning-service';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const approvedBy = actorName(request, body.approved_by);

    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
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
      capability: 'canApprovePO',
    });

    const own = refuseOwnApproval(request, [po.createdBy, po.updatedBy]);
    if (own) return own;

    if (po.status !== 'DRAFT') {
      return NextResponse.json(
        { error: { code: 'NOT_DRAFT', message: `Purchase Order is already ${po.status}` } },
        { status: 409 }
      );
    }

    const updated = await prisma.purchaseOrder.update({
      where: { id },
      data: {
        status: 'ISSUED',
        approvedBy,
        approvedAt: new Date(),
        updatedBy: approvedBy,
      },
      include: {
        vendor: true,
        items: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Purchase Order ${updated.poNumber} approved and issued successfully`,
      data: updated,
    });
  } catch (error: any) {
    if (error instanceof PermissionError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

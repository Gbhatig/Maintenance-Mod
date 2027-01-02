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
    const approver = actorName(request, body.approved_by);

    const wo = await prisma.workOrder.findUnique({ where: { id } });
    if (!wo) {
      return NextResponse.json({ error: 'Work Order not found' }, { status: 404 });
    }

    await assertRoutePermission(request, prisma, {
      siteId: wo.siteId || '',
      moduleKey: 'MAINTENANCE',
      capability: 'canWrite',
    });

    const own = refuseOwnApproval(request, [wo.createdBy]);
    if (own) return own;

    const updated = await prisma.workOrder.update({
      where: { id },
      data: {
        rootCause: wo.rootCause ? `${wo.rootCause} | APPROVED_BY_SUPERVISOR:${approver}` : `APPROVED_BY_SUPERVISOR:${approver}`,
        updatedBy: approver,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Work Order ${updated.woNumber} approved by supervisor ${approver}`,
      data: updated,
    });
  } catch (error: any) {
    if (error instanceof PermissionError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

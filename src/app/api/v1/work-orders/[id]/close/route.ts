import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { actorName } from '@/lib/request-user';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const actor = actorName(request, body.closed_by);

    const wo = await prisma.workOrder.findUnique({ where: { id } });
    if (!wo) {
      return NextResponse.json({ error: 'Work Order not found' }, { status: 404 });
    }

    let actualHrs = body.actual_hrs ? parseFloat(body.actual_hrs) : wo.actualHrs;
    if (!actualHrs && wo.startedAt) {
      const diffMs = Date.now() - new Date(wo.startedAt).getTime();
      actualHrs = Math.round((diffMs / (1000 * 60 * 60)) * 10) / 10;
    }

    const updated = await prisma.workOrder.update({
      where: { id },
      data: {
        status: 'CLOSED',
        closedAt: new Date(),
        actualHrs,
        rootCause: body.root_cause || wo.rootCause,
        actionTaken: body.action_taken || wo.actionTaken,
        updatedBy: actor,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Work Order ${updated.woNumber} closed successfully`,
      data: updated,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

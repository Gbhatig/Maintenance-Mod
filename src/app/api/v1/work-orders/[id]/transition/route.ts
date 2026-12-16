import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, actorName } from '@/lib/request-user';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Engineer', 'Supervisor', 'Maintenance', 'Operator']);
    if (denied) return denied;

    const { id } = params;
    const body = await request.json();
    const { targetStatus } = body;

    const wo = await prisma.workOrder.findUnique({
      where: { id },
      include: { spares: true },
    });

    if (!wo) {
      return NextResponse.json({ error: 'Work Order not found' }, { status: 404 });
    }

    // Supervisor approval rule: if transitioning to IN_PROGRESS and est hours > 8 or est parts > $500
    const estPartsCost = wo.spares.reduce((sum, sp) => sum + (sp.qtyRequired || 0) * 50, 0);
    const requiresApproval = (wo.estimatedHrs || 0) > 8 || estPartsCost > 500;

    if (targetStatus === 'IN_PROGRESS' && requiresApproval && !wo.rootCause?.includes('APPROVED_BY_SUPERVISOR')) {
      return NextResponse.json(
        {
          requiresSupervisorApproval: true,
          message: 'Supervisor approval required before work order enters IN_PROGRESS state (exceeds threshold).',
        },
        { status: 400 }
      );
    }

    const updatedBy = actorName(request, body.updated_by);
    const updateData: any = {
      status: targetStatus,
      updatedBy,
    };

    if (targetStatus === 'IN_PROGRESS' && !wo.startedAt) {
      updateData.startedAt = new Date();
    }
    if (targetStatus === 'CLOSED' || targetStatus === 'COMPLETED') {
      updateData.closedAt = new Date();
      if (wo.startedAt) {
        const diffMs = Date.now() - new Date(wo.startedAt).getTime();
        updateData.actualHrs = Math.round((diffMs / (1000 * 60 * 60)) * 10) / 10;
      }
    }

    const updated = await prisma.workOrder.update({
      where: { id },
      data: updateData,
    });

    return NextResponse.json({
      success: true,
      data: updated,
      message: `Work Order ${updated.woNumber} moved to ${targetStatus}`,
    });
  } catch (error: any) {
    console.error('Error transitioning work order status:', error);
    return NextResponse.json(
      { error: error.message || 'Server error' },
      { status: 500 }
    );
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

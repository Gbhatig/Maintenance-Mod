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
    const body = await request.json().catch(() => ({}));
    const actor = actorName(request, body.started_by);

    const updated = await prisma.workOrder.update({
      where: { id },
      data: {
        status: 'IN_PROGRESS',
        startedAt: new Date(),
        updatedBy: actor,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Work Order ${updated.woNumber} started successfully`,
      data: updated,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

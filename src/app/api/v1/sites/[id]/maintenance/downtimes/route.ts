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

    const siteId = params.id;
    const body = await request.json();
    const {
      machineIds = [],
      severity = 'MEDIUM',
      typeOfFault = 'MACHINE',
      isPlanned = false,
      remarks = '',
      labels = [],
      startTime = new Date().toISOString(),
    } = body;

    const recordedBy = actorName(request, body.recorded_by);
    const category = isPlanned ? 'PLANNED' : 'BREAKDOWN';

    const events = [];
    for (const machineId of machineIds) {
      const ev = await prisma.downtimeEvent.create({
        data: {
          siteId: siteId !== 'ALL' ? siteId : null,
          machineId,
          reason: remarks || `Fault ${typeOfFault} (${severity})`,
          category,
          startedAt: new Date(startTime),
          recordedBy,
          notes: JSON.stringify({ severity, typeOfFault, labels, remarks }),
        },
        include: { machine: true },
      });
      events.push(ev);
    }

    return NextResponse.json({
      success: true,
      data: events,
      count: events.length,
      message: `Logged ${events.length} breakdown event(s)`,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

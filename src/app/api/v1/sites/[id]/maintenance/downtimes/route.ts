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
    const siteId = (await params).id;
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

import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { actorName } from '@/lib/request-user';

export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');
    const machineId = searchParams.get('machine_id');
    const category = searchParams.get('category');

    const where: any = {};
    if (siteId && siteId !== 'ALL') where.siteId = siteId;
    if (machineId) where.machineId = machineId;
    if (category) where.category = category;

    const events = await prisma.downtimeEvent.findMany({
      where,
      include: {
        machine: true,
        workOrder: true,
      },
      orderBy: { startedAt: 'desc' },
    });

    return NextResponse.json({
      data: events,
      total: events.length,
      success: true,
    });
  } catch (error: any) {
    console.error('Error fetching downtime events:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const {
      site_id,
      machine_id,
      machineIds,
      reason,
      category = 'BREAKDOWN',
      started_at = new Date().toISOString(),
      duration_min,
      notes,
    } = body;

    const recordedBy = actorName(request, body.recorded_by);
    const targetMachineIds: string[] = Array.isArray(machineIds) && machineIds.length > 0
      ? machineIds
      : machine_id
      ? [machine_id]
      : [];

    if (targetMachineIds.length === 0) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'At least one machine is required' } },
        { status: 400 }
      );
    }

    const createdEvents = [];
    for (const mId of targetMachineIds) {
      const ev = await prisma.downtimeEvent.create({
        data: {
          siteId: site_id || null,
          machineId: mId,
          reason: reason || body.remarks || 'Machine breakdown stoppage',
          category: body.isPlanned ? 'PLANNED' : category,
          startedAt: new Date(started_at),
          durationMin: duration_min ? parseFloat(duration_min) : null,
          recordedBy,
          notes: notes || body.remarks || null,
        },
        include: {
          machine: true,
        },
      });
      createdEvents.push(ev);
    }

    return NextResponse.json({
      success: true,
      data: createdEvents,
      message: `Logged ${createdEvents.length} downtime event(s)`,
    }, { status: 201 });
  } catch (error: any) {
    console.error('Error logging downtime event:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

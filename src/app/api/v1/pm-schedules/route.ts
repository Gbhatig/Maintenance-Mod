import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, actorName } from '@/lib/request-user';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const templateId = searchParams.get('template_id');
    const machineId = searchParams.get('machine_id');
    const status = searchParams.get('status');

    const where: any = {};
    if (templateId) where.templateId = templateId;
    if (machineId) where.machineId = machineId;
    if (status && status !== 'ALL') where.status = status;

    const schedules = await prisma.pmSchedule.findMany({
      where,
      include: {
        template: true,
        machine: true,
      },
      orderBy: { scheduledDate: 'asc' },
    });

    return NextResponse.json({ data: schedules, success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Engineer']);
    if (denied) return denied;

    const body = await request.json();
    const {
      template_id,
      machine_id,
      scheduled_date = new Date().toISOString(),
      notes,
    } = body;

    if (!template_id) {
      return NextResponse.json({ error: { message: 'template_id is required' } }, { status: 400 });
    }

    const schedule = await prisma.pmSchedule.create({
      data: {
        templateId: template_id,
        machineId: machine_id || null,
        scheduledDate: new Date(scheduled_date),
        notes: notes || null,
      },
      include: {
        template: true,
        machine: true,
      },
    });

    return NextResponse.json({
      success: true,
      data: schedule,
      message: 'PM run scheduled',
    }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

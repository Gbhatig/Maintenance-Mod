import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, actorName } from '@/lib/request-user';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');

    const where: any = { isActive: true };
    if (siteId && siteId !== 'ALL') where.siteId = siteId;

    const templates = await prisma.pmTemplate.findMany({
      where,
      include: {
        schedules: {
          take: 5,
          orderBy: { scheduledDate: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ data: templates, success: true });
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
      site_id,
      name,
      machine_type,
      frequency_days = 30,
      frequency_hours,
      description,
      checklist,
    } = body;

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: { message: 'Template name is required' } },
        { status: 400 }
      );
    }

    const createdBy = actorName(request, body.created_by);
    const template = await prisma.pmTemplate.create({
      data: {
        siteId: site_id || null,
        name: name.trim(),
        machineType: machine_type || null,
        frequencyDays: frequency_days ? parseInt(frequency_days, 10) : null,
        frequencyHours: frequency_hours ? parseFloat(frequency_hours) : null,
        description: description || null,
        checklist: typeof checklist === 'string' ? checklist : JSON.stringify(checklist || []),
        createdBy,
      },
    });

    return NextResponse.json({
      success: true,
      data: template,
      message: `PM Template "${template.name}" created`,
    }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

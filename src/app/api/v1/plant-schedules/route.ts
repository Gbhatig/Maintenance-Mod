import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');
    const year = searchParams.get('year');
    const month = searchParams.get('month'); // 1-12

    const where: any = {};
    if (siteId && siteId !== 'ALL') {
      where.siteId = siteId;
    }

    if (year && month) {
      const y = parseInt(year, 10);
      const m = parseInt(month, 10) - 1;
      const startDate = new Date(y, m, 1);
      const endDate = new Date(y, m + 1, 0, 23, 59, 59);
      where.date = {
        gte: startDate,
        lte: endDate,
      };
    }

    const overrides = await prisma.dayShiftOverride.findMany({
      where,
      include: { site: true },
      orderBy: { date: 'asc' },
    });

    const data = overrides.map((o) => ({
      id: o.id,
      site_id: o.siteId,
      site_name: o.site.name,
      date: o.date.toISOString().split('T')[0],
      status: o.status,
      notes: o.notes,
      created_at: o.createdAt,
    }));

    return NextResponse.json({ data });
  } catch (error: any) {
    console.error('Error in GET /api/v1/plant-schedules:', error);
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
    const { site_id, date, status = 'NORMAL', notes } = body;

    if (!site_id) {
      return NextResponse.json(
        { error: { message: 'Site ID is required' } },
        { status: 400 }
      );
    }
    if (!date) {
      return NextResponse.json(
        { error: { message: 'Date is required' } },
        { status: 400 }
      );
    }

    const targetDate = new Date(date);
    // If status is NORMAL, we can delete the override to revert to standard shifts
    if (status === 'NORMAL') {
      await prisma.dayShiftOverride.deleteMany({
        where: {
          siteId: site_id,
          date: targetDate,
        },
      });
      return NextResponse.json({ success: true, message: 'Day schedule reverted to normal' });
    }

    const override = await prisma.dayShiftOverride.upsert({
      where: {
        siteId_date: {
          siteId: site_id,
          date: targetDate,
        },
      },
      update: {
        status,
        notes: notes || null,
      },
      create: {
        siteId: site_id,
        date: targetDate,
        status,
        notes: notes || null,
      },
    });

    return NextResponse.json({ data: override, success: true });
  } catch (error: any) {
    console.error('Error in POST /api/v1/plant-schedules:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

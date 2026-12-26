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
      where.OR = [{ siteId }, { siteId: null }];
    }

    if (year && month) {
      const y = parseInt(year, 10);
      const m = parseInt(month, 10) - 1; // 0-indexed
      const startDate = new Date(y, m, 1);
      const endDate = new Date(y, m + 1, 0, 23, 59, 59);
      where.date = {
        gte: startDate,
        lte: endDate,
      };
    } else if (year) {
      const y = parseInt(year, 10);
      where.date = {
        gte: new Date(y, 0, 1),
        lte: new Date(y, 11, 31, 23, 59, 59),
      };
    }

    const holidays = await prisma.plantHoliday.findMany({
      where,
      include: {
        site: {
          select: { id: true, name: true, code: true },
        },
      },
      orderBy: { date: 'asc' },
    });

    const data = holidays.map((h) => ({
      id: h.id,
      name: h.name,
      date: h.date.toISOString().split('T')[0],
      raw_date: h.date,
      type: h.type,
      description: h.description,
      site_id: h.siteId,
      site_name: h.site?.name || 'All Sites Globally',
      site_code: h.site?.code || 'GLOBAL',
      created_at: h.createdAt,
    }));

    return NextResponse.json({ data, count: data.length });
  } catch (error: any) {
    console.error('Error in GET /api/v1/plant-holidays:', error);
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
      name,
      date,
      type = 'HOLIDAY',
      description,
      site_id,
    } = body;

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: { message: 'Holiday name is required' } },
        { status: 400 }
      );
    }
    if (!date) {
      return NextResponse.json(
        { error: { message: 'Holiday date is required' } },
        { status: 400 }
      );
    }

    const holiday = await prisma.plantHoliday.create({
      data: {
        name: name.trim(),
        date: new Date(date),
        type,
        description: description?.trim() || null,
        siteId: site_id && site_id !== 'ALL' ? site_id : null,
      },
      include: {
        site: true,
      },
    });

    return NextResponse.json({ data: holiday, success: true }, { status: 201 });
  } catch (error: any) {
    console.error('Error in POST /api/v1/plant-holidays:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

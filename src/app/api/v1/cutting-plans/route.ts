import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const siteId = searchParams.get('site_id');

    const where: any = {};
    if (status && status !== 'ALL') {
      where.status = status;
    }
    if (siteId && siteId !== 'ALL') {
      where.siteId = siteId;
    }

    const data = await prisma.cuttingPlan.findMany({
      where,
      include: {
        stockItem: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ data });
  } catch (error: any) {
    console.error('Error in GET /api/v1/cutting-plans:', error);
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
      sales_order,
      stock_item_id,
      stock_needed = 0,
      required = 0,
      consumed = 0,
      waste = 0,
      reusable_offcut = 0,
      status = 'DRAFT',
    } = body;

    const numericStockNeeded = parseFloat(stock_needed);
    if (!stock_item_id || isNaN(numericStockNeeded) || numericStockNeeded <= 0) {
      return NextResponse.json(
        { error: { message: 'stock_item_id and valid positive stock_needed are required' } },
        { status: 400 }
      );
    }

    const count = await prisma.cuttingPlan.count();
    const planNo = `CP-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;

    const record = await prisma.cuttingPlan.create({
      data: {
        planNo,
        siteId: site_id || null,
        salesOrder: sales_order || null,
        stockItemId: stock_item_id,
        stockNeeded: Number(stock_needed),
        required: Number(required),
        consumed: Number(consumed),
        waste: Number(waste),
        reusableOffcut: Number(reusable_offcut),
        status,
      },
      include: {
        stockItem: true,
      },
    });

    return NextResponse.json({ data: record, success: true }, { status: 201 });
  } catch (error: any) {
    console.error('Error in POST /api/v1/cutting-plans:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');

    const where: any = {};
    if (status && status !== 'ALL') {
      where.status = status;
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
  try {
    const body = await request.json();
    const {
      sales_order,
      stock_item_id,
      stock_needed = 0,
      required = 0,
      consumed = 0,
      waste = 0,
      reusable_offcut = 0,
      status = 'DRAFT',
    } = body;

    if (!stock_item_id) {
      return NextResponse.json(
        { error: { message: 'stock_item_id is required' } },
        { status: 400 }
      );
    }

    const count = await prisma.cuttingPlan.count();
    const planNo = `CP-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;

    const record = await prisma.cuttingPlan.create({
      data: {
        planNo,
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

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const data = await prisma.materialConversion.findMany({
      include: {
        item: true,
        machine: true,
      },
      orderBy: { convertedAt: 'desc' },
    });
    return NextResponse.json({ data });
  } catch (error: any) {
    console.error('Error in GET /api/v1/material-conversions:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { process, machine_id, item_id, attributes = {}, qty = 0 } = body;

    if (!process || !item_id) {
      return NextResponse.json(
        { error: { message: 'process and item_id are required' } },
        { status: 400 }
      );
    }

    const record = await prisma.materialConversion.create({
      data: {
        process,
        machineId: machine_id || null,
        itemId: item_id,
        attributes: typeof attributes === 'string' ? attributes : JSON.stringify(attributes),
        qty: Number(qty),
        convertedAt: new Date(),
      },
      include: {
        item: true,
        machine: true,
      },
    });

    return NextResponse.json({ data: record, success: true }, { status: 201 });
  } catch (error: any) {
    console.error('Error in POST /api/v1/material-conversions:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

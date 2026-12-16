import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/request-user';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');

    const where: any = {};
    if (siteId && siteId !== 'ALL') {
      where.siteId = siteId;
    }

    const data = await prisma.materialConversion.findMany({
      where,
      include: {
        item: true,
        machine: true,
      },
      orderBy: { convertedAt: 'desc' },
    });
    return NextResponse.json({ data });
  } catch (error: any) {
    console.error('Error in GET /api/v1/material-conversions:', error);
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper']);
    if (denied) return denied;
    const body = await request.json();
    const { site_id, process, machine_id, item_id, attributes = {}, qty = 0 } = body;

    const numQty = parseFloat(qty);
    if (!process || !process.trim() || !item_id || isNaN(numQty) || numQty <= 0) {
      return NextResponse.json(
        { error: { message: 'process, item_id, and valid positive qty are required' } },
        { status: 400 }
      );
    }

    const record = await prisma.materialConversion.create({
      data: {
        process,
        siteId: site_id || null,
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
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

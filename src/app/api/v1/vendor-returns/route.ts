import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const data = await prisma.vendorReturn.findMany({
      include: {
        item: true,
      },
      orderBy: { returnDate: 'desc' },
    });
    return NextResponse.json({ data });
  } catch (error: any) {
    console.error('Error in GET /api/v1/vendor-returns:', error);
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
      vendor_name,
      item_id,
      qty = 0,
      inspected_by = 'Quality In-charge',
      requested_by = 'Saurav Khari',
      approved_by,
      status = 'DRAFT',
    } = body;

    if (!vendor_name) {
      return NextResponse.json(
        { error: { message: 'vendor_name is required' } },
        { status: 400 }
      );
    }

    const count = await prisma.vendorReturn.count();
    const returnNoteNo = `VRN-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;

    const record = await prisma.vendorReturn.create({
      data: {
        returnNoteNo,
        vendorName: vendor_name,
        itemId: item_id || null,
        qty: Number(qty),
        inspectedBy: inspected_by,
        requestedBy: requested_by,
        approvedBy: approved_by || null,
        status,
        returnDate: new Date(),
      },
      include: {
        item: true,
      },
    });

    return NextResponse.json({ data: record, success: true }, { status: 201 });
  } catch (error: any) {
    console.error('Error in POST /api/v1/vendor-returns:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

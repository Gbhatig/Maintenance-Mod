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

    const data = await prisma.vendorReturn.findMany({
      where,
      include: {
        item: true,
      },
      orderBy: { returnDate: 'desc' },
    });
    return NextResponse.json({ data });
  } catch (error: any) {
    console.error('Error in GET /api/v1/vendor-returns:', error);
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper']);
    if (denied) return denied;
    const body = await request.json();
    const {
      site_id,
      vendor_name,
      item_id,
      qty = 0,
      inspected_by,
      requested_by,
      approved_by,
      status = 'DRAFT',
    } = body;

    const numQty = parseFloat(qty);
    if (!vendor_name || !vendor_name.trim() || !item_id || isNaN(numQty) || numQty <= 0) {
      return NextResponse.json(
        { error: { message: 'vendor_name, item_id, and valid positive qty are required' } },
        { status: 400 }
      );
    }

    const count = await prisma.vendorReturn.count();
    const returnNoteNo = `VRN-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;

    const record = await prisma.vendorReturn.create({
      data: {
        returnNoteNo,
        siteId: site_id || null,
        vendorName: vendor_name,
        itemId: item_id || null,
        qty: Number(qty),
        inspectedBy: inspected_by || null,
        requestedBy: requested_by || null,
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
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

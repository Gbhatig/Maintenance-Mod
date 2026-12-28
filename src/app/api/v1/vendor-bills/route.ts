import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { createVendorBill, BillingError } from '@/lib/three-way-match-service';
import { actorName } from '@/lib/request-user';

export const dynamic = 'force-dynamic';

/** GET /api/v1/vendor-bills */
export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');
    const vendorId = searchParams.get('vendor_id');
    const status = searchParams.get('status');

    const where: any = { isDeleted: false };
    if (siteId && siteId !== 'ALL') where.siteId = siteId;
    if (vendorId && vendorId !== 'ALL') where.vendorId = vendorId;
    if (status && status !== 'ALL') where.status = status;

    const bills = await prisma.vendorBill.findMany({
      where,
      include: { lines: true, payments: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    return NextResponse.json({ data: bills });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

/** POST /api/v1/vendor-bills */
export async function POST(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const { vendor_invoice_no, site_id, vendor_id, po_id, bill_date, due_date, lines } = body || {};

    const bill = await prisma.$transaction((tx) =>
      createVendorBill(tx, {
        vendorInvoiceNo: vendor_invoice_no,
        siteId: site_id || null,
        vendorId: vendor_id,
        poId: po_id || null,
        billDate: bill_date ? new Date(bill_date) : undefined,
        dueDate: due_date ? new Date(due_date) : null,
        createdBy: actorName(request),
        lines: Array.isArray(lines)
          ? lines.map((l: any) => ({
              itemId: l.item_id,
              poItemId: l.po_item_id || null,
              billedQty: Number(l.billed_qty),
              unitPrice: Number(l.unit_price),
              taxRate: Number(l.tax_rate ?? 0),
            }))
          : [],
      })
    );

    return NextResponse.json({ success: true, data: bill }, { status: 201 });
  } catch (error: any) {
    if (error instanceof BillingError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

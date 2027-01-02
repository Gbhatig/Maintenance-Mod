import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { recordVendorPayment, BillingError } from '@/lib/three-way-match-service';
import { actorName } from '@/lib/request-user';

export const dynamic = 'force-dynamic';

/** POST /api/v1/vendor-bills/[id]/pay */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  const { id } = await params;
  try {
    const body = await request.json();
    const { amount, payment_mode, reference_no, notes } = body || {};

    const result = await prisma.$transaction((tx) =>
      recordVendorPayment(tx, {
        billId: id,
        amount: Number(amount),
        paymentMode: payment_mode || 'NEFT',
        referenceNo: reference_no || null,
        paidBy: actorName(request),
        notes: notes || null,
      })
    );

    return NextResponse.json({ success: true, data: result }, { status: 201 });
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

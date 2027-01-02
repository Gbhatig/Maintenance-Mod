import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { runThreeWayMatch, BillingError } from '@/lib/three-way-match-service';
import { ApprovalError } from '@/lib/approval-engine-service';
import { actorName } from '@/lib/request-user';

export const dynamic = 'force-dynamic';

/** POST /api/v1/vendor-bills/[id]/match */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  const { id } = await params;
  try {
    const body = await request.json().catch(() => ({}));
    const { price_tolerance_pct, force_approve, override_reason } = body || {};

    const updated = await prisma.$transaction((tx) =>
      runThreeWayMatch(tx, {
        billId: id,
        actor: actorName(request),
        actorRole: request.headers.get('x-user-role') || null,
        priceTolerancePct: price_tolerance_pct !== undefined ? Number(price_tolerance_pct) : undefined,
        forceApprove: Boolean(force_approve),
        overrideReason: override_reason || null,
      })
    );

    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    if (error instanceof BillingError || error instanceof ApprovalError) {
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

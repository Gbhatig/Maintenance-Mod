import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { reverseMovement, StockError, retryOnConflict } from '@/lib/stock-service';
import { actorName, requireRole } from '@/lib/request-user';

export const dynamic = 'force-dynamic';

/** POST /api/v1/stock/reversals — Body: { ledger_id, reason? } */
export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;

    const body = await request.json();
    const { ledger_id, reason } = body || {};
    if (!ledger_id) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'ledger_id is required' } },
        { status: 400 }
      );
    }

    const result = await retryOnConflict(() => prisma.$transaction((tx) =>
      reverseMovement(tx, {
        ledgerId: ledger_id,
        actor: actorName(request),
        reason: reason || undefined,
      })
    ));

    return NextResponse.json({ success: true, data: result }, { status: 201 });
  } catch (error: any) {
    if (error instanceof StockError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message, details: error.details } },
        { status: error.status }
      );
    }
    return apiErrorResponse(error);
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { completeQualityInspection } from '@/lib/quality-inspection-service';
import { StockError } from '@/lib/stock-service';
import { actorName, requireRole } from '@/lib/request-user';

export const dynamic = 'force-dynamic';

/** POST /api/v1/quality-inspections/[id]/complete */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper']);
    if (denied) return denied;

    const body = await request.json();
    const { accepted_qty, rejected_qty = 0, damaged_qty = 0, notes } = body || {};

    if (accepted_qty === undefined || accepted_qty === null) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'accepted_qty is required' } },
        { status: 400 }
      );
    }

    const updated = await prisma.$transaction((tx) =>
      completeQualityInspection(tx, {
        inspectionId: params.id,
        acceptedQty: Number(accepted_qty),
        rejectedQty: Number(rejected_qty || 0),
        damagedQty: Number(damaged_qty || 0),
        actor: actorName(request),
        notes: notes || null,
      })
    );

    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    if (error instanceof StockError) {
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

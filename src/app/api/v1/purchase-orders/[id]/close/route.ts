import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, actorName } from '@/lib/request-user';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;

    const { id } = params;
    const body = await request.json();
    const { closed_reason } = body;
    const closed_by = actorName(request, body.closed_by);

    if (!closed_reason || !closed_reason.trim()) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Reason for closing / cancelling PO is required' } },
        { status: 400 }
      );
    }

    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
    });

    if (!po || po.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Purchase Order not found' } },
        { status: 404 }
      );
    }

    const updated = await prisma.purchaseOrder.update({
      where: { id },
      data: {
        status: 'CANCELLED',
        closedReason: closed_reason.trim(),
        closedBy: closed_by,
        closedAt: new Date(),
        updatedBy: closed_by,
      },
      include: {
        vendor: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Purchase Order ${updated.poNumber} closed successfully.`,
      data: updated,
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

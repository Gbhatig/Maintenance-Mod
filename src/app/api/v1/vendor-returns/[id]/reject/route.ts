import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { actorName } from '@/lib/request-user';
import { errorResponse, HttpError } from '@/lib/route-helpers';

/** POST /api/v1/vendor-returns/[id]/reject — DRAFT -> REJECTED. No stock effect. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const claim = await prisma.vendorReturn.updateMany({
      where: { id, status: 'DRAFT' },
      data: { status: 'REJECTED', approvedBy: actorName(request) },
    });

    if (claim.count !== 1) {
      const existing = await prisma.vendorReturn.findUnique({ where: { id } });
      if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Return note not found');
      throw new HttpError(409, 'INVALID_STATE', `Return note is already ${existing.status}`);
    }

    const data = await prisma.vendorReturn.findUnique({ where: { id }, include: { item: true } });
    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    return errorResponse(error, 'POST /api/v1/vendor-returns/[id]/reject');
  }
}

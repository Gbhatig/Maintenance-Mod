import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { errorResponse, HttpError } from '@/lib/route-helpers';
import { assertRoutePermission, requireRole } from '@/lib/request-user';

/** POST /api/v1/vendor-returns/[id]/returned — APPROVED -> RETURNED (goods physically sent). No stock effect: stock left at approval. */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper']);
    if (denied) return denied;
    const { id } = params;
    const existingForAuth = await prisma.vendorReturn.findUnique({ where: { id }, select: { siteId: true } });
    if (existingForAuth?.siteId) {
      await assertRoutePermission(request, prisma, {
        siteId: existingForAuth.siteId,
        moduleKey: 'CUTTING_PLANS',
        capability: 'canProcessVendorReturn',
      });
    }
    const claim = await prisma.vendorReturn.updateMany({
      where: { id, status: 'APPROVED' },
      data: { status: 'RETURNED' },
    });

    if (claim.count !== 1) {
      const existing = await prisma.vendorReturn.findUnique({ where: { id } });
      if (!existing) throw new HttpError(404, 'NOT_FOUND', 'Return note not found');
      throw new HttpError(409, 'INVALID_STATE', `Only an APPROVED return note can be marked returned (this one is ${existing.status})`);
    }

    const data = await prisma.vendorReturn.findUnique({ where: { id }, include: { item: true } });
    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    return errorResponse(error, 'POST /api/v1/vendor-returns/[id]/returned');
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, actorName, assertRoutePermission } from '@/lib/request-user';
import { getCallerSites, findCallerSite } from '@/lib/caller-sites';
import { PermissionError } from '@/lib/employee-provisioning-service';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;

    const { id } = params;
    const body = await request.json().catch(() => ({}));
    const approvedBy = actorName(request, body.approved_by);

    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
    });

    if (!po || po.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Purchase Order not found' } },
        { status: 404 }
      );
    }

    if (po.status !== 'DRAFT') {
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_STATUS',
            message: `Purchase Order ${po.poNumber} is ${po.status}; only DRAFT orders can be approved.`,
          },
        },
        { status: 400 }
      );
    }

    // Purchase orders are approved by HQ. With sign-in on, the approver's HQ site
    // comes from the database and rights are checked there (not at the item's site).
    const caller = await getCallerSites(request, prisma);
    let approverSiteId: string | null = null;
    if (caller.kind === 'user') {
      const hq = findCallerSite(caller.sites, ['HQ']);
      if (!hq) {
        return NextResponse.json(
          { error: { code: 'HQ_ONLY', message: 'Only Headquarters (HQ) can approve Purchase Orders.' } },
          { status: 403 }
        );
      }
      approverSiteId = hq.id;
    }

    await assertRoutePermission(request, prisma, {
      siteId: approverSiteId || po.siteId || '',
      moduleKey: 'PURCHASE_ORDERS',
      capability: 'canApprovePO',
    });

    const claimed = await prisma.purchaseOrder.updateMany({ where: { id, status: 'DRAFT' }, data: { status: 'ISSUED' } });
    if (claimed.count !== 1) {
      return NextResponse.json(
        { error: { code: 'INVALID_STATUS', message: 'Purchase Order was already approved or changed by someone else.' } },
        { status: 409 }
      );
    }
    const updated = await prisma.purchaseOrder.update({
      where: { id },
      data: {
        status: 'ISSUED',
        approvedBy,
        approvedAt: new Date(),
        updatedBy: approvedBy,
      },
      include: {
        vendor: true,
        items: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Purchase Order ${updated.poNumber} approved and issued successfully`,
      data: updated,
    });
  } catch (error: any) {
    if (error instanceof PermissionError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

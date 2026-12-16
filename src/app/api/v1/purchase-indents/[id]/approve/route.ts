import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, actorName, assertRoutePermission } from '@/lib/request-user';
import { PermissionError } from '@/lib/employee-provisioning-service';
import { emitNotification } from '@/lib/notification-service';
import { getCallerSites, findCallerSite } from '@/lib/caller-sites';
import { resolveSiteType } from '@/lib/site-helpers';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;
    const body = await request.json().catch(() => ({}));
    const approvedBy = actorName(request, body.approved_by);
    const siteId = body.site_id;

    // Who may approve: HQ only (Central Warehouse and Sub Sites do not have PI approval authority).
    // With sign-in on, the caller's site comes from the database, never from the body.
    const caller = await getCallerSites(request, prisma);
    let approverSiteId: string | null = null;
    if (caller.kind === 'user') {
      const approverSite = findCallerSite(caller.sites, ['HQ']);
      if (!approverSite) {
        return NextResponse.json(
          {
            error: {
              code: 'FORBIDDEN',
              message: 'Only Headquarters (HQ) staff can approve Purchase Indents. Central Warehouse does not have PI approval authority.',
            },
          },
          { status: 403 }
        );
      }
      approverSiteId = approverSite.id;
    } else if (caller.kind === 'unknown' && siteId && siteId !== 'ALL') {
      // Sign-in off: no verified identity, so only the site the client says it is acting for can be checked.
      const callerSite = await prisma.site.findUnique({
        where: { id: siteId },
        select: { id: true, isGlobal: true, siteType: true, name: true },
      });
      const canApproveSite = Boolean(callerSite && resolveSiteType(callerSite) === 'HQ');
      if (callerSite && !canApproveSite) {
        return NextResponse.json(
          {
            error: {
              code: 'FORBIDDEN',
              message: `${callerSite.siteType === 'CENTRAL' ? 'Central Warehouse' : `Sub Site (${callerSite.name})`} cannot approve Purchase Indents. PI approvals are restricted to HQ.`,
            },
          },
          { status: 403 }
        );
      }
    }

    const indent = await prisma.purchaseIndent.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!indent || indent.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Purchase Indent not found' } },
        { status: 404 }
      );
    }

    if (indent.status !== 'FOR_APPROVAL') {
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_STATUS',
            message: `Indent ${indent.indentNumber} is ${indent.status} and cannot be approved again.`,
          },
        },
        { status: 400 }
      );
    }

    // The approver's rights are checked at their own HQ site, not the requesting site.
    await assertRoutePermission(request, prisma, {
      siteId: approverSiteId || indent.siteId || '',
      moduleKey: 'PURCHASE_ORDERS',
      capability: 'canApprovePO',
    });

    // Update Indent status to APPROVED (without automatically generating a PO)
    const claimed = await prisma.purchaseIndent.updateMany({
      where: { id, status: 'FOR_APPROVAL' },
      data: { status: 'APPROVED' },
    });
    if (claimed.count !== 1) {
      return NextResponse.json(
        { error: { code: 'INVALID_STATUS', message: 'Indent was already approved or changed by someone else.' } },
        { status: 409 }
      );
    }
    const updated = await prisma.purchaseIndent.update({
      where: { id },
      data: {
        status: 'APPROVED',
        approvedBy,
        notes: body.notes || indent.notes,
      },
      include: {
        items: true,
      },
    });

    // Notify HQ that an approved indent is ready for PO creation
    const hqSite = await prisma.site.findFirst({
      where: { siteType: 'HQ', isDeleted: false },
      select: { id: true },
    }).catch(() => null);
    await emitNotification(prisma, {
      siteId: hqSite?.id ?? indent.siteId ?? null,
      type: 'PO_CREATION_REQUIRED',
      severity: 'INFO',
      title: `Purchase Order Required: ${updated.indentNumber}`,
      message: `Indent ${updated.indentNumber} was approved by HQ (${approvedBy}). Ready for Purchase Order creation.`,
      docType: 'PURCHASE_INDENT',
      docId: updated.id,
      targetRole: 'HQ',
    });

    return NextResponse.json({
      success: true,
      message: `Purchase Indent ${updated.indentNumber} approved by HQ! Ready for Purchase Order creation.`,
      data: updated,
    });
  } catch (error: any) {
    if (error instanceof PermissionError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }
    console.error('Error in POST /api/v1/purchase-indents/[id]/approve:', error);
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, actorName, assertRoutePermission } from '@/lib/request-user';
import { PermissionError } from '@/lib/employee-provisioning-service';
import { emitNotification } from '@/lib/notification-service';
import { getCallerSites, findCallerSite } from '@/lib/caller-sites';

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

    // Who may approve: Central Store or HQ only.
    // With sign-in on, the caller's site comes from the database, never from the body.
    const caller = await getCallerSites(request, prisma);
    let approverSiteId: string | null = null;
    if (caller.kind === 'user') {
      const approverSite = findCallerSite(caller.sites, ['CENTRAL', 'HQ']);
      if (!approverSite) {
        return NextResponse.json(
          {
            error: {
              code: 'FORBIDDEN',
              message: 'Only Central Store or HQ staff can approve indents.',
            },
          },
          { status: 403 }
        );
      }
      approverSiteId = approverSite.id;
    } else if (caller.kind === 'unknown' && siteId && siteId !== 'ALL') {
      // Sign-in off: no verified identity, so only the site the client says it is acting for can be checked.
      const callerRows: Array<{ id: string; is_global: boolean | number; site_type: string; name: string }> =
        await prisma.$queryRaw`
          SELECT id, is_global, site_type, name FROM sites WHERE id = ${siteId} LIMIT 1
        `;
      const callerSite = callerRows[0];
      const canApproveSite =
        callerSite &&
        (Boolean(callerSite.is_global) || callerSite.site_type === 'CENTRAL' || callerSite.site_type === 'HQ');
      if (callerSite && !canApproveSite) {
        return NextResponse.json(
          {
            error: {
              code: 'FORBIDDEN',
              message: `Sub Site (${callerSite.name}) cannot approve indents. Indent approvals are restricted to Central Store or HQ.`,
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

    // The approver's rights are checked at their own (Central/HQ) site, not the requesting sub-site.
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

    // Notify HQ only that a Purchase Order is ready to be created
    const hqRows: Array<{ id: string }> = await prisma.$queryRaw`
      SELECT id FROM sites WHERE site_type = 'HQ' AND is_deleted = false LIMIT 1
    `;
    const hqSite = hqRows[0] || null;
    await emitNotification(prisma, {
      siteId: hqSite?.id ?? indent.siteId ?? null,
      type: 'PO_CREATION_REQUIRED',
      severity: 'INFO',
      title: `Purchase Order Required: ${updated.indentNumber}`,
      message: `Indent ${updated.indentNumber} was approved by ${approvedBy}. Ready for HQ to create Purchase Order.`,
      docType: 'PURCHASE_INDENT',
      docId: updated.id,
      targetRole: 'HQ',
    });

    return NextResponse.json({
      success: true,
      message: `Purchase Indent ${updated.indentNumber} approved! Notification sent to HQ for PO creation.`,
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

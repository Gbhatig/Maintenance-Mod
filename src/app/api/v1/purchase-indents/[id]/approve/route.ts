import { NextRequest, NextResponse } from 'next/server';
import { authorize, refuseOwnApproval } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { actorName, assertRoutePermission } from '@/lib/request-user';
import { PermissionError } from '@/lib/employee-provisioning-service';
import { emitNotification } from '@/lib/notification-service';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const approvedBy = actorName(request, body.approved_by);
    const siteId = body.site_id;

    // Check if site_id is passed and verify if it's Central Store, HQ, or Global Site
    if (siteId && siteId !== 'ALL') {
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

    await assertRoutePermission(request, prisma, {
      siteId: indent.siteId || '',
      moduleKey: 'PURCHASE_INDENTS',
      capability: 'canApprovePO',
    });

    const own = refuseOwnApproval(request, [indent.requestedBy]);
    if (own) return own;

    // Update Indent status to APPROVED (without automatically generating a PO)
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
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

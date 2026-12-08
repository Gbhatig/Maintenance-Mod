import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, actorName, assertRoutePermission } from '@/lib/request-user';
import { PermissionError } from '@/lib/employee-provisioning-service';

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

    // Check if site_id is passed and verify if it's Global Site
    if (siteId && siteId !== 'ALL') {
      const callerSite = await prisma.site.findUnique({
        where: { id: siteId },
        select: { id: true, isGlobal: true, name: true },
      });
      if (callerSite && !callerSite.isGlobal) {
        return NextResponse.json(
          {
            error: {
              code: 'FORBIDDEN',
              message: `Sub Site (${callerSite.name}) cannot approve indents. Indent approvals are restricted to the Global Site.`,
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
      moduleKey: 'PURCHASE_ORDERS',
      capability: 'canApprovePO',
    });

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

    return NextResponse.json({
      success: true,
      message: `Purchase Indent ${updated.indentNumber} approved successfully and moved to PO section!`,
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

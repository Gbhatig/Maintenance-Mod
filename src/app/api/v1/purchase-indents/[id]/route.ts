import { NextRequest, NextResponse } from 'next/server';
import { authorize, refuseOwnApproval } from '@/lib/access';
import { authEnforced } from '@/lib/auth';
import { assertRoutePermission } from '@/lib/request-user';
import { PermissionError } from '@/lib/employee-provisioning-service';
import { prisma } from '@/lib/prisma';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const indent = await prisma.purchaseIndent.findUnique({
      where: { id },
      include: {
        site: {
          select: {
            id: true,
            name: true,
            code: true,
            isGlobal: true,
          },
        },
        items: {
          include: {
            item: {
              select: {
                id: true,
                unit: true,
                liveInventories: {
                  select: {
                    currentStock: true,
                    stage: true,
                    warehouse: {
                      select: {
                        siteId: true,
                        site: {
                          select: {
                            id: true,
                            name: true,
                            code: true,
                            isGlobal: true,
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        purchaseOrders: {
          select: {
            id: true,
            poNumber: true,
            status: true,
          },
        },
      },
    });

    if (!indent || indent.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Purchase indent not found' } },
        { status: 404 }
      );
    }

    return NextResponse.json({
      data: {
        id: indent.id,
        indentNumber: indent.indentNumber,
        indent_number: indent.indentNumber,
        site_id: indent.siteId,
        site_name: indent.site?.name || null,
        site_code: indent.site?.code || null,
        is_global_site: Boolean(indent.site?.isGlobal),
        indentType: indent.indentType,
        indent_type: indent.indentType,
        startDate: indent.startDate,
        start_date: indent.startDate,
        endDate: indent.endDate,
        end_date: indent.endDate,
        expected_delivery_date: indent.endDate || indent.requiredDate,
        expectedDeliveryDate: indent.endDate || indent.requiredDate,
        department: indent.department,
        requiredBy: indent.requiredBy || indent.requiredDate,
        required_by: indent.requiredBy || indent.requiredDate,
        requestedBy: indent.requestedBy,
        requested_by: indent.requestedBy,
        approvedBy: indent.approvedBy,
        approved_by: indent.approvedBy,
        salesOrder: indent.salesOrder,
        sales_order: indent.salesOrder,
        status: indent.status,
        remarks: indent.remarks || indent.notes,
        linked_po_id: indent.purchaseOrders[0]?.id || null,
        linked_po_number: indent.purchaseOrders[0]?.poNumber || null,
        items: indent.items.map((it: any) => {
          const invList = it.item?.liveInventories || [];
          const totalStock = invList.reduce(
            (sum: number, inv: any) => sum + (inv.currentStock || 0),
            0
          );
          const indentSiteStock = indent.siteId
            ? invList
                .filter((inv: any) => inv.warehouse?.siteId === indent.siteId)
                .reduce((sum: number, inv: any) => sum + (inv.currentStock || 0), 0)
            : totalStock;

          const siteStockMap: Record<string, { site_id: string; site_name: string; site_code?: string; is_global: boolean; stock: number }> = {};
          invList.forEach((inv: any) => {
            const s = inv.warehouse?.site;
            if (s) {
              if (!siteStockMap[s.id]) {
                siteStockMap[s.id] = {
                  site_id: s.id,
                  site_name: s.name,
                  site_code: s.code,
                  is_global: Boolean(s.isGlobal),
                  stock: 0,
                };
              }
              siteStockMap[s.id].stock += (inv.currentStock || 0);
            }
          });

          return {
            id: it.id,
            itemId: it.itemId,
            item_id: it.itemId,
            itemCode: it.itemCode,
            item_code: it.itemCode,
            itemName: it.itemName,
            item_name: it.itemName,
            unit: it.item?.unit || 'Pcs',
            qtyAlt: it.qtyAlt,
            qty_alt: it.qtyAlt,
            qtyPrimary: it.qtyPrimary,
            qty_primary: it.qtyPrimary,
            site_stock: indentSiteStock,
            total_stock: totalStock,
            site_breakdown: Object.values(siteStockMap),
            remarks: it.remarks,
          };
        }),
        created_at: indent.createdAt,
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/v1/purchase-indents/[id]:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;

    const indent = await prisma.purchaseIndent.findUnique({
      where: { id },
      include: {
        purchaseOrders: {
          where: { isDeleted: false },
        },
      },
    });

    if (!indent || indent.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Purchase Indent not found' } },
        { status: 404 }
      );
    }

    if (indent.purchaseOrders && indent.purchaseOrders.length > 0) {
      return NextResponse.json(
        {
          error: {
            code: 'LINKED_RECORD',
            message: `Cannot delete indent because it is linked to active Purchase Order ${indent.purchaseOrders[0].poNumber}. Delete or cancel the PO first.`,
          },
        },
        { status: 400 }
      );
    }

    // Soft delete indent
    await prisma.purchaseIndent.update({
      where: { id },
      data: { isDeleted: true },
    });

    return NextResponse.json({
      success: true,
      message: `Purchase Indent ${indent.indentNumber} deleted successfully`,
    });
  } catch (error: any) {
    console.error('Error in DELETE /api/v1/purchase-indents/[id]:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const body = await request.json();
    const { status, approved_by, requested_by, remarks, site_id } = body;

    // If changing status (e.g. Rejecting or Approving), verify that caller is Global Site
    if (status && site_id && site_id !== 'ALL') {
      const callerSite = await prisma.site.findUnique({
        where: { id: site_id },
        select: { id: true, isGlobal: true, name: true },
      });
      if (callerSite && !callerSite.isGlobal) {
        return NextResponse.json(
          {
            error: {
              code: 'FORBIDDEN',
              message: `Sub Site (${callerSite.name}) cannot change indent status. Only the Global Site can approve or reject indents.`,
            },
          },
          { status: 403 }
        );
      }
    }

    const indent = await prisma.purchaseIndent.findUnique({
      where: { id },
    });

    if (!indent || indent.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Purchase Indent not found' } },
        { status: 404 }
      );
    }

    if (authEnforced() && status && status !== indent.status) {
      if (status !== 'REJECTED_WITHDRAWN') {
        return NextResponse.json(
          { error: { code: 'USE_APPROVE', message: 'Use the approve action to change this status.' } },
          { status: 400 }
        );
      }
      const mine = refuseOwnApproval(request, [indent.requestedBy]) !== null; // withdrawing your own is fine
      if (!mine) {
        await assertRoutePermission(request, prisma, {
          siteId: indent.siteId || '',
          moduleKey: 'PURCHASE_INDENTS',
          capability: 'canApprovePO',
        });
      }
    }

    const updateData: any = {};
    if (status) updateData.status = status;
    if (!authEnforced()) {
      if (approved_by) updateData.approvedBy = approved_by;
      if (requested_by) updateData.requestedBy = requested_by;
    }
    if (remarks !== undefined) updateData.remarks = remarks;

    const updated = await prisma.purchaseIndent.update({
      where: { id },
      data: updateData,
      include: { items: true },
    });

    return NextResponse.json({
      success: true,
      message: `Purchase Indent ${updated.indentNumber} updated successfully`,
      data: updated,
    });
  } catch (error: any) {
    if (error instanceof PermissionError) {
      return NextResponse.json({ error: { code: error.code, message: error.message } }, { status: error.status });
    }
    console.error('Error in PATCH /api/v1/purchase-indents/[id]:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

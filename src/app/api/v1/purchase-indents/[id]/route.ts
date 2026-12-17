import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/request-user';
import { prisma } from '@/lib/prisma';
import { findCallerSite, getCallerSites } from '@/lib/caller-sites';
import { resolveSiteType } from '@/lib/site-helpers';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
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
    return apiErrorResponse(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;
    const { id } = params;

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
    return apiErrorResponse(error);
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper', 'Supervisor', 'Engineer', 'Maintenance']);
    if (denied) return denied;
    const { id } = params;
    const body = await request.json();
    const { status, approved_by, requested_by, remarks, site_id } = body;

    // If changing status (e.g. Approving or Rejecting), verify caller is HQ (Central Warehouse and Sub Sites cannot approve/reject PIs)
    if (status) {
      const statusDenied = requireRole(request, ['Admin', 'Manager']);
      if (statusDenied) return statusDenied;

      const caller = await getCallerSites(request, prisma);
      if (caller.kind === 'user' && !findCallerSite(caller.sites, ['HQ'])) {
        return NextResponse.json(
          {
            error: {
              code: 'FORBIDDEN',
              message: 'Only Headquarters (HQ) can approve or reject Purchase Indents. Central Warehouse does not have PI approval authority.',
            },
          },
          { status: 403 }
        );
      }
      if (caller.kind === 'unknown' && site_id && site_id !== 'ALL') {
        const callerSite = await prisma.site.findUnique({
          where: { id: site_id },
          select: { id: true, isGlobal: true, siteType: true, name: true },
        });
        if (callerSite && resolveSiteType(callerSite) !== 'HQ') {
          return NextResponse.json(
            {
              error: {
                code: 'FORBIDDEN',
                message: `${callerSite.siteType === 'CENTRAL' ? 'Central Warehouse' : `Sub Site (${callerSite.name})`} cannot change indent status. Only HQ can approve or reject indents.`,
              },
            },
            { status: 403 }
          );
        }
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

    // This route can only REJECT an indent. Approval goes through /approve (which checks
    // the approver and notifies HQ); later statuses are set by PO creation and receipts.
    if (status) {
      if (status !== 'REJECTED_WITHDRAWN') {
        return NextResponse.json(
          {
            error: {
              code: 'INVALID_STATUS_CHANGE',
              message: `Status cannot be set to ${status} here. Use Approve to approve an indent; later statuses follow the Purchase Order.`,
            },
          },
          { status: 400 }
        );
      }
      if (indent.status !== 'FOR_APPROVAL' && indent.status !== 'APPROVED') {
        return NextResponse.json(
          {
            error: {
              code: 'INVALID_STATUS_CHANGE',
              message: `Indent ${indent.indentNumber} is ${indent.status} and can no longer be rejected.`,
            },
          },
          { status: 400 }
        );
      }
    }

    const updateData: any = {};
    if (status) updateData.status = status;
    if (approved_by) updateData.approvedBy = approved_by;
    if (requested_by) updateData.requestedBy = requested_by;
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
    console.error('Error in PATCH /api/v1/purchase-indents/[id]:', error);
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

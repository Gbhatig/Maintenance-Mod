import { optionalPaging, pagingMeta } from '@/lib/paging';
import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/request-user';
import { prisma } from '@/lib/prisma';
import { resolveSiteType } from '@/lib/site-helpers';
import { emitNotification } from '@/lib/notification-service';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q');
    const status = searchParams.get('status');
    const siteId = searchParams.get('site_id');
    const sortBy = searchParams.get('sort_by') || 'created_at';
    const sortDir: 'asc' | 'desc' = searchParams.get('sort_dir') === 'asc' ? 'asc' : 'desc';
    const orderBy: Array<Record<string, 'asc' | 'desc'>> =
      sortBy === 'start_date' || sortBy === 'startDate'
        ? [{ startDate: sortDir }, { createdAt: sortDir }, { id: 'asc' }]
        : [{ createdAt: sortDir }, { id: 'asc' }];

    const where: any = { isDeleted: false };
    if (status && status !== 'ALL') {
      where.status = status;
    }

    // Only HQ (or global view) sees indents across all sites for approval and PO conversion.
    // Central Warehouse and Sub-Sites only see indents raised by their own site.
    let isHqOrGlobal = !siteId || siteId === 'ALL';
    if (siteId && siteId !== 'ALL') {
      const siteRec = await prisma.site.findUnique({
        where: { id: siteId },
        select: { id: true, isGlobal: true, siteType: true },
      });
      const siteType = resolveSiteType(siteRec);

      if (siteType === 'HQ') {
        isHqOrGlobal = true;
      } else {
        where.siteId = siteId;
      }
    }

    if (q && q.trim()) {
      const term = q.trim();
      where.OR = [
        { indentNumber: { contains: term } },
        { requestedBy: { contains: term } },
        { approvedBy: { contains: term } },
        { department: { contains: term } },
        { salesOrder: { contains: term } },
        { indentType: { contains: term } },
        { remarks: { contains: term } },
        { notes: { contains: term } },
        { site: { is: { name: { contains: term } } } },
        { site: { is: { code: { contains: term } } } },
        { purchaseOrders: { some: { poNumber: { contains: term } } } },
        {
          items: {
            some: {
              OR: [{ itemCode: { contains: term } }, { itemName: { contains: term } }],
            },
          },
        },
      ];
    }

    const baseWhere: any = {
      isDeleted: false,
      ...(siteId && siteId !== 'ALL' && !isHqOrGlobal ? { siteId } : {}),
    };

    const [allCount, forApprovalCount, approvedCount, issuedCount, partialCount, receivedCount, rejectedCount] =
      await Promise.all([
        prisma.purchaseIndent.count({ where: baseWhere }),
        prisma.purchaseIndent.count({ where: { ...baseWhere, status: 'FOR_APPROVAL' } }),
        prisma.purchaseIndent.count({ where: { ...baseWhere, status: 'APPROVED' } }),
        prisma.purchaseIndent.count({ where: { ...baseWhere, status: 'ISSUED' } }),
        prisma.purchaseIndent.count({ where: { ...baseWhere, status: 'PARTIALLY_RECEIVED' } }),
        prisma.purchaseIndent.count({ where: { ...baseWhere, status: 'RECEIVED' } }),
        prisma.purchaseIndent.count({ where: { ...baseWhere, status: 'REJECTED_WITHDRAWN' } }),
      ]);

    const paging = optionalPaging(searchParams);
    const [indents, pagedTotal] = await Promise.all([prisma.purchaseIndent.findMany({
      where,
      ...(paging ? { skip: paging.skip, take: paging.take } : {}),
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
      orderBy,
    }),
      paging ? prisma.purchaseIndent.count({ where }) : Promise.resolve(0),
    ]);

    const data = indents.map((ind) => {
      const linkedPo = ind.purchaseOrders[0] || null;
      return {
        id: ind.id,
        indentNumber: ind.indentNumber,
        indent_number: ind.indentNumber,
        site_id: ind.siteId,
        site_name: ind.site?.name || null,
        site_code: ind.site?.code || null,
        is_global_site: Boolean(ind.site?.isGlobal),
        indentType: ind.indentType,
        indent_type: ind.indentType,
        startDate: ind.startDate,
        start_date: ind.startDate,
        endDate: ind.endDate,
        end_date: ind.endDate,
        expected_delivery_date: ind.endDate || ind.requiredDate,
        expectedDeliveryDate: ind.endDate || ind.requiredDate,
        department: ind.department,
        requiredBy: ind.requiredBy || ind.requiredDate,
        required_by: ind.requiredBy || ind.requiredDate,
        requestedBy: ind.requestedBy,
        requested_by: ind.requestedBy,
        approvedBy: ind.approvedBy,
        approved_by: ind.approvedBy,
        salesOrder: ind.salesOrder,
        sales_order: ind.salesOrder,
        status: ind.status,
        remarks: ind.remarks || ind.notes,
        notes: ind.notes || ind.remarks,
        linked_po_id: linkedPo?.id || null,
        linked_po_number: linkedPo?.poNumber || null,
        items_count: ind.items.length,
        items: ind.items.map((it: any) => {
          const invList = it.item?.liveInventories || [];
          const totalStock = invList.reduce(
            (sum: number, inv: any) => sum + (inv.currentStock || 0),
            0
          );
          const indentSiteStock = ind.siteId
            ? invList
                .filter((inv: any) => inv.warehouse?.siteId === ind.siteId)
                .reduce((sum: number, inv: any) => sum + (inv.currentStock || 0), 0)
            : totalStock;

          // Site-wise breakdown for global oversight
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
        created_at: ind.createdAt,
      };
    });

    return NextResponse.json({
      data,
      ...(paging ? { meta: pagingMeta(paging, pagedTotal) } : {}),
      status_counts: {
        all: allCount,
        for_approval: forApprovalCount,
        approved: approvedCount,
        issued: issuedCount,
        partially_received: partialCount,
        received: receivedCount,
        rejected_withdrawn: rejectedCount,
      },
    });
  } catch (error: any) {
    console.error('Error in GET /api/v1/purchase-indents:', error);
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper', 'Supervisor', 'Engineer', 'Maintenance']);
    if (denied) return denied;
    const body = await request.json();
    const {
      site_id,
      indent_type,
      start_date,
      end_date,
      expected_delivery_date,
      department,
      remarks,
      sales_order,
      requested_by,
      approved_by,
      items = [],
    } = body;

    const resolvedEndDate = expected_delivery_date || end_date;

    if (!site_id) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Site selection is required' } },
        { status: 400 }
      );
    }

    if (!indent_type || !indent_type.trim()) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Indent type is required' } },
        { status: 400 }
      );
    }

    if (!start_date) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Start date is required' } },
        { status: 400 }
      );
    }

    if (!resolvedEndDate) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Expected delivery date is required' } },
        { status: 400 }
      );
    }

    if (new Date(resolvedEndDate) < new Date(start_date)) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Expected delivery date cannot be earlier than start date' } },
        { status: 400 }
      );
    }

    if (!department || !department.trim()) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Department is required' } },
        { status: 400 }
      );
    }

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'At least one item line is required' } },
        { status: 400 }
      );
    }

    for (let i = 0; i < items.length; i++) {
      const itm = items[i];
      if (!itm.item_code) {
        return NextResponse.json(
          { error: { code: 'VALIDATION_ERROR', message: `Item code is required on line ${i + 1}` } },
          { status: 400 }
        );
      }
      const qPrim = Number(itm.qty_primary) || 0;
      const qAlt = Number(itm.qty_alt) || 0;
      if (qPrim <= 0 && qAlt <= 0) {
        return NextResponse.json(
          { error: { code: 'VALIDATION_ERROR', message: `Valid positive quantity is required for item ${itm.item_code}` } },
          { status: 400 }
        );
      }
    }

    const count = await prisma.purchaseIndent.count();
    const indentNumber = `IND-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;

    const deliveryDateObj = new Date(resolvedEndDate);
    const indent = await prisma.purchaseIndent.create({
      data: {
        indentNumber,
        siteId: site_id || null,
        indentType: indent_type,
        startDate: new Date(start_date),
        endDate: deliveryDateObj,
        requiredDate: deliveryDateObj,
        requiredBy: deliveryDateObj,
        department: department || null,
        remarks: remarks || null,
        salesOrder: sales_order || null,
        requestedBy: requested_by || '',
        approvedBy: approved_by || null,
        status: 'FOR_APPROVAL',
        items: {
          create: items
            .filter((item: any) => item.item_code || item.item_name)
            .map((item: any) => ({
              itemId: item.item_id || null,
              itemCode: item.item_code || 'MISC',
              itemName: item.item_name || 'Standard Item',
              qtyAlt: Number(item.qty_alt) || 0,
              qtyPrimary: Number(item.qty_primary) || 0,
              remarks: item.remarks || null,
            })),
        },
      },
      include: {
        items: true,
      },
    });

    const hqSite = await prisma.site.findFirst({
      where: { siteType: 'HQ', isDeleted: false },
      select: { id: true },
    }).catch(() => null);

    await emitNotification(prisma, {
      siteId: hqSite?.id ?? site_id ?? null,
      type: 'PI_APPROVAL_REQUIRED',
      severity: 'INFO',
      title: `PI Approval Required: ${indent.indentNumber}`,
      message: `Purchase Indent ${indent.indentNumber} was raised and awaits HQ approval.`,
      docType: 'PURCHASE_INDENT',
      docId: indent.id,
      targetRole: 'HQ',
    });

    return NextResponse.json({ data: indent, success: true }, { status: 201 });
  } catch (error: any) {
    console.error('Error in POST /api/v1/purchase-indents:', error);
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

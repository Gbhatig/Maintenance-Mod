import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q');
    const status = searchParams.get('status');

    const where: any = { isDeleted: false };
    if (status && status !== 'ALL') {
      where.status = status;
    }

    if (q) {
      where.OR = [
        { indentNumber: { contains: q } },
        { requestedBy: { contains: q } },
        { department: { contains: q } },
        { salesOrder: { contains: q } },
        { indentType: { contains: q } },
      ];
    }

    const [allCount, forApprovalCount, approvedCount, issuedCount, partialCount, receivedCount, rejectedCount] =
      await Promise.all([
        prisma.purchaseIndent.count({ where: { isDeleted: false } }),
        prisma.purchaseIndent.count({ where: { isDeleted: false, status: 'FOR_APPROVAL' } }),
        prisma.purchaseIndent.count({ where: { isDeleted: false, status: 'APPROVED' } }),
        prisma.purchaseIndent.count({ where: { isDeleted: false, status: 'ISSUED' } }),
        prisma.purchaseIndent.count({ where: { isDeleted: false, status: 'PARTIALLY_RECEIVED' } }),
        prisma.purchaseIndent.count({ where: { isDeleted: false, status: 'RECEIVED' } }),
        prisma.purchaseIndent.count({ where: { isDeleted: false, status: 'REJECTED_WITHDRAWN' } }),
      ]);

    const indents = await prisma.purchaseIndent.findMany({
      where,
      include: {
        items: true,
        purchaseOrders: {
          select: {
            id: true,
            poNumber: true,
            status: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const data = indents.map((ind) => {
      const linkedPo = ind.purchaseOrders[0] || null;
      return {
        id: ind.id,
        indentNumber: ind.indentNumber,
        indent_number: ind.indentNumber,
        indentType: ind.indentType,
        indent_type: ind.indentType,
        startDate: ind.startDate,
        start_date: ind.startDate,
        endDate: ind.endDate,
        end_date: ind.endDate,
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
        items: ind.items.map((it) => ({
          id: it.id,
          itemId: it.itemId,
          item_id: it.itemId,
          itemCode: it.itemCode,
          item_code: it.itemCode,
          itemName: it.itemName,
          item_name: it.itemName,
          qtyAlt: it.qtyAlt,
          qty_alt: it.qtyAlt,
          qtyPrimary: it.qtyPrimary,
          qty_primary: it.qtyPrimary,
          remarks: it.remarks,
        })),
        created_at: ind.createdAt,
      };
    });

    return NextResponse.json({
      data,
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
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      indent_type = 'Make to Stock',
      start_date = new Date().toISOString(),
      end_date,
      department = 'Production',
      remarks,
      sales_order,
      requested_by = 'Saurav Khari',
      approved_by = 'Gaurav Bhati',
      items = [],
    } = body;

    const count = await prisma.purchaseIndent.count();
    const indentNumber = `IND-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;

    const indent = await prisma.purchaseIndent.create({
      data: {
        indentNumber,
        indentType: indent_type,
        startDate: new Date(start_date),
        endDate: end_date ? new Date(end_date) : null,
        department,
        remarks: remarks || null,
        salesOrder: sales_order || null,
        requestedBy: requested_by,
        approvedBy: approved_by,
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

    return NextResponse.json({ data: indent, success: true }, { status: 201 });
  } catch (error: any) {
    console.error('Error in POST /api/v1/purchase-indents:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const indent = await prisma.purchaseIndent.findUnique({
      where: { id },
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
        indentType: indent.indentType,
        indent_type: indent.indentType,
        startDate: indent.startDate,
        start_date: indent.startDate,
        endDate: indent.endDate,
        end_date: indent.endDate,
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
        items: indent.items.map((it) => ({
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
  { params }: { params: { id: string } }
) {
  try {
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
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const body = await request.json();
    const { status, approved_by, requested_by, remarks } = body;

    const indent = await prisma.purchaseIndent.findUnique({
      where: { id },
    });

    if (!indent || indent.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Purchase Indent not found' } },
        { status: 404 }
      );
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
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

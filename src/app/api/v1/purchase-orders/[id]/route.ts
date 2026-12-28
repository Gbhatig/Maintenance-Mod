import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { authEnforced } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';
import { actorName } from '@/lib/request-user';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        vendor: true,
        site: true,
        linkedIndent: true,
        items: {
          include: { item: true },
        },
        receiptSchedules: {
          include: { warehouse: true },
        },
      },
    });

    if (!po || po.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Purchase Order not found' } },
        { status: 404 }
      );
    }

    return NextResponse.json({ data: po });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const body = await request.json();
    const {
      expected_delivery_date,
      payment_terms,
      delivery_terms,
      notes,
      items,
      discount = 0,
    } = body;

    const existing = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!existing || existing.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Purchase Order not found' } },
        { status: 404 }
      );
    }

    // Once approved, the amounts are fixed: otherwise an edit could bypass the approval.
    if (authEnforced() && existing.status !== 'DRAFT' && (Array.isArray(items) || body.discount !== undefined)) {
      return NextResponse.json(
        { error: { code: 'ALREADY_APPROVED', message: 'This order is already approved, so its items and prices cannot be changed.' } },
        { status: 409 }
      );
    }

    // If items are being updated
    let updatedItemValue: any = existing.itemValue;
    let updatedTaxValue: any = existing.taxValue;
    let updatedPoTotal: any = existing.poTotal;

    if (Array.isArray(items) && items.length > 0) {
      // Recompute totals
      let computedItemValue = 0;
      let computedTaxValue = 0;

      await prisma.purchaseOrderItem.deleteMany({
        where: { purchaseOrderId: id },
      });

      const formattedItems = items.map((line: any) => {
        const qty = parseFloat(line.quantity || line.ordered_quantity || 1);
        const price = parseFloat(line.unit_price || line.rate || 0);
        const discPct = parseFloat(line.discount_percent || 0);
        const gst = parseFloat(line.gst_rate || 18);

        const baseAmount = qty * price;
        const lineDisc = baseAmount * (discPct / 100);
        const taxableAmount = Math.max(0, baseAmount - lineDisc);
        const taxAmount = taxableAmount * (gst / 100);
        const lineTotal = taxableAmount + taxAmount;

        computedItemValue += taxableAmount;
        computedTaxValue += taxAmount;

        return {
          purchaseOrderId: id,
          itemId: line.item_id || null,
          itemCode: line.item_code || 'ITM',
          itemName: line.item_name || 'Item',
          description: line.description || null,
          unit: line.unit || 'Pcs',
          orderedQuantity: qty,
          receivedQuantity: parseFloat(line.received_quantity || 0),
          unitPrice: price,
          discountPercent: discPct,
          gstRate: gst,
          taxAmount: Math.round(taxAmount * 100) / 100,
          lineTotal: Math.round(lineTotal * 100) / 100,
        };
      });

      await prisma.purchaseOrderItem.createMany({
        data: formattedItems,
      });

      const orderDiscount = parseFloat(discount) || 0;
      updatedItemValue = Math.round(computedItemValue * 100) / 100;
      updatedTaxValue = Math.round(computedTaxValue * 100) / 100;
      updatedPoTotal = Math.round(Math.max(0, computedItemValue - orderDiscount + computedTaxValue) * 100) / 100;
    }

    const updated = await prisma.purchaseOrder.update({
      where: { id },
      data: {
        expectedDeliveryDate: expected_delivery_date ? new Date(expected_delivery_date) : undefined,
        paymentTerms: payment_terms !== undefined ? payment_terms : undefined,
        deliveryTerms: delivery_terms !== undefined ? delivery_terms : undefined,
        notes: notes !== undefined ? notes : undefined,
        discount: discount !== undefined ? parseFloat(discount) : undefined,
        itemValue: updatedItemValue,
        taxValue: updatedTaxValue,
        poTotal: updatedPoTotal,
        netValue: updatedPoTotal,
        updatedBy: actorName(request, body.updated_by || body.created_by),
      },
      include: {
        vendor: true,
        items: true,
      },
    });

    return NextResponse.json(updated);
  } catch (error: any) {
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
    await prisma.purchaseOrder.update({
      where: { id },
      data: { isDeleted: true },
    });

    return new NextResponse(null, { status: 204 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export { PUT as PATCH };

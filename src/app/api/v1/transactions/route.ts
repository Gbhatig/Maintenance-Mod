import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const direction = searchParams.get('direction'); // INWARD | OUTWARD | ALL
    const warehouseId = searchParams.get('warehouse_id');
    const siteId = searchParams.get('site_id');
    const status = searchParams.get('status');
    const q = searchParams.get('q');

    const where: any = {};

    if (direction && direction !== 'ALL') {
      where.direction = direction;
    }

    if (status && status !== 'ALL') {
      where.status = status;
    }

    if (warehouseId && warehouseId !== 'ALL') {
      where.OR = [
        { destWarehouseId: warehouseId },
        { srcWarehouseId: warehouseId },
      ];
    } else if (siteId && siteId !== 'ALL') {
      where.OR = [
        { destWarehouse: { siteId } },
        { srcWarehouse: { siteId } },
      ];
    }

    if (q && q.trim()) {
      where.OR = [
        ...(where.OR || []),
        { grnNo: { contains: q.trim() } },
        { partnerName: { contains: q.trim() } },
        { salesOrder: { contains: q.trim() } },
        { truckNumber: { contains: q.trim() } },
        { invoiceNumber: { contains: q.trim() } },
      ];
    }

    const txns = await prisma.inventoryTransaction.findMany({
      where,
      include: {
        item: true,
        destWarehouse: { include: { site: true } },
        srcWarehouse: { include: { site: true } },
        purchaseOrder: true,
      },
      orderBy: { txnDate: 'desc' },
    });

    const data = txns.map((t) => ({
      id: t.id,
      direction: t.direction,
      grn_no: t.grnNo,
      mrn_type: t.mrnType,
      partner_name: t.partnerName,
      po_id: t.poId,
      po_number: t.purchaseOrder?.poNumber || null,
      sales_order: t.salesOrder,
      dest_warehouse_id: t.destWarehouseId,
      dest_warehouse_name: t.destWarehouse?.name || null,
      src_warehouse_id: t.srcWarehouseId,
      src_warehouse_name: t.srcWarehouse?.name || null,
      item_id: t.itemId,
      item_code: t.item?.itemCode || null,
      item_name: t.item?.name || null,
      qty: t.qty,
      unit: t.unit,
      inspected_by: t.inspectedBy,
      truck_number: t.truckNumber,
      invoice_number: t.invoiceNumber,
      status: t.status,
      txn_date: t.txnDate,
      created_at: t.createdAt,
    }));

    return NextResponse.json({ data, count: data.length });
  } catch (error: any) {
    console.error('Error in GET /api/v1/transactions:', error);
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
      direction = 'INWARD',
      grn_no,
      mrn_type = 'STANDARD',
      partner_name,
      po_id,
      sales_order,
      dest_warehouse_id,
      src_warehouse_id,
      item_id,
      qty = 0,
      unit = 'Pcs',
      inspected_by,
      truck_number,
      invoice_number,
      status = 'PENDING',
      txn_date = new Date().toISOString(),
    } = body;

    const autoGrn =
      grn_no ||
      `${direction === 'INWARD' ? 'GRN' : 'MRN'}-${Date.now().toString().slice(-6)}`;

    const txn = await prisma.inventoryTransaction.create({
      data: {
        direction,
        grnNo: autoGrn,
        mrnType: mrn_type,
        partnerName: partner_name,
        poId: po_id || null,
        salesOrder: sales_order || null,
        destWarehouseId: dest_warehouse_id || null,
        srcWarehouseId: src_warehouse_id || null,
        itemId: item_id || null,
        qty: Number(qty),
        unit,
        inspectedBy: inspected_by || null,
        truckNumber: truck_number || null,
        invoiceNumber: invoice_number || null,
        status,
        txnDate: new Date(txn_date),
      },
      include: {
        item: true,
        destWarehouse: true,
        srcWarehouse: true,
      },
    });

    return NextResponse.json({ data: txn, success: true });
  } catch (error: any) {
    console.error('Error in POST /api/v1/transactions:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

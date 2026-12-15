import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, actorName } from '@/lib/request-user';
import { emitNotification } from '@/lib/notification-service';

async function createSiteInwardAndNotify(
  outwardTxns: Array<{
    id: string;
    grnNo: string | null;
    itemId: string | null;
    qty: number;
    unit: string;
    inspectedBy: string | null;
    truckNumber: string | null;
    invoiceNumber: string | null;
    txnDate: Date;
    item?: { name?: string | null; itemCode?: string | null } | null;
  }>,
  srcWarehouseId: string,
  destWarehouseId: string
) {
  try {
    if (!destWarehouseId || outwardTxns.length === 0) return;
    const [destWh, srcWh] = await Promise.all([
      prisma.warehouse.findUnique({ where: { id: destWarehouseId }, include: { site: true } }),
      prisma.warehouse.findUnique({ where: { id: srcWarehouseId }, include: { site: true } }),
    ]);
    if (!destWh) return;

    const srcLabel = srcWh ? `${srcWh.name}${srcWh.site?.name ? ` (${srcWh.site.name})` : ''}` : 'Central Warehouse';

    for (const outTxn of outwardTxns) {
      if (!outTxn.itemId) continue;
      const inwardGrnNo = outTxn.grnNo
        ? `GRN-${outTxn.grnNo.replace(/^MRN-/, '')}`
        : `GRN-${Date.now().toString().slice(-6)}`;

      const inwardTxn = await prisma.inventoryTransaction.create({
        data: {
          direction: 'INWARD',
          grnNo: inwardGrnNo,
          mrnType: 'CENTRAL_TRANSFER',
          partnerName: srcLabel,
          salesOrder: outTxn.grnNo || null,
          destWarehouseId,
          srcWarehouseId,
          itemId: outTxn.itemId,
          qty: outTxn.qty,
          unit: outTxn.unit || 'Pcs',
          inspectedBy: outTxn.inspectedBy || null,
          truckNumber: outTxn.truckNumber || null,
          invoiceNumber: outTxn.invoiceNumber || null,
          status: 'PENDING',
          txnDate: outTxn.txnDate || new Date(),
        },
      });

      const itemDesc = outTxn.item?.itemCode
        ? `${outTxn.item.itemCode} (${outTxn.item?.name || 'Item'})`
        : outTxn.item?.name || 'Material';

      await emitNotification(prisma, {
        siteId: destWh.siteId,
        type: 'SITE_INWARD_TRANSFER',
        severity: 'INFO',
        title: `Incoming Material from ${srcWh?.name || 'Central Store'}`,
        message: `${srcLabel} issued ${outTxn.qty} ${outTxn.unit || 'Pcs'} of ${itemDesc} (${outTxn.grnNo || inwardGrnNo}) to ${destWh.name}. Open Inward Receipts (GRN) to approve into site stock.`,
        docType: 'INVENTORY_TRANSACTION',
        docId: inwardTxn.id,
      });
    }
  } catch (err) {
    console.error('Error creating site inward transfer / notification:', err);
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const direction = searchParams.get('direction'); // INWARD | OUTWARD | ALL
    const warehouseId = searchParams.get('warehouse_id');
    const siteId = searchParams.get('site_id');
    const status = searchParams.get('status');
    const q = searchParams.get('q');

    const andConditions: any[] = [];

    if (direction && direction !== 'ALL') {
      andConditions.push({ direction });
    }

    if (status && status !== 'ALL') {
      andConditions.push({ status });
    }

    if (siteId && siteId !== 'ALL') {
      andConditions.push({
        OR: [
          { destWarehouse: { siteId } },
          { srcWarehouse: { siteId } },
        ],
      });
    }

    if (warehouseId && warehouseId !== 'ALL') {
      const whIds = warehouseId.split(',').map((s) => s.trim()).filter(Boolean);
      if (whIds.length === 1) {
        andConditions.push({
          OR: [
            { destWarehouseId: whIds[0] },
            { srcWarehouseId: whIds[0] },
          ],
        });
      } else if (whIds.length > 1) {
        andConditions.push({
          OR: [
            { destWarehouseId: { in: whIds } },
            { srcWarehouseId: { in: whIds } },
          ],
        });
      }
    }

    if (q && q.trim()) {
      andConditions.push({
        OR: [
          { grnNo: { contains: q.trim() } },
          { partnerName: { contains: q.trim() } },
          { salesOrder: { contains: q.trim() } },
          { truckNumber: { contains: q.trim() } },
          { invoiceNumber: { contains: q.trim() } },
        ],
      });
    }

    const where: any = andConditions.length > 0 ? { AND: andConditions } : {};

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

    const iqcMap = new Map<string, { delivered_qty: number; accepted_qty: number; rejected_qty: number }>();
    if (txns.length > 0 && typeof (prisma as any).$queryRaw === 'function') {
      try {
        const iqcRows: Array<{
          transaction_id: string;
          delivered_qty: number | bigint;
          accepted_qty: number | bigint;
          rejected_qty: number | bigint;
        }> = await (prisma as any).$queryRaw`
          SELECT transaction_id, delivered_qty, accepted_qty, rejected_qty
          FROM iqc_inspections
          ORDER BY created_at ASC
        `;
        for (const r of iqcRows) {
          iqcMap.set(r.transaction_id, {
            delivered_qty: Number(r.delivered_qty ?? 0),
            accepted_qty: Number(r.accepted_qty ?? 0),
            rejected_qty: Number(r.rejected_qty ?? 0),
          });
        }
      } catch {
        // Ignore if table not present in test mocks
      }
    }

    const data = txns.map((t) => {
      const iqc = iqcMap.get(t.id);
      return {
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
        delivered_qty: iqc ? iqc.delivered_qty : t.qty,
        approved_qty: iqc ? iqc.accepted_qty : t.status === 'IQC_PENDING' ? null : t.qty,
        rejected_qty: iqc ? iqc.rejected_qty : t.status === 'IQC_PENDING' ? null : 0,
        unit: t.unit,
        inspected_by: t.inspectedBy,
        truck_number: t.truckNumber,
        invoice_number: t.invoiceNumber,
        status: t.status,
        txn_date: t.txnDate,
        created_at: t.createdAt,
      };
    });

    return NextResponse.json({ data, count: data.length });
  } catch (error: any) {
    console.error('Error in GET /api/v1/transactions:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

// Helper to update Purchase Order and Line Items status upon Inward receiving
async function syncPurchaseOrderOnInwardReceipt(
  poId: string,
  receipts: Array<{ itemId: string; qty: number }>,
  receivedBy: string = 'system'
) {
  try {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: poId },
      include: { items: true },
    });

    if (!po || po.isDeleted) return;

    // Update receivedQuantity for matching PO line items
    for (const receipt of receipts) {
      const matchLine = po.items.find(
        (i) => i.itemId === receipt.itemId || i.id === receipt.itemId
      );
      if (matchLine) {
        const updatedQty = matchLine.receivedQuantity + receipt.qty;
        await prisma.purchaseOrderItem.update({
          where: { id: matchLine.id },
          data: {
            receivedQuantity: Math.max(0, updatedQty),
          },
        });
      }
    }

    // Refetch items to evaluate total fulfillment
    const updatedItems = await prisma.purchaseOrderItem.findMany({
      where: { purchaseOrderId: poId },
    });

    const totalOrdered = updatedItems.reduce((acc, i) => acc + (i.orderedQuantity || 0), 0);
    const totalReceived = updatedItems.reduce((acc, i) => acc + (i.receivedQuantity || 0), 0);

    let newStatus = po.status;
    if (totalReceived >= totalOrdered && totalOrdered > 0) {
      newStatus = 'RECEIVED';
    } else if (totalReceived > 0) {
      newStatus = 'PARTIALLY_RECEIVED';
    } else {
      newStatus = 'RECEIVED'; // User specified: after creating inward request against PO, mark as complete/received
    }

    await prisma.purchaseOrder.update({
      where: { id: poId },
      data: {
        status: newStatus,
        updatedBy: receivedBy,
      },
    });
  } catch (err) {
    console.error(`Error updating PO ${poId} status on Inward:`, err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper']);
    if (denied) return denied;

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
      truck_number,
      invoice_number,
      status: rawStatus,
      txn_date = new Date().toISOString(),
    } = body;
    const status = rawStatus ?? (direction === 'INWARD' ? 'IQC_PENDING' : 'PENDING');
    const inspected_by = actorName(request, body.inspected_by);

    if (direction === 'INWARD' && dest_warehouse_id) {
      const whRows: Array<{ id: string; org_role: string; is_stock_holding: boolean | number; site_type: string | null }> =
        await prisma.$queryRaw`
          SELECT w.id, w.org_role, w.is_stock_holding, s.site_type
          FROM warehouses w
          LEFT JOIN sites s ON s.id = w.site_id
          WHERE w.id = ${dest_warehouse_id}
          LIMIT 1
        `;
      const targetWh = whRows[0];
      if (targetWh && (targetWh.org_role === 'HQ' || !targetWh.is_stock_holding || targetWh.site_type === 'HQ')) {
        return NextResponse.json(
          { error: { code: 'FORBIDDEN_WAREHOUSE', message: 'HQ has no physical warehouse and cannot receive stock.' } },
          { status: 403 }
        );
      }
      if (po_id && targetWh) {
        const centralCountRows: Array<{ cnt: bigint | number }> = await prisma.$queryRaw`
          SELECT COUNT(*) as cnt
          FROM warehouses w
          LEFT JOIN sites s ON s.id = w.site_id
          WHERE w.is_deleted = false AND (w.org_role = 'CENTRAL' OR s.site_type = 'CENTRAL')
        `;
        const centralCount = Number(centralCountRows[0]?.cnt ?? 0);
        const isCentralWh = targetWh.org_role === 'CENTRAL' || targetWh.site_type === 'CENTRAL';
        if (centralCount > 0 && !isCentralWh) {
          return NextResponse.json(
            { error: { code: 'CENTRAL_RECEIPT_ONLY', message: 'All vendor inward receipts must be received at the Central Warehouse.' } },
            { status: 403 }
          );
        }
      }
    }

    // If items array provided (e.g. multi-line Outward Dispatch Request)
    if (Array.isArray(body.items) && body.items.length > 0) {
      if (!partner_name || !partner_name.trim()) {
        return NextResponse.json(
          { error: { message: 'Customer / Partner name is required' } },
          { status: 400 }
        );
      }

      if (direction === 'OUTWARD' && !src_warehouse_id) {
        return NextResponse.json(
          { error: { message: 'Source warehouse is required for Outward dispatch' } },
          { status: 400 }
        );
      }

      const validItems = body.items.filter(
        (it: any) => (it.item_id || it.itemId) && parseFloat(it.qty) > 0
      );

      if (validItems.length === 0) {
        return NextResponse.json(
          { error: { message: 'At least one line item with valid quantity is required' } },
          { status: 400 }
        );
      }

      const baseGrn =
        grn_no ||
        `${direction === 'INWARD' ? 'GRN' : 'MRN'}-${Date.now().toString().slice(-6)}`;

      const createdTxns = await prisma.$transaction(
        validItems.map((it: any, idx: number) => {
          const itemGrn = validItems.length > 1 ? `${baseGrn}-${idx + 1}` : baseGrn;
          return prisma.inventoryTransaction.create({
            data: {
              direction,
              grnNo: itemGrn,
              mrnType: mrn_type,
              partnerName: partner_name.trim(),
              poId: po_id || null,
              salesOrder: sales_order || null,
              destWarehouseId: dest_warehouse_id || null,
              srcWarehouseId: src_warehouse_id || null,
              itemId: it.item_id || it.itemId,
              qty: parseFloat(it.qty),
              unit: it.unit || 'Pcs',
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
        })
      );

      // If Inward against a Purchase Order, update PO and line items to received/complete
      if (direction === 'INWARD' && po_id) {
        await syncPurchaseOrderOnInwardReceipt(
          po_id,
          validItems.map((it: any) => ({
            itemId: it.item_id || it.itemId,
            qty: parseFloat(it.qty),
          })),
          inspected_by
        );
      }

      // If Outward to a destination site warehouse, create site Inward GRN & notify that site
      if (direction === 'OUTWARD' && dest_warehouse_id && src_warehouse_id) {
        await createSiteInwardAndNotify(createdTxns, src_warehouse_id, dest_warehouse_id);
      }

      return NextResponse.json({ data: createdTxns, count: createdTxns.length, success: true });
    }

    // Single item creation (default legacy flow)
    if (!partner_name || !partner_name.trim()) {
      return NextResponse.json(
        { error: { message: 'Partner name is required' } },
        { status: 400 }
      );
    }

    if (!item_id) {
      return NextResponse.json(
        { error: { message: 'Item selection is required' } },
        { status: 400 }
      );
    }

    if (direction === 'INWARD' && !dest_warehouse_id) {
      return NextResponse.json(
        { error: { message: 'Destination warehouse is required for Inward' } },
        { status: 400 }
      );
    }

    if (direction === 'OUTWARD' && !src_warehouse_id) {
      return NextResponse.json(
        { error: { message: 'Source warehouse is required for Outward' } },
        { status: 400 }
      );
    }

    const numericQty = parseFloat(qty);
    if (isNaN(numericQty) || numericQty <= 0) {
      return NextResponse.json(
        { error: { message: 'Quantity must be greater than 0' } },
        { status: 400 }
      );
    }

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

    // If Inward against a Purchase Order, update PO and line items to received/complete
    if (direction === 'INWARD' && po_id && item_id) {
      await syncPurchaseOrderOnInwardReceipt(
        po_id,
        [{ itemId: item_id, qty: Number(qty) }],
        inspected_by
      );
    }

    // If Outward to a destination site warehouse, create site Inward GRN & notify that site
    if (direction === 'OUTWARD' && dest_warehouse_id && src_warehouse_id) {
      await createSiteInwardAndNotify([txn], src_warehouse_id, dest_warehouse_id);
    }

    return NextResponse.json({ data: txn, success: true });
  } catch (error: any) {
    console.error('Error in POST /api/v1/transactions:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

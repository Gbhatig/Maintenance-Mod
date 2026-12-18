import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole, actorName } from '@/lib/request-user';
import { emitNotification } from '@/lib/notification-service';
import { extractRequestGroupNo } from '@/lib/transaction-groups';
import { VehicleLifeService } from '@/lib/vehicle-life-service';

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
        : autoDocNo('GRN');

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

async function syncVehicleMeterReadingIfNeeded(
  vehicle: { id: string } | null,
  meterReading: number | null,
  readingDatetime: Date,
  enteredBy: string | null,
  refNo: string
) {
  if (!vehicle || meterReading === null) return;
  try {
    await VehicleLifeService.submitMeterReading({
      vehicleId: vehicle.id,
      meterReading,
      readingDatetime,
      enteredBy: enteredBy || 'Storekeeper',
      notes: `Vehicle Outward Issue ${refNo}`,
    });
  } catch (meterErr) {
    console.error('Failed to sync vehicle meter reading on outward:', meterErr);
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
      let siteType: string = 'SUB_SITE';
      if (typeof (prisma as any).$queryRaw === 'function') {
        try {
          const siteRows: Array<{ site_type: string | null }> = await prisma.$queryRaw`
            SELECT site_type FROM sites WHERE id = ${siteId} LIMIT 1
          `;
          siteType = siteRows[0]?.site_type || 'SUB_SITE';
        } catch {
          siteType = 'SUB_SITE';
        }
      }

      if (siteType === 'HQ') {
        let centralIds: string[] = [];
        if (typeof (prisma as any).$queryRaw === 'function') {
          try {
            const centralWhRows: Array<{ id: string }> = await prisma.$queryRaw`
              SELECT w.id
              FROM warehouses w
              LEFT JOIN sites s ON s.id = w.site_id
              WHERE w.is_deleted = false AND (w.org_role = 'CENTRAL' OR s.site_type = 'CENTRAL')
            `;
            centralIds = centralWhRows.map((r) => r.id);
          } catch {
            centralIds = [];
          }
        }
        const idsFilter = centralIds.length > 0 ? centralIds : ['__NONE__'];
        if (direction === 'INWARD') {
          andConditions.push({ destWarehouseId: { in: idsFilter } });
        } else if (direction === 'OUTWARD') {
          andConditions.push({ srcWarehouseId: { in: idsFilter } });
        } else {
          andConditions.push({
            OR: [{ destWarehouseId: { in: idsFilter } }, { srcWarehouseId: { in: idsFilter } }],
          });
        }
      } else if (siteType === 'CENTRAL') {
        if (direction === 'INWARD') {
          andConditions.push({ destWarehouse: { siteId } });
        } else if (direction === 'OUTWARD') {
          andConditions.push({ srcWarehouse: { siteId } });
        } else {
          andConditions.push({
            OR: [{ destWarehouse: { siteId } }, { srcWarehouse: { siteId } }],
          });
        }
      } else {
        // Sub-sites: Inward from Central only, Outward site-specific only
        if (direction === 'INWARD') {
          andConditions.push({
            destWarehouse: { siteId },
            OR: [
              { mrnType: 'CENTRAL_TRANSFER' },
              { srcWarehouse: { orgRole: 'CENTRAL' } },
            ],
          });
        } else if (direction === 'OUTWARD') {
          andConditions.push({ srcWarehouse: { siteId } });
        } else {
          andConditions.push({
            OR: [{ destWarehouse: { siteId } }, { srcWarehouse: { siteId } }],
          });
        }
      }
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
      orderBy: [{ txnDate: 'desc' }, { createdAt: 'desc' }, { grnNo: 'asc' }],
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
        dest_warehouse_site_name: t.destWarehouse?.site?.name || null,
        dest_warehouse_org_role: t.destWarehouse?.orgRole || null,
        src_warehouse_id: t.srcWarehouseId,
        src_warehouse_name: t.srcWarehouse?.name || null,
        src_warehouse_site_name: t.srcWarehouse?.site?.name || null,
        src_warehouse_org_role: t.srcWarehouse?.orgRole || null,
        request_group_no: extractRequestGroupNo(t.grnNo),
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
    return apiErrorResponse(error);
  }
}

/**
 * Check a site's receipt against the approved Central dispatch it points to.
 * Receipts already booked for that dispatch (the automatic one included) count
 * towards the dispatched quantity, unless they were withdrawn or rejected.
 */
async function checkCentralDispatchReceipt(
  dispatch: { id: string; itemId: string | null; qty: number; destWarehouseId: string | null },
  receipt: { grnNo: string; srcWarehouseId: string; destWarehouseId: string; lines: Array<{ itemId: string; qty: number }> }
): Promise<NextResponse | null> {
  const refuse = (code: string, message: string) =>
    NextResponse.json({ error: { code, message } }, { status: 400 });

  if (dispatch.destWarehouseId && dispatch.destWarehouseId !== receipt.destWarehouseId) {
    return refuse('DISPATCH_MISMATCH', `Dispatch ${receipt.grnNo} was sent to a different warehouse.`);
  }
  const newQty = receipt.lines.reduce((sum, l) => sum + (Number.isFinite(l.qty) ? l.qty : 0), 0);
  if (receipt.lines.some((l) => dispatch.itemId && l.itemId !== dispatch.itemId)) {
    return refuse('DISPATCH_MISMATCH', `Dispatch ${receipt.grnNo} does not contain this item.`);
  }

  const earlier = await prisma.inventoryTransaction.findMany({
    where: {
      direction: 'INWARD',
      salesOrder: receipt.grnNo,
      srcWarehouseId: receipt.srcWarehouseId,
      ...(dispatch.itemId ? { itemId: dispatch.itemId } : {}),
    },
    select: { qty: true, status: true },
  });
  const alreadyBooked = earlier
    .filter((t) => !['WITHDRAWN', 'REJECTED', 'REJECTED_WITHDRAWN', 'CANCELLED'].includes(String(t.status)))
    .reduce((sum, t) => sum + Number(t.qty || 0), 0);
  const remaining = Number(dispatch.qty || 0) - alreadyBooked;
  if (newQty > remaining + RECEIPT_EPSILON) {
    return refuse(
      'RECEIPT_EXCEEDS_DISPATCH',
      remaining <= RECEIPT_EPSILON
        ? `Dispatch ${receipt.grnNo} has already been fully received (${alreadyBooked} of ${dispatch.qty}).`
        : `Cannot receive ${newQty}: only ${remaining} of dispatch ${receipt.grnNo} (${dispatch.qty} sent) is left to receive.`
    );
  }
  return null;
}

/** Small tolerance for rounding on decimal quantities. */
const RECEIPT_EPSILON = 1e-6;

/**
 * Refuse an inward receipt against a PO that is not approved (still DRAFT), is
 * cancelled, does not contain the item, or would take the item over the ordered qty.
 */
async function checkPurchaseOrderReceipt(
  poId: string,
  lines: Array<{ itemId: string; qty: number }>
): Promise<NextResponse | null> {
  const po = await prisma.purchaseOrder.findUnique({ where: { id: poId }, include: { items: true } });
  if (!po || po.isDeleted) {
    return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Purchase Order not found' } }, { status: 404 });
  }
  if (po.status === 'DRAFT' || po.status === 'CANCELLED') {
    return NextResponse.json(
      {
        error: {
          code: 'PO_NOT_OPEN',
          message: `Purchase Order ${po.poNumber} is ${po.status}. Goods can only be received against an approved PO.`,
        },
      },
      { status: 400 }
    );
  }
  const wanted = new Map<string, number>();
  for (const l of lines) wanted.set(l.itemId, (wanted.get(l.itemId) || 0) + l.qty);
  for (const [itemId, qty] of Array.from(wanted.entries())) {
    const line = po.items.find((i) => i.itemId === itemId || i.id === itemId);
    if (!line) {
      return NextResponse.json(
        { error: { code: 'ITEM_NOT_ON_PO', message: `This item is not on Purchase Order ${po.poNumber}.` } },
        { status: 400 }
      );
    }
    const remaining = (line.orderedQuantity || 0) - (line.receivedQuantity || 0);
    if (qty > remaining + RECEIPT_EPSILON) {
      return NextResponse.json(
        {
          error: {
            code: 'OVER_RECEIPT',
            message: `Cannot receive ${qty}: Purchase Order ${po.poNumber} has only ${Math.max(0, remaining)} left to receive for this item (ordered ${line.orderedQuantity}, already received ${line.receivedQuantity}).`,
          },
        },
        { status: 400 }
      );
    }
  }
  return null;
}

/**
 * Document number such as MRN-123456K3F9. The random suffix keeps two documents
 * created in the same millisecond from getting the same number (a site receipt is
 * linked to its Central dispatch by this number).
 */
function autoDocNo(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, '0');
  // No hyphen before the suffix: "-<n>" marks a line number (see lib/transaction-groups.ts).
  return `${prefix}-${Date.now().toString().slice(-6)}${rand}`;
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

    // Keep the originating indent in step with its PO.
    if (po.linkedIndentId && (newStatus === 'RECEIVED' || newStatus === 'PARTIALLY_RECEIVED')) {
      await prisma.purchaseIndent.updateMany({
        where: { id: po.linkedIndentId, status: { in: ['ISSUED', 'PARTIALLY_RECEIVED'] } },
        data: { status: newStatus },
      });
    }
  } catch (err) {
    console.error(`Error updating PO ${poId} status on Inward:`, err);
  }
}

async function approveRequisitionOnOutward(
  requisitionId: string | null | undefined,
  outwardRefNo: string,
  srcWarehouseId: string | null,
  destWarehouseId: string | null,
  dispatchedItems: Array<{ itemId: string | null; qty: number }> = []
) {
  if (!requisitionId) return;
  try {
    const reqTransfer = await prisma.stockTransfer.findUnique({
      where: { id: requisitionId },
      include: { lines: true },
    });
    if (!reqTransfer || !['PENDING', 'PARTIALLY_APPROVED'].includes(reqTransfer.status)) return;

    const dispatchedByItem = new Map<string, number>();
    for (const d of dispatchedItems) {
      if (!d.itemId) continue;
      const q = Number(d.qty) || 0;
      if (q > 0) {
        dispatchedByItem.set(d.itemId, (dispatchedByItem.get(d.itemId) || 0) + q);
      }
    }

    const lines = Array.isArray((reqTransfer as any).lines) ? (reqTransfer as any).lines : [];
    const rawFulfilledMap = new Map<string, number>();
    if (lines.length > 0 && typeof (prisma as any).$queryRawUnsafe === 'function') {
      try {
        const rawRows: Array<{ id: string; fulfilled_qty: any }> = await (prisma as any).$queryRawUnsafe(
          `SELECT id, fulfilled_qty FROM stock_transfer_lines WHERE transfer_id = ?`,
          requisitionId
        );
        for (const r of rawRows) {
          rawFulfilledMap.set(r.id, Number(r.fulfilled_qty ?? 0));
        }
      } catch {
        // Fallback to Prisma field
      }
    }

    let allLinesFulfilled = true;
    let anyFulfilled = false;

    if (lines.length > 0 && dispatchedByItem.size > 0) {
      for (const line of lines) {
        const reqQty = Number(line.qty) || 0;
        const prevFulfilled = rawFulfilledMap.has(line.id)
          ? rawFulfilledMap.get(line.id)!
          : Number(line.fulfilledQty ?? 0) || 0;
        const availToApply = dispatchedByItem.get(line.itemId) || 0;
        const remainingBefore = Math.max(0, reqQty - prevFulfilled);
        const applied = Math.min(remainingBefore, availToApply);
        const nextFulfilled = Math.round((prevFulfilled + applied) * 10000) / 10000;

        if (applied > 0) {
          dispatchedByItem.set(line.itemId, availToApply - applied);
          let updatedViaRaw = false;
          if (typeof (prisma as any).$executeRawUnsafe === 'function') {
            try {
              await (prisma as any).$executeRawUnsafe(
                `UPDATE stock_transfer_lines SET fulfilled_qty = ? WHERE id = ?`,
                nextFulfilled,
                line.id
              );
              updatedViaRaw = true;
            } catch {
              // Fallback to Prisma update
            }
          }
          if (!updatedViaRaw && (prisma as any).stockTransferLine?.update) {
            await (prisma as any).stockTransferLine.update({
              where: { id: line.id },
              data: { fulfilledQty: nextFulfilled },
            });
          }
        }

        if (nextFulfilled > 0) anyFulfilled = true;
        if (nextFulfilled < reqQty - 1e-6) allLinesFulfilled = false;
      }
    } else {
      anyFulfilled = true;
      allLinesFulfilled = true;
    }

    const nextStatus = allLinesFulfilled
      ? 'APPROVED'
      : anyFulfilled
      ? 'PARTIALLY_APPROVED'
      : reqTransfer.status;

    if (nextStatus !== reqTransfer.status) {
      await prisma.stockTransfer.update({
        where: { id: requisitionId },
        data: { status: nextStatus },
      });
    }

    if (nextStatus === 'APPROVED' && (prisma as any).notificationLog?.updateMany) {
      await (prisma as any).notificationLog.updateMany({
        where: { docType: 'MATERIAL_REQUISITION', docId: reqTransfer.id, isRead: false },
        data: { isRead: true },
      });
    }

    const effectiveDestId = destWarehouseId || reqTransfer.destWarehouseId;
    const effectiveSrcId = srcWarehouseId || reqTransfer.srcWarehouseId;
    const [destWh, srcWh] = await Promise.all([
      effectiveDestId
        ? prisma.warehouse.findUnique({ where: { id: effectiveDestId }, include: { site: true } })
        : Promise.resolve(null),
      effectiveSrcId
        ? prisma.warehouse.findUnique({ where: { id: effectiveSrcId }, include: { site: true } })
        : Promise.resolve(null),
    ]);

    if (destWh?.siteId) {
      const isPartial = nextStatus === 'PARTIALLY_APPROVED';
      await emitNotification(prisma, {
        siteId: destWh.siteId,
        type: 'MATERIAL_REQUISITION_APPROVED',
        severity: 'INFO',
        title: isPartial
          ? `Material Requisition Partially Approved (${reqTransfer.transferNo})`
          : `Material Requisition Approved (${reqTransfer.transferNo})`,
        message: isPartial
          ? `Your requisition ${reqTransfer.transferNo} has been partially approved by ${srcWh?.name || 'Central Warehouse'} (${outwardRefNo}). Remaining items remain open for further dispatch.`
          : `Your requisition ${reqTransfer.transferNo} has been approved by ${srcWh?.name || 'Central Warehouse'} and Outward Dispatch (${outwardRefNo}) has been initiated to ${destWh.name}.`,
        docType: 'STOCK_TRANSFER',
        docId: reqTransfer.id,
      });
    }
  } catch (err) {
    console.error(`Error approving linked requisition ${requisitionId}:`, err);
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
      vehicle_id,
      vehicle_meter_reading,
      person_issued,
      requisition_id,
      status: rawStatus,
      txn_date = new Date().toISOString(),
    } = body;
    // The server decides the starting status. Every inward note must pass the quality
    // check (IQC) before approval can add stock, so a client-sent status is ignored.
    void rawStatus;
    const status = direction === 'INWARD' ? 'IQC_PENDING' : 'PENDING';
    const inspected_by = actorName(request, person_issued || body.inspected_by);
    const parsedClientDate = txn_date ? new Date(txn_date) : new Date();
    // Outward request timestamps are always system-generated on the server
    const effectiveTxnDate =
      direction === 'OUTWARD' || Number.isNaN(parsedClientDate.getTime())
        ? new Date()
        : parsedClientDate;

    let resolvedPartnerName = partner_name;
    let resolvedMrnType = mrn_type;
    let resolvedDestWarehouseId = dest_warehouse_id || null;
    let resolvedInspectedBy = inspected_by || null;
    let resolvedTruckNumber = truck_number || null;
    let resolvedInvoiceNumber = invoice_number || null;
    let validatedVehicleForOutward: {
      id: string;
      vehicleNumber: string;
      currentMeterReading: number;
      meterUnit: string;
    } | null = null;
    let validatedMeterReading: number | null = null;

    if (direction === 'OUTWARD' && src_warehouse_id) {
      const srcWh = await prisma.warehouse.findUnique({
        where: { id: src_warehouse_id },
        include: { site: true },
      });

      if (!srcWh || srcWh.isDeleted) {
        return NextResponse.json(
          { error: { message: 'Source warehouse not found' } },
          { status: 404 }
        );
      }

      const srcSiteType = (srcWh.site as any)?.siteType || (srcWh.site?.isGlobal ? 'HQ' : 'SUB_SITE');
      const isCentralOrHqSrc =
        srcWh.orgRole === 'CENTRAL' ||
        srcWh.orgRole === 'HQ' ||
        srcSiteType === 'CENTRAL' ||
        srcSiteType === 'HQ';

      if (!isCentralOrHqSrc) {
        if (dest_warehouse_id) {
          return NextResponse.json(
            {
              error: {
                code: 'VEHICLE_OUTWARD_ONLY',
                message: 'Site warehouses can only issue outward stock against a site vehicle.',
              },
            },
            { status: 403 }
          );
        }

        if (!vehicle_id) {
          return NextResponse.json(
            { error: { message: 'Vehicle selection is required for site outward requests' } },
            { status: 400 }
          );
        }

        const vehicle = await prisma.vehicle.findUnique({ where: { id: vehicle_id } });
        if (!vehicle || vehicle.isDeleted) {
          return NextResponse.json(
            { error: { message: 'Selected vehicle not found' } },
            { status: 404 }
          );
        }

        if (srcWh.siteId && vehicle.siteId !== srcWh.siteId) {
          return NextResponse.json(
            {
              error: {
                code: 'SITE_VEHICLE_MISMATCH',
                message: 'Selected vehicle does not belong to this site.',
              },
            },
            { status: 403 }
          );
        }

        const personIssuedTrimmed = String(person_issued || body.inspected_by || '').trim();
        if (!personIssuedTrimmed) {
          return NextResponse.json(
            { error: { message: 'Person issued is required for vehicle outward requests' } },
            { status: 400 }
          );
        }

        const parsedMeter = Number(vehicle_meter_reading);
        if (
          vehicle_meter_reading === undefined ||
          vehicle_meter_reading === null ||
          vehicle_meter_reading === '' ||
          Number.isNaN(parsedMeter) ||
          parsedMeter < 0
        ) {
          return NextResponse.json(
            { error: { message: 'Valid vehicle meter reading is required' } },
            { status: 400 }
          );
        }

        if (parsedMeter < vehicle.currentMeterReading) {
          return NextResponse.json(
            {
              error: {
                message: `Vehicle meter reading (${parsedMeter}) cannot be lower than current reading (${vehicle.currentMeterReading} ${vehicle.meterUnit})`,
              },
            },
            { status: 400 }
          );
        }

        validatedVehicleForOutward = vehicle;
        validatedMeterReading = parsedMeter;
        resolvedPartnerName = vehicle.name
          ? `${vehicle.vehicleNumber} (${vehicle.name})`
          : vehicle.vehicleNumber;
        resolvedMrnType = 'VEHICLE_ISSUE';
        resolvedDestWarehouseId = null;
        resolvedInspectedBy = personIssuedTrimmed;
        resolvedTruckNumber = vehicle.vehicleNumber;
        resolvedInvoiceNumber = `Meter: ${parsedMeter} ${vehicle.meterUnit || 'HOURS'}`;
      }
    }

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
      if (targetWh) {
        const centralCountRows: Array<{ cnt: bigint | number }> = await prisma.$queryRaw`
          SELECT COUNT(*) as cnt
          FROM warehouses w
          LEFT JOIN sites s ON s.id = w.site_id
          WHERE w.is_deleted = false AND (w.org_role = 'CENTRAL' OR s.site_type = 'CENTRAL')
        `;
        const centralCount = Number(centralCountRows[0]?.cnt ?? 0);
        const isCentralWh = targetWh.org_role === 'CENTRAL' || targetWh.site_type === 'CENTRAL';
        if (centralCount > 0 && !isCentralWh) {
          let isValidCentralTransfer = false;
          if (mrn_type === 'CENTRAL_TRANSFER' && src_warehouse_id) {
            const srcWh = await prisma.warehouse.findUnique({
              where: { id: src_warehouse_id },
              include: { site: true },
            });
            const srcIsCentral = Boolean(
              srcWh &&
                !srcWh.isDeleted &&
                (srcWh.orgRole === 'CENTRAL' || (srcWh.site as any)?.siteType === 'CENTRAL')
            );
            if (srcIsCentral && sales_order) {
              const approvedDispatch = await prisma.inventoryTransaction.findFirst({
                where: {
                  direction: 'OUTWARD',
                  grnNo: String(sales_order),
                  srcWarehouseId: src_warehouse_id,
                  status: 'APPROVED',
                },
                select: { id: true, itemId: true, qty: true, destWarehouseId: true },
              });
              if (approvedDispatch) {
                // A site may only receive what Central actually sent: same item, same
                // destination, and in total no more than the dispatched quantity.
                const receiptError = await checkCentralDispatchReceipt(approvedDispatch, {
                  grnNo: String(sales_order),
                  srcWarehouseId: src_warehouse_id,
                  destWarehouseId: dest_warehouse_id,
                  lines:
                    Array.isArray(body.items) && body.items.length > 0
                      ? body.items.map((it: any) => ({ itemId: it.item_id || it.itemId, qty: parseFloat(it.qty) }))
                      : [{ itemId: item_id, qty: parseFloat(qty) }],
                });
                if (receiptError) return receiptError;
                isValidCentralTransfer = true;
              }
            }
          }
          if (!isValidCentralTransfer) {
            return NextResponse.json(
              {
                error: {
                  code: 'CENTRAL_RECEIPT_ONLY',
                  message:
                    'All vendor and direct inward receipts must be received at the Central Warehouse. Site warehouses receive inward stock only from an approved Central Warehouse dispatch.',
                },
              },
              { status: 403 }
            );
          }
        }
      }
    }

    // Receipts against a Purchase Order: PO must be approved and not over-received.
    if (direction === 'INWARD' && po_id) {
      const receiptLines: Array<{ itemId: string; qty: number }> =
        Array.isArray(body.items) && body.items.length > 0
          ? body.items
              .filter((it: any) => (it.item_id || it.itemId) && parseFloat(it.qty) > 0)
              .map((it: any) => ({ itemId: it.item_id || it.itemId, qty: parseFloat(it.qty) }))
          : item_id
            ? [{ itemId: item_id, qty: parseFloat(qty) }]
            : [];
      const poError = await checkPurchaseOrderReceipt(po_id, receiptLines);
      if (poError) return poError;
    }

    // If items array provided (e.g. multi-line Outward Dispatch Request)
    if (Array.isArray(body.items) && body.items.length > 0) {
      if (!resolvedPartnerName || !resolvedPartnerName.trim()) {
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
        autoDocNo(direction === 'INWARD' ? 'GRN' : 'MRN');

      const createdTxns = await prisma.$transaction(
        validItems.map((it: any, idx: number) => {
          const itemGrn = validItems.length > 1 ? `${baseGrn}-${idx + 1}` : baseGrn;
          return prisma.inventoryTransaction.create({
            data: {
              direction,
              grnNo: itemGrn,
              mrnType: resolvedMrnType,
              partnerName: resolvedPartnerName.trim(),
              poId: po_id || null,
              salesOrder: sales_order || null,
              destWarehouseId: resolvedDestWarehouseId,
              srcWarehouseId: src_warehouse_id || null,
              itemId: it.item_id || it.itemId,
              qty: parseFloat(it.qty),
              unit: it.unit || 'Pcs',
              inspectedBy: resolvedInspectedBy,
              truckNumber: resolvedTruckNumber,
              invoiceNumber: resolvedInvoiceNumber,
              status,
              txnDate: effectiveTxnDate,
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
      if (direction === 'OUTWARD' && resolvedDestWarehouseId && src_warehouse_id) {
        await createSiteInwardAndNotify(createdTxns, src_warehouse_id, resolvedDestWarehouseId);
      }

      if (direction === 'OUTWARD' && requisition_id) {
        await approveRequisitionOnOutward(
          requisition_id,
          baseGrn,
          src_warehouse_id || null,
          resolvedDestWarehouseId,
          createdTxns.map((t) => ({ itemId: t.itemId, qty: t.qty }))
        );
      }

      // If Outward against a site vehicle, sync vehicle meter reading log
      await syncVehicleMeterReadingIfNeeded(
        validatedVehicleForOutward,
        validatedMeterReading,
        effectiveTxnDate,
        resolvedInspectedBy,
        baseGrn
      );

      return NextResponse.json({ data: createdTxns, count: createdTxns.length, success: true });
    }

    // Single item creation (default legacy flow)
    if (!resolvedPartnerName || !resolvedPartnerName.trim()) {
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
      autoDocNo(direction === 'INWARD' ? 'GRN' : 'MRN');

    const txn = await prisma.inventoryTransaction.create({
      data: {
        direction,
        grnNo: autoGrn,
        mrnType: resolvedMrnType,
        partnerName: resolvedPartnerName,
        poId: po_id || null,
        salesOrder: sales_order || null,
        destWarehouseId: resolvedDestWarehouseId,
        srcWarehouseId: src_warehouse_id || null,
        itemId: item_id || null,
        qty: Number(qty),
        unit,
        inspectedBy: resolvedInspectedBy,
        truckNumber: resolvedTruckNumber,
        invoiceNumber: resolvedInvoiceNumber,
        status,
        txnDate: effectiveTxnDate,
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
    if (direction === 'OUTWARD' && resolvedDestWarehouseId && src_warehouse_id) {
      await createSiteInwardAndNotify([txn], src_warehouse_id, resolvedDestWarehouseId);
    }

    if (direction === 'OUTWARD' && requisition_id) {
      await approveRequisitionOnOutward(
        requisition_id,
        autoGrn,
        src_warehouse_id || null,
        resolvedDestWarehouseId,
        [{ itemId: txn.itemId, qty: txn.qty }]
      );
    }

    // If Outward against a site vehicle, sync vehicle meter reading log
    await syncVehicleMeterReadingIfNeeded(
      validatedVehicleForOutward,
      validatedMeterReading,
      effectiveTxnDate,
      resolvedInspectedBy,
      autoGrn
    );

    return NextResponse.json({ data: txn, success: true });
  } catch (error: any) {
    console.error('Error in POST /api/v1/transactions:', error);
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

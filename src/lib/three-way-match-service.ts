import { documentNumber, round4 } from './stock-service';
import { emitNotification } from './notification-service';
import { processApproval } from './approval-engine-service';

export class BillingError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status = 400) {
    super(message);
    this.name = 'BillingError';
    this.code = code;
    this.status = status;
  }
}

export interface CreateVendorBillInput {
  vendorInvoiceNo: string;
  siteId?: string | null;
  vendorId: string;
  poId?: string | null;
  billDate?: Date;
  dueDate?: Date | null;
  createdBy: string;
  lines: Array<{
    itemId: string;
    poItemId?: string | null;
    billedQty: number;
    unitPrice: number;
    taxRate?: number;
  }>;
}

export async function createVendorBill(tx: any, input: CreateVendorBillInput) {
  if (!input.vendorInvoiceNo?.trim() || !input.vendorId) {
    throw new BillingError('VALIDATION_ERROR', 'vendorInvoiceNo and vendorId are required');
  }
  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    throw new BillingError('VALIDATION_ERROR', 'At least one bill line is required');
  }

  let subtotal = 0;
  let taxAmount = 0;

  const lineData = input.lines.map((l) => {
    const qty = round4(Number(l.billedQty));
    const price = round4(Number(l.unitPrice));
    const taxRate = round4(Number(l.taxRate ?? 0));
    if (qty <= 0 || price < 0) {
      throw new BillingError('INVALID_LINE', 'billedQty must be > 0 and unitPrice >= 0');
    }
    const base = round4(qty * price);
    const tax = round4((base * taxRate) / 100);
    const total = round4(base + tax);
    subtotal = round4(subtotal + base);
    taxAmount = round4(taxAmount + tax);
    return {
      itemId: l.itemId,
      poItemId: l.poItemId ?? null,
      billedQty: qty,
      unitPrice: price,
      taxRate,
      lineTotal: total,
    };
  });

  const totalAmount = round4(subtotal + taxAmount);

  return tx.vendorBill.create({
    data: {
      billNo: documentNumber('BILL'),
      vendorInvoiceNo: input.vendorInvoiceNo.trim(),
      siteId: input.siteId ?? null,
      vendorId: input.vendorId,
      poId: input.poId ?? null,
      billDate: input.billDate ?? new Date(),
      dueDate: input.dueDate ?? null,
      subtotal,
      taxAmount,
      totalAmount,
      status: 'SUBMITTED',
      matchStatus: 'PENDING',
      createdBy: input.createdBy,
      lines: { create: lineData },
    },
    include: { lines: true, payments: true },
  });
}

export interface ThreeWayMatchOptions {
  billId: string;
  actor: string;
  actorRole?: string | null;
  priceTolerancePct?: number;
  forceApprove?: boolean;
  overrideReason?: string | null;
}

/**
 * Perform Three-Way Procurement Control:
 * Matches VendorBill lines against PurchaseOrderItem (ordered qty & unit price)
 * AND actual accepted/received GRN quantities (receivedQuantity).
 * Blocks payment authorization (status = MISMATCH) when qty or price exceeds
 * configured tolerance unless an authorized approver explicitly overrides it.
 */
export async function runThreeWayMatch(tx: any, opts: ThreeWayMatchOptions) {
  const bill = await tx.vendorBill.findUnique({
    where: { id: opts.billId },
    include: { lines: true },
  });
  if (!bill) {
    throw new BillingError('NOT_FOUND', 'Vendor bill not found', 404);
  }
  if (!bill.poId) {
    throw new BillingError('NO_PO_LINKED', 'Three-way matching requires a linked Purchase Order');
  }

  const po = await tx.purchaseOrder.findUnique({
    where: { id: bill.poId },
    include: { items: true },
  });
  if (!po) {
    throw new BillingError('PO_NOT_FOUND', 'Linked Purchase Order not found', 404);
  }

  const priceTol = opts.priceTolerancePct ?? 2; // 2% default tolerance
  const mismatches: string[] = [];

  for (const line of bill.lines) {
    const poItem =
      (line.poItemId && po.items.find((p: any) => p.id === line.poItemId)) ||
      po.items.find((p: any) => p.itemId === line.itemId);

    if (!poItem) {
      mismatches.push(`Item ${line.itemId} not found on PO ${po.poNumber}`);
      continue;
    }

    const receivedQty = round4(Number(poItem.receivedQuantity || 0));
    const orderedQty = round4(Number(poItem.orderedQuantity || 0));
    const poPrice = round4(Number(poItem.unitPrice || 0));

    if (line.billedQty > receivedQty + 0.0001) {
      mismatches.push(
        `Item ${poItem.itemCode}: billed qty (${line.billedQty}) exceeds GRN received qty (${receivedQty})`
      );
    }
    if (line.billedQty > orderedQty + 0.0001) {
      mismatches.push(
        `Item ${poItem.itemCode}: billed qty (${line.billedQty}) exceeds PO ordered qty (${orderedQty})`
      );
    }

    if (poPrice > 0) {
      const diffPct = ((line.unitPrice - poPrice) / poPrice) * 100;
      if (diffPct > priceTol) {
        mismatches.push(
          `Item ${poItem.itemCode}: billed price (${line.unitPrice}) exceeds PO price (${poPrice}) by ${diffPct.toFixed(2)}% (tol ${priceTol}%)`
        );
      }
    }
  }

  if (mismatches.length > 0 && !opts.forceApprove) {
    const reason = mismatches.join('; ');
    const updated = await tx.vendorBill.update({
      where: { id: bill.id },
      data: {
        status: 'MISMATCH',
        matchStatus: 'MISMATCH',
        mismatchReason: reason,
      },
      include: { lines: true, payments: true },
    });

    await emitNotification(tx, {
      siteId: bill.siteId ?? null,
      type: 'INVOICE_MISMATCH',
      severity: 'CRITICAL',
      title: `Three-Way Match Failed: ${bill.billNo}`,
      message: reason,
      docType: 'VENDOR_BILL',
      docId: bill.id,
      targetRole: 'HQ Finance',
    });

    return updated;
  }

  // Enforce separation of duties & approval rule before authorizing payment
  await processApproval(tx, {
    docType: 'VENDOR_BILL',
    docId: bill.id,
    docNo: bill.billNo,
    siteId: bill.siteId,
    amount: bill.totalAmount,
    requester: bill.createdBy,
    approver: opts.actor,
    approverRole: opts.actorRole,
    action: mismatches.length > 0 ? 'OVERRIDDEN' : 'APPROVED',
    remarks: opts.overrideReason || (mismatches.length > 0 ? mismatches.join('; ') : 'Three-way match passed'),
  });

  return tx.vendorBill.update({
    where: { id: bill.id },
    data: {
      status: 'PAYMENT_PENDING',
      matchStatus: mismatches.length > 0 ? 'OVERRIDDEN' : 'MATCHED',
      mismatchReason: mismatches.length > 0 ? mismatches.join('; ') : null,
      approvedBy: opts.actor,
      approvedAt: new Date(),
    },
    include: { lines: true, payments: true },
  });
}

export async function recordVendorPayment(
  tx: any,
  input: {
    billId: string;
    amount: number;
    paymentMode?: string;
    referenceNo?: string | null;
    paidBy: string;
    notes?: string | null;
  }
) {
  const bill = await tx.vendorBill.findUnique({ where: { id: input.billId } });
  if (!bill) {
    throw new BillingError('NOT_FOUND', 'Vendor bill not found', 404);
  }
  if (bill.status !== 'APPROVED' && bill.status !== 'PAYMENT_PENDING') {
    throw new BillingError(
      'PAYMENT_BLOCKED',
      `Payment blocked: bill status is '${bill.status}' (must pass three-way match / approval first)`,
      403
    );
  }

  const amount = round4(Number(input.amount));
  if (amount <= 0) {
    throw new BillingError('INVALID_AMOUNT', 'Payment amount must be greater than zero');
  }

  const newPaid = round4(Number(bill.paidAmount || 0) + amount);
  if (newPaid > round4(bill.totalAmount) + 0.01) {
    throw new BillingError('OVERPAYMENT', 'Payment exceeds remaining bill balance');
  }

  const payment = await tx.vendorPayment.create({
    data: {
      paymentNo: documentNumber('PAY'),
      vendorBillId: bill.id,
      vendorId: bill.vendorId,
      amount,
      paymentMode: input.paymentMode || 'NEFT',
      referenceNo: input.referenceNo ?? null,
      paidBy: input.paidBy,
      notes: input.notes ?? null,
    },
  });

  const nextStatus = newPaid >= round4(bill.totalAmount) - 0.01 ? 'PAID' : 'PAYMENT_PENDING';
  const updatedBill = await tx.vendorBill.update({
    where: { id: bill.id },
    data: {
      paidAmount: newPaid,
      status: nextStatus,
    },
    include: { lines: true, payments: true },
  });

  return { payment, bill: updatedBill };
}

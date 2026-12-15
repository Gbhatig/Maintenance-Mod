import './helpers/alias';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFakeDb } from './helpers/fake-db';
import { postMovement, reconcileStock, reverseMovement, StockError } from '../src/lib/stock-service';
import { createQualityInspection, completeQualityInspection } from '../src/lib/quality-inspection-service';
import { createVendorBill, runThreeWayMatch, recordVendorPayment, BillingError } from '../src/lib/three-way-match-service';
import { processApproval, ApprovalError } from '../src/lib/approval-engine-service';

test('1. HQ non-stock-holding warehouse cannot hold or modify physical stock', async () => {
  const { prisma } = createFakeDb();
  const tx: any = {
    ...prisma,
    warehouse: {
      findUnique: async ({ where }: any) =>
        where.id === 'wh-hq' ? { id: 'wh-hq', orgRole: 'HQ', isStockHolding: false } : null,
    },
  };

  await assert.rejects(
    () =>
      postMovement(tx, {
        itemId: 'item-1',
        warehouseId: 'wh-hq',
        stage: 'RM',
        qtyChange: 10,
        movementType: 'GRN',
        refType: 'INVENTORY_TRANSACTION',
        refId: 'tx-hq-1',
      }),
    (err: any) => err instanceof StockError && err.code === 'FORBIDDEN_WAREHOUSE' && err.status === 403
  );
});

test('2. Transaction reversal restores balance once and preserves original immutable ledger row', async () => {
  const { prisma, state } = createFakeDb();
  const { inventory } = await postMovement(prisma, {
    itemId: 'item-1',
    warehouseId: 'wh-central',
    stage: 'RM',
    qtyChange: 50,
    movementType: 'GRN',
    refType: 'INVENTORY_TRANSACTION',
    refId: 'grn-1',
    refNo: 'GRN-001',
  });
  assert.equal(inventory.currentStock, 50);
  const origLedgerId = state.ledger[0].id;

  const txWithLedgerLookup: any = {
    ...prisma,
    stockLedger: {
      ...prisma.stockLedger,
      findUnique: async ({ where }: any) =>
        state.ledger.find((l) => l.id === where.id) || null,
    },
  };

  const afterReversal = await reverseMovement(txWithLedgerLookup, {
    ledgerId: origLedgerId,
    actor: 'Manager',
    reason: 'Wrong item received',
  });
  assert.equal(afterReversal.inventory.currentStock, 0);
  assert.equal(state.ledger.length, 2);
  assert.equal(state.ledger[1].movementType, 'REVERSAL');
  assert.equal(state.ledger[1].qtyChange, -50);

  // Second reversal of same ledger entry is blocked
  await assert.rejects(
    () =>
      reverseMovement(txWithLedgerLookup, {
        ledgerId: origLedgerId,
        actor: 'Manager',
      }),
    (err: any) => err instanceof StockError && err.code === 'ALREADY_POSTED'
  );
});

test('3. Stock reconciliation detects ledger vs inventory discrepancies', async () => {
  const { prisma, state } = createFakeDb();
  await postMovement(prisma, {
    itemId: 'item-1',
    warehouseId: 'wh-1',
    stage: 'RM',
    qtyChange: 25,
    movementType: 'GRN',
    refType: 'INVENTORY_TRANSACTION',
    refId: 'grn-2',
  });

  const client: any = {
    stockLedger: { findMany: async () => state.ledger },
    liveInventory: { findMany: async () => Array.from(state.inventory.values()) },
  };

  const clean = await reconcileStock(client);
  assert.equal(clean.mismatchCount, 0);

  // Corrupt stored balance to simulate drift
  const row = state.inventory.get('item-1|wh-1|RM')!;
  row.currentStock = 30;

  const dirty = await reconcileStock(client);
  assert.equal(dirty.mismatchCount, 1);
  assert.equal(dirty.discrepancies[0].variance, 5);
});

test('4. Quality inspection isolates quarantine stock from usable stock until released', async () => {
  const { prisma, state } = createFakeDb();
  const inspections = new Map<string, any>();
  const tx: any = {
    ...prisma,
    item: {
      findUnique: async () => ({ id: 'item-1', itemType: 'RAW_MATERIAL', name: 'Bearing A' }),
    },
    liveInventory: {
      ...prisma.liveInventory,
      upsert: async (args: any) => {
        const key = `${args.where.itemId_warehouseId_stage.itemId}|${args.where.itemId_warehouseId_stage.warehouseId}|${args.where.itemId_warehouseId_stage.stage}`;
        const existing = state.inventory.get(key);
        if (!existing) {
          const created = {
            id: `inv-${state.inventory.size + 1}`,
            ...args.create,
            quarantineQty: args.create.quarantineQty ?? 0,
            damagedQty: args.create.damagedQty ?? 0,
          };
          state.inventory.set(key, created);
          return created;
        }
        if (args.update.quarantineQty?.increment) {
          existing.quarantineQty = (existing.quarantineQty ?? 0) + args.update.quarantineQty.increment;
        }
        return prisma.liveInventory.upsert(args);
      },
      updateMany: async (args: any) => {
        if (args.data.quarantineQty?.decrement !== undefined) {
          const key = `${args.where.itemId}|${args.where.warehouseId}|${args.where.stage}`;
          const row: any = state.inventory.get(key);
          if (!row || (row.quarantineQty ?? 0) < (args.where.quarantineQty?.gte ?? 0)) {
            return { count: 0 };
          }
          row.quarantineQty -= args.data.quarantineQty.decrement;
          row.damagedQty = (row.damagedQty ?? 0) + (args.data.damagedQty?.increment ?? 0);
          return { count: 1 };
        }
        return prisma.liveInventory.updateMany(args);
      },
    },
    qualityInspection: {
      create: async ({ data }: any) => {
        const rec = { id: `qc-${inspections.size + 1}`, ...data };
        inspections.set(rec.id, rec);
        return rec;
      },
      findUnique: async ({ where }: any) => inspections.get(where.id) || null,
      update: async ({ where, data }: any) => {
        const rec = { ...inspections.get(where.id), ...data };
        inspections.set(where.id, rec);
        return rec;
      },
    },
  };

  const qc = await createQualityInspection(tx, {
    warehouseId: 'wh-central',
    itemId: 'item-1',
    receivedQty: 100,
    batchNo: 'B-01',
  });
  assert.equal(qc.status, 'PENDING_INSPECTION');
  // Usable stock is still 0 while in quarantine
  assert.equal(state.inventory.get('item-1|wh-central|RM')?.currentStock ?? 0, 0);
  assert.equal((state.inventory.get('item-1|wh-central|RM') as any)?.quarantineQty ?? 0, 100);

  const completed = await completeQualityInspection(tx, {
    inspectionId: qc.id,
    acceptedQty: 85,
    rejectedQty: 5,
    damagedQty: 10,
    actor: 'QC Inspector',
  });
  assert.equal(completed.status, 'PARTIALLY_ACCEPTED');
  const inv: any = state.inventory.get('item-1|wh-central|RM')!;
  assert.equal(inv.currentStock, 85);
  assert.equal(inv.quarantineQty, 0);
  assert.equal(inv.damagedQty, 10);
});

test('5. Three-way matching blocks mismatch & self-approval, and allows payment once matched', async () => {
  const bills = new Map<string, any>();
  const payments = new Map<string, any>();
  const histories: any[] = [];

  const tx: any = {
    approvalRule: { findMany: async () => [] },
    approvalHistory: {
      create: async ({ data }: any) => {
        const rec = { id: `ah-${histories.length + 1}`, ...data };
        histories.push(rec);
        return rec;
      },
    },
    purchaseOrder: {
      findUnique: async () => ({
        id: 'po-1',
        poNumber: 'PO-001',
        items: [
          {
            id: 'poi-1',
            itemId: 'item-1',
            itemCode: 'ITM-001',
            orderedQuantity: 50,
            receivedQuantity: 40,
            unitPrice: 100,
          },
        ],
      }),
    },
    vendorBill: {
      create: async ({ data }: any) => {
        const rec = {
          id: `bill-${bills.size + 1}`,
          paidAmount: 0,
          ...data,
          lines: data.lines.create,
          payments: [],
        };
        bills.set(rec.id, rec);
        return rec;
      },
      findUnique: async ({ where }: any) => bills.get(where.id) || null,
      update: async ({ where, data }: any) => {
        const rec = { ...bills.get(where.id), ...data };
        bills.set(where.id, rec);
        return rec;
      },
    },
    vendorPayment: {
      create: async ({ data }: any) => {
        const rec = { id: `pay-${payments.size + 1}`, ...data };
        payments.set(rec.id, rec);
        return rec;
      },
    },
  };

  // Billed qty (45) > GRN received qty (40) -> MISMATCH
  const badBill = await createVendorBill(tx, {
    vendorInvoiceNo: 'INV-100',
    vendorId: 'v-1',
    poId: 'po-1',
    createdBy: 'AccountsUser',
    lines: [{ itemId: 'item-1', poItemId: 'poi-1', billedQty: 45, unitPrice: 100, taxRate: 18 }],
  });

  const matchedBad = await runThreeWayMatch(tx, {
    billId: badBill.id,
    actor: 'FinanceApprover',
  });
  assert.equal(matchedBad.status, 'MISMATCH');

  await assert.rejects(
    () => recordVendorPayment(tx, { billId: badBill.id, amount: 1000, paidBy: 'FinanceApprover' }),
    (err: any) => err instanceof BillingError && err.code === 'PAYMENT_BLOCKED'
  );

  // Valid bill (qty 40 <= received 40, price 100)
  const goodBill = await createVendorBill(tx, {
    vendorInvoiceNo: 'INV-101',
    vendorId: 'v-1',
    poId: 'po-1',
    createdBy: 'AccountsUser',
    lines: [{ itemId: 'item-1', poItemId: 'poi-1', billedQty: 40, unitPrice: 100, taxRate: 18 }],
  });

  // Self-approval blocked
  await assert.rejects(
    () => runThreeWayMatch(tx, { billId: goodBill.id, actor: 'AccountsUser' }),
    (err: any) => err instanceof ApprovalError && err.code === 'SELF_APPROVAL_BLOCKED'
  );

  // Different approver succeeds -> PAYMENT_PENDING -> PAID
  const matchedGood = await runThreeWayMatch(tx, {
    billId: goodBill.id,
    actor: 'FinanceApprover',
  });
  assert.equal(matchedGood.status, 'PAYMENT_PENDING');

  const payRes = await recordVendorPayment(tx, {
    billId: goodBill.id,
    amount: matchedGood.totalAmount,
    paidBy: 'FinanceApprover',
  });
  assert.equal(payRes.bill.status, 'PAID');
});

test('6. Approval engine blocks self-approval unless rule allows it', async () => {
  const tx: any = {
    approvalRule: { findMany: async () => [] },
    approvalHistory: { create: async ({ data }: any) => data },
  };

  await assert.rejects(
    () =>
      processApproval(tx, {
        docType: 'PURCHASE_ORDER',
        docId: 'po-1',
        requester: 'Alice',
        approver: 'Alice',
        action: 'APPROVED',
      }),
    (err: any) => err instanceof ApprovalError && err.code === 'SELF_APPROVAL_BLOCKED'
  );
});

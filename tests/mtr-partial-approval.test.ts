import './helpers/alias';
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { db } from './helpers/prisma-mock';
import { POST as createTxn } from '../src/app/api/v1/transactions/route';
import { POST as cancelTransfer } from '../src/app/api/v1/stock/transfers/[id]/cancel/route';

let origStockTransfer: any;
let origStockTransferLine: any;
let origCreate: any;
let origTransaction: any;

beforeEach(() => {
  const s = db.state;
  s.inventory = new Map();
  s.ledger = [];
  s.txns = new Map();
  s.items = new Map([
    ['it-1', { id: 'it-1', itemCode: 'ITM-1', name: 'Bearing', itemType: 'RAW_MATERIAL', unit: 'Pcs' }],
    ['it-2', { id: 'it-2', itemCode: 'ITM-2', name: 'Bolt', itemType: 'RAW_MATERIAL', unit: 'Pcs' }],
  ]);
  s.pos = new Map();
  s.warehouses = new Map([
    ['wh-cen', { id: 'wh-cen', name: 'Central', siteId: 'site-cen', orgRole: 'CENTRAL', isStockHolding: true, isDeleted: false, site: { id: 'site-cen', siteType: 'CENTRAL', isGlobal: true } }],
    ['wh-sub', { id: 'wh-sub', name: 'Site A', siteId: 'site-sub', orgRole: 'SUB_WAREHOUSE', isStockHolding: true, isDeleted: false, site: { id: 'site-sub', siteType: 'SUB_SITE', isGlobal: false } }],
  ]);

  const p: any = db.prisma;
  origStockTransfer = p.stockTransfer;
  origStockTransferLine = p.stockTransferLine;
  origCreate = p.inventoryTransaction.create;
  origTransaction = p.$transaction;
  p.$transaction = async (arg: any) => (Array.isArray(arg) ? Promise.all(arg) : origTransaction(arg));
  p.inventoryTransaction.create = async ({ data }: any) => {
    const row = { id: 'tx-created-' + (s.txns.size + 1), ...data, createdAt: new Date() };
    s.txns.set(row.id, row);
    return row;
  };
});

afterEach(() => {
  const p: any = db.prisma;
  p.stockTransfer = origStockTransfer;
  p.stockTransferLine = origStockTransferLine;
  p.inventoryTransaction.create = origCreate;
  p.$transaction = origTransaction;
});

function setupTransferMocks(initialTransfer: any) {
  const p: any = db.prisma;
  const lines = initialTransfer.lines.map((l: any) => ({ ...l }));
  const transfer = { ...initialTransfer, lines };

  p.stockTransfer = {
    findUnique: async ({ where }: any) => (where.id === transfer.id ? { ...transfer, lines: lines.map((l: any) => ({ ...l })) } : null),
    update: async ({ where, data }: any) => {
      assert.equal(where.id, transfer.id);
      Object.assign(transfer, data);
      return transfer;
    },
  };
  p.stockTransferLine = {
    update: async ({ where, data }: any) => {
      const line = lines.find((l: any) => l.id === where.id);
      assert.ok(line);
      Object.assign(line, data);
      return line;
    },
  };
  return { transfer, lines };
}

test('partial outward keeps MTR PARTIALLY_APPROVED until remaining qty is dispatched', async () => {
  const { transfer, lines } = setupTransferMocks({
    id: 'trf-1',
    transferNo: 'TRF-100',
    srcWarehouseId: 'wh-cen',
    destWarehouseId: 'wh-sub',
    status: 'PENDING',
    notes: 'Urgent',
    lines: [
      { id: 'ln-1', transferId: 'trf-1', itemId: 'it-1', qty: 10, fulfilledQty: 0 },
      { id: 'ln-2', transferId: 'trf-1', itemId: 'it-2', qty: 5, fulfilledQty: 0 },
    ],
  });

  // First partial outward: 6 of it-1, 0 of it-2
  const req1 = new NextRequest('http://localhost/api/v1/transactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-user-role': 'Admin', 'x-user-name': 'Central' },
    body: JSON.stringify({
      direction: 'OUTWARD',
      partner_name: 'Site A',
      src_warehouse_id: 'wh-cen',
      dest_warehouse_id: 'wh-sub',
      requisition_id: 'trf-1',
      items: [{ item_id: 'it-1', qty: 6, unit: 'Pcs' }],
    }),
  });
  const res1 = await createTxn(req1);
  assert.equal(res1.status, 200);
  assert.equal(transfer.status, 'PARTIALLY_APPROVED');
  assert.equal(lines[0].fulfilledQty, 6);
  assert.equal(lines[1].fulfilledQty, 0);

  // Second outward fulfilling the rest: 4 of it-1, 5 of it-2
  const req2 = new NextRequest('http://localhost/api/v1/transactions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-user-role': 'Admin', 'x-user-name': 'Central' },
    body: JSON.stringify({
      direction: 'OUTWARD',
      partner_name: 'Site A',
      src_warehouse_id: 'wh-cen',
      dest_warehouse_id: 'wh-sub',
      requisition_id: 'trf-1',
      items: [
        { item_id: 'it-1', qty: 4, unit: 'Pcs' },
        { item_id: 'it-2', qty: 5, unit: 'Pcs' },
      ],
    }),
  });
  const res2 = await createTxn(req2);
  assert.equal(res2.status, 200);
  assert.equal(transfer.status, 'APPROVED');
  assert.equal(lines[0].fulfilledQty, 10);
  assert.equal(lines[1].fulfilledQty, 5);
});

test('cancelling PARTIALLY_APPROVED MTR marks it CLOSED, cancelling PENDING marks it CANCELLED', async () => {
  const { transfer: partialTrf } = setupTransferMocks({
    id: 'trf-partial',
    transferNo: 'TRF-200',
    srcWarehouseId: 'wh-cen',
    destWarehouseId: 'wh-sub',
    status: 'PARTIALLY_APPROVED',
    notes: null,
    lines: [{ id: 'ln-1', transferId: 'trf-partial', itemId: 'it-1', qty: 10, fulfilledQty: 4 }],
  });

  const cancelRes1 = await cancelTransfer(
    new NextRequest('http://localhost/api/v1/stock/transfers/trf-partial/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-role': 'Admin', 'x-user-name': 'Central' },
      body: JSON.stringify({ reason: 'Out of stock' }),
    }),
    { params: { id: 'trf-partial' } }
  );
  assert.equal(cancelRes1.status, 200);
  assert.equal(partialTrf.status, 'CLOSED');

  const { transfer: pendingTrf } = setupTransferMocks({
    id: 'trf-pending',
    transferNo: 'TRF-201',
    srcWarehouseId: 'wh-cen',
    destWarehouseId: 'wh-sub',
    status: 'PENDING',
    notes: null,
    lines: [{ id: 'ln-2', transferId: 'trf-pending', itemId: 'it-1', qty: 10, fulfilledQty: 0 }],
  });

  const cancelRes2 = await cancelTransfer(
    new NextRequest('http://localhost/api/v1/stock/transfers/trf-pending/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-role': 'Admin', 'x-user-name': 'Central' },
      body: JSON.stringify({}),
    }),
    { params: { id: 'trf-pending' } }
  );
  assert.equal(cancelRes2.status, 200);
  assert.equal(pendingTrf.status, 'CANCELLED');
});

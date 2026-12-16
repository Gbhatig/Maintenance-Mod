import './helpers/alias';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { db } from './helpers/prisma-mock';
import { POST as rejectTransaction } from '../src/app/api/v1/transactions/[id]/reject/route';
import { POST as approveTransaction } from '../src/app/api/v1/transactions/[id]/approve/route';

const callReject = (id: string, body?: Record<string, unknown>) =>
  rejectTransaction(
    new NextRequest(`http://localhost/api/v1/transactions/${id}/reject`, {
      method: 'POST',
      headers: body ? { 'content-type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    }),
    { params: { id } }
  );

const callApprove = (id: string) =>
  approveTransaction(new NextRequest(`http://localhost/api/v1/transactions/${id}/approve`, { method: 'POST' }), {
    params: { id },
  });

beforeEach(() => {
  db.state.inventory = new Map();
  db.state.ledger = [];
  db.state.txns = new Map();
  db.state.items = new Map([['i1', { id: 'i1', itemType: 'RAW_MATERIAL', unit: 'Kg', siteId: 'site-sub' }]]);
  db.state.pos = new Map();
  db.state.warehouses = new Map([
    ['wh-sub', { id: 'wh-sub', siteId: 'site-sub', orgRole: 'SUB_WAREHOUSE', isStockHolding: true, isDeleted: false }],
    ['wh-cen', { id: 'wh-cen', siteId: 'site-cen', orgRole: 'CENTRAL', isStockHolding: true, isDeleted: false }],
  ]);
});

test('rejecting a PENDING outward MRN marks it WITHDRAWN without touching stock or ledger', async () => {
  db.state.inventory.set('i1|wh-sub|RM', {
    id: 'inv1',
    itemId: 'i1',
    warehouseId: 'wh-sub',
    stage: 'RM',
    currentStock: 10,
    onHand: 10,
  });
  db.state.txns.set('mrn-1', {
    id: 'mrn-1',
    grnNo: 'MRN-20261216-0001',
    direction: 'OUTWARD',
    status: 'PENDING',
    itemId: 'i1',
    qty: 4,
    unit: 'Kg',
    srcWarehouseId: 'wh-sub',
    destWarehouseId: null,
    inspectedBy: 'Site User',
  });

  const res = await callReject('mrn-1', { reason: 'Wrong item requested' });
  const body = await res.json();

  assert.equal(res.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.status, 'WITHDRAWN');
  assert.equal(db.state.inventory.get('i1|wh-sub|RM').currentStock, 10);
  assert.equal(db.state.ledger.length, 0);

  // Subsequent approval is blocked
  const approveRes = await callApprove('mrn-1');
  assert.equal(approveRes.status, 400);
});

test('rejecting a PENDING Central->Site outward MRN also cancels its paired pending site inward receipt', async () => {
  db.state.txns.set('mrn-cen', {
    id: 'mrn-cen',
    grnNo: 'MRN-20261216-0002',
    direction: 'OUTWARD',
    mrnType: 'Sub Warehouse',
    status: 'PENDING',
    itemId: 'i1',
    qty: 5,
    unit: 'Kg',
    srcWarehouseId: 'wh-cen',
    destWarehouseId: 'wh-sub',
    inspectedBy: 'Central User',
  });
  db.state.txns.set('grn-sub', {
    id: 'grn-sub',
    grnNo: 'GRN-20261216-0002',
    direction: 'INWARD',
    mrnType: 'CENTRAL_TRANSFER',
    salesOrder: 'MRN-20261216-0002',
    status: 'PENDING',
    itemId: 'i1',
    qty: 5,
    unit: 'Kg',
    srcWarehouseId: 'wh-cen',
    destWarehouseId: 'wh-sub',
    inspectedBy: 'Central User',
  });

  const res = await callReject('mrn-cen');
  assert.equal(res.status, 200);
  assert.equal(db.state.txns.get('mrn-cen').status, 'WITHDRAWN');
  assert.equal(db.state.txns.get('grn-sub').status, 'WITHDRAWN');
});

test('rejecting an already APPROVED, already WITHDRAWN, or missing transaction returns error', async () => {
  db.state.txns.set('mrn-app', {
    id: 'mrn-app',
    grnNo: 'MRN-APP',
    direction: 'OUTWARD',
    status: 'APPROVED',
    itemId: 'i1',
    qty: 2,
    srcWarehouseId: 'wh-sub',
  });
  db.state.txns.set('mrn-wd', {
    id: 'mrn-wd',
    grnNo: 'MRN-WD',
    direction: 'OUTWARD',
    status: 'WITHDRAWN',
    itemId: 'i1',
    qty: 2,
    srcWarehouseId: 'wh-sub',
  });

  assert.equal((await callReject('mrn-app')).status, 400);
  assert.equal((await callReject('mrn-wd')).status, 400);
  assert.equal((await callReject('does-not-exist')).status, 404);
});

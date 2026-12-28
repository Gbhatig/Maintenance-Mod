import './helpers/alias';
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { db } from './helpers/prisma-mock';
import { POST } from '../src/app/api/v1/transactions/[id]/approve/route';

const call = (id: string) =>
  POST(new NextRequest(`http://localhost/api/v1/transactions/${id}/approve`, { method: 'POST' }), {
    params: Promise.resolve({ id }),
  });

function seed(txn: Record<string, unknown>, stock?: number) {
  db.state.items.set('i1', { id: 'i1', itemType: 'RAW_MATERIAL', unit: 'Kg' });
  db.state.txns.set('t1', {
    id: 't1',
    grnNo: 'GRN-1',
    direction: 'INWARD',
    status: 'PENDING',
    itemId: 'i1',
    qty: 10,
    inspectedBy: 'Ravi',
    poId: null,
    destWarehouseId: 'w1',
    srcWarehouseId: null,
    ...txn,
  });
  if (stock !== undefined) {
    db.state.inventory.set('i1|w1|RM', {
      id: 'inv0', itemId: 'i1', warehouseId: 'w1', stage: 'RM', currentStock: stock, onHand: stock,
    });
  }
}

beforeEach(() => {
  db.state.inventory = new Map();
  db.state.ledger = [];
  db.state.txns = new Map();
  db.state.items = new Map();
  db.state.pos = new Map();
});

test('approving an inward adds stock, writes one ledger row and marks it APPROVED', async () => {
  seed({});
  const res = await call('t1');
  const body = await res.json();

  assert.equal(res.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.status, 'APPROVED');
  assert.equal(db.state.inventory.get('i1|w1|RM').currentStock, 10);
  assert.equal(db.state.ledger.length, 1);
  assert.equal(db.state.ledger[0].movementType, 'GRN');
  assert.equal(db.state.ledger[0].refNo, 'GRN-1');
});

test('approving twice does not add stock twice', async () => {
  seed({});
  assert.equal((await call('t1')).status, 200);
  const second = await call('t1');
  assert.equal(second.status, 400);
  assert.equal(db.state.inventory.get('i1|w1|RM').currentStock, 10);
  assert.equal(db.state.ledger.length, 1);
});

test('approving an outward with enough stock removes it', async () => {
  seed({ direction: 'OUTWARD', destWarehouseId: null, srcWarehouseId: 'w1', qty: 4 }, 10);
  const res = await call('t1');
  assert.equal(res.status, 200);
  assert.equal(db.state.inventory.get('i1|w1|RM').currentStock, 6);
  assert.equal(db.state.ledger[0].qtyChange, -4);
  assert.equal(db.state.ledger[0].movementType, 'MRN');
});

test('an outward without enough stock keeps the old error and stays PENDING', async () => {
  seed({ direction: 'OUTWARD', destWarehouseId: null, srcWarehouseId: 'w1', qty: 40 }, 10);
  const res = await call('t1');
  const body = await res.json();

  assert.equal(res.status, 400);
  assert.equal(body.error.code, 'INSUFFICIENT_STOCK');
  assert.equal(
    body.error.message,
    'Cannot approve dispatch: Insufficient stock in source warehouse. (Available: 10 Kg, Requested: 40)'
  );
  // rolled back: still pending, stock and ledger untouched
  assert.equal(db.state.txns.get('t1').status, 'PENDING');
  assert.equal(db.state.inventory.get('i1|w1|RM').currentStock, 10);
  assert.equal(db.state.ledger.length, 0);
});

test('missing and withdrawn transactions are refused', async () => {
  assert.equal((await call('nope')).status, 404);
  seed({ status: 'WITHDRAWN' });
  assert.equal((await call('t1')).status, 400);
  assert.equal(db.state.ledger.length, 0);
});

test('manufactured items go to the FG stage', async () => {
  seed({});
  db.state.items.set('i1', { id: 'i1', itemType: 'MANUFACTURED', unit: 'Pcs' });
  await call('t1');
  assert.equal(db.state.inventory.get('i1|w1|FG').currentStock, 10);
});

test('approval does not inflate PO received quantity to the ordered quantity', async () => {
  seed({ poId: 'po1', qty: 3 });
  db.state.pos.set('po1', {
    id: 'po1',
    status: 'PARTIALLY_RECEIVED',
    isDeleted: false,
    items: [{ id: 'l1', itemId: 'i1', orderedQuantity: 100, receivedQuantity: 3 }],
  });
  const res = await call('t1');
  assert.equal(res.status, 200);
  const po = db.state.pos.get('po1');
  assert.equal(po.items[0].receivedQuantity, 3);
  assert.equal(po.status, 'PARTIALLY_RECEIVED');
});

test('PO becomes RECEIVED on approval only when everything ordered has arrived', async () => {
  seed({ poId: 'po1', qty: 100 });
  db.state.pos.set('po1', {
    id: 'po1',
    status: 'PARTIALLY_RECEIVED',
    isDeleted: false,
    items: [{ id: 'l1', itemId: 'i1', orderedQuantity: 100, receivedQuantity: 100 }],
  });
  await call('t1');
  assert.equal(db.state.pos.get('po1').status, 'RECEIVED');
});

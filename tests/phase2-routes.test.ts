import './helpers/alias';
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { db } from './helpers/prisma-mock';
import { POST as approveReturn } from '../src/app/api/v1/vendor-returns/[id]/approve/route';
import { POST as rejectReturn } from '../src/app/api/v1/vendor-returns/[id]/reject/route';
import { POST as markReturned } from '../src/app/api/v1/vendor-returns/[id]/returned/route';
import { POST as postConversion } from '../src/app/api/v1/material-conversions/[id]/post/route';
import { POST as consumePlan } from '../src/app/api/v1/cutting-plans/[id]/consume/route';
import { GET as reorderPreview, POST as reorderRun } from '../src/app/api/v1/stock/reorder/route';
import { POST as approveTxn } from '../src/app/api/v1/transactions/[id]/approve/route';
import { middleware } from '../src/middleware';

const post = (url: string, body?: unknown, headers: Record<string, string> = {}) =>
  new NextRequest(`http://localhost${url}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const ctx = (id: string) => ({ params: { id } });
const stockOf = (stage = 'RM', item = 'i1') => db.state.inventory.get(`${item}|w1|${stage}`)?.currentStock;

function setStock(stock: number, opts: { stage?: string; item?: string; booked?: number; reorderLevel?: number; maxLevel?: number } = {}) {
  const { stage = 'RM', item = 'i1', booked = 0, reorderLevel = 0, maxLevel = 0 } = opts;
  db.state.inventory.set(`${item}|w1|${stage}`, {
    id: `inv-${item}-${stage}`, itemId: item, warehouseId: 'w1', stage, currentStock: stock, onHand: stock, booked, reorderLevel, maxLevel,
  });
}

beforeEach(() => {
  const s = db.state;
  for (const k of ['inventory', 'txns', 'items', 'pos', 'warehouses', 'machines', 'vendorReturns', 'conversions', 'cuttingPlans', 'reservations', 'postings', 'indents']) {
    s[k] = new Map();
  }
  s.ledger = [];
  s.indentItems = [];
  s.warehouses.set('w1', { id: 'w1', siteId: 's1', name: 'Main Store', isDeleted: false });
  s.items.set('i1', { id: 'i1', itemCode: 'I1', name: 'Steel bar', unit: 'Kg', itemType: 'RAW_MATERIAL', isDeleted: false });
  s.items.set('i2', { id: 'i2', itemCode: 'I2', name: 'Cut piece', unit: 'Pcs', itemType: 'MANUFACTURED', isDeleted: false });
});

afterEach(() => {
  process.env.AUTH_ENFORCE = 'false';
  delete process.env.REORDER_CRON_SECRET;
  delete process.env.STOCK_HONOR_RESERVATIONS;
});

// ── Vendor returns ─────────────────────────────────────────────────────────

const note = (over: Record<string, unknown> = {}) => {
  const id = (over.id as string) || 'n1';
  db.state.vendorReturns.set(id, {
    id, returnNoteNo: `VRN-${id}`, vendorName: 'Acme', itemId: 'i1', qty: 4, status: 'DRAFT', ...over,
  });
};

test('approving a return note takes stock out, records it, and marks the note APPROVED', async () => {
  note();
  setStock(10);
  const res = await approveReturn(post('/x', { warehouse_id: 'w1' }), ctx('n1'));

  assert.equal(res.status, 200);
  assert.equal(db.state.vendorReturns.get('n1').status, 'APPROVED');
  assert.equal(stockOf(), 6);
  assert.equal(db.state.ledger[0].movementType, 'VENDOR_RETURN');
  assert.equal(db.state.ledger[0].refNo, 'VRN-n1');
  assert.equal(db.state.ledger[0].qtyChange, -4);
});

test('a return note cannot be approved twice, and needs a warehouse', async () => {
  note();
  setStock(10);
  assert.equal((await approveReturn(post('/x', {}), ctx('n1'))).status, 400);
  assert.equal((await approveReturn(post('/x', { warehouse_id: 'w1' }), ctx('n1'))).status, 200);
  assert.equal((await approveReturn(post('/x', { warehouse_id: 'w1' }), ctx('n1'))).status, 409);
  assert.equal(stockOf(), 6);
  assert.equal(db.state.ledger.length, 1);
  assert.equal((await approveReturn(post('/x', { warehouse_id: 'w1' }), ctx('missing'))).status, 404);
});

test('a return larger than the stock is refused and the note stays DRAFT', async () => {
  note({ qty: 40 });
  setStock(10);
  const res = await approveReturn(post('/x', { warehouse_id: 'w1' }), ctx('n1'));
  const body = await res.json();

  assert.equal(res.status, 400);
  assert.equal(body.error.code, 'INSUFFICIENT_STOCK');
  assert.equal(db.state.vendorReturns.get('n1').status, 'DRAFT');
  assert.equal(stockOf(), 10);
  assert.equal(db.state.ledger.length, 0);
});

test('return notes can be rejected, and only approved ones marked returned', async () => {
  note();
  assert.equal((await markReturned(post('/x'), ctx('n1'))).status, 409); // still a draft
  assert.equal((await rejectReturn(post('/x'), ctx('n1'))).status, 200);
  assert.equal(db.state.vendorReturns.get('n1').status, 'REJECTED');
  assert.equal((await approveReturn(post('/x', { warehouse_id: 'w1' }), ctx('n1'))).status, 409);

  note({ id: 'n2' });
  setStock(10);
  await approveReturn(post('/x', { warehouse_id: 'w1' }), ctx('n2'));
  assert.equal((await markReturned(post('/x'), ctx('n2'))).status, 200);
  assert.equal(db.state.vendorReturns.get('n2').status, 'RETURNED');
});

// ── Material conversions ───────────────────────────────────────────────────

const conversion = (over: Record<string, unknown> = {}) =>
  db.state.conversions.set('c1', { id: 'c1', process: 'Galvanizing', machineId: 'm1', itemId: 'i1', qty: 5, ...over });

test('posting a conversion moves stock between stages of the machine warehouse, once', async () => {
  db.state.machines.set('m1', { id: 'm1', warehouseId: 'w1' });
  conversion();
  setStock(10);

  const res = await postConversion(post('/x', { to_stage: 'WIP' }), ctx('c1'));
  assert.equal(res.status, 200);
  assert.equal(stockOf('RM'), 5);
  assert.equal(stockOf('WIP'), 5);
  assert.deepEqual(db.state.ledger.map((l: any) => l.movementType), ['CONVERSION_OUT', 'CONVERSION_IN']);

  const again = await postConversion(post('/x', { to_stage: 'WIP' }), ctx('c1'));
  assert.equal(again.status, 409);
  assert.equal(stockOf('RM'), 5);
  assert.equal(stockOf('WIP'), 5);
});

test('a conversion can produce a different item and quantity', async () => {
  conversion({ machineId: null });
  setStock(10);
  const res = await postConversion(post('/x', { to_stage: 'FG', warehouse_id: 'w1', output_item_id: 'i2', output_qty: 20 }), ctx('c1'));
  assert.equal(res.status, 200);
  assert.equal(stockOf('RM', 'i1'), 5);
  assert.equal(stockOf('FG', 'i2'), 20);
});

test('conversion posting rejects bad requests and rolls back when stock is short', async () => {
  conversion({ machineId: null });
  setStock(2);

  assert.equal((await postConversion(post('/x', {}), ctx('c1'))).status, 400); // no to_stage
  assert.equal((await postConversion(post('/x', { to_stage: 'WIP' }), ctx('c1'))).status, 400); // no warehouse
  assert.equal((await postConversion(post('/x', { to_stage: 'RM', warehouse_id: 'w1' }), ctx('c1'))).status, 400); // nothing to convert

  const short = await postConversion(post('/x', { to_stage: 'WIP', warehouse_id: 'w1' }), ctx('c1'));
  assert.equal(short.status, 400);
  assert.equal(stockOf('RM'), 2);
  assert.equal(db.state.postings.size, 0); // not marked as posted, so it can be retried after restocking
  assert.equal(db.state.ledger.length, 0);

  assert.equal((await postConversion(post('/x', { to_stage: 'WIP', warehouse_id: 'w1' }), ctx('missing'))).status, 404);
});

// ── Cutting plans ──────────────────────────────────────────────────────────

const plan = (over: Record<string, unknown> = {}) =>
  db.state.cuttingPlans.set('p1', {
    id: 'p1', planNo: 'CP-1', status: 'APPROVED', stockItemId: 'i1', stockNeeded: 8, consumed: 0, waste: 1, reusableOffcut: 2, salesOrder: null, ...over,
  });

test('consuming a cutting plan removes the stock used and returns the reusable offcut', async () => {
  plan();
  setStock(10);
  const res = await consumePlan(post('/x', { warehouse_id: 'w1' }), ctx('p1'));
  const body = await res.json();

  assert.equal(res.status, 200);
  assert.equal(body.data.status, 'CONSUMED');
  assert.equal(stockOf(), 10 - 8 + 2);
  assert.deepEqual(db.state.ledger.map((l: any) => [l.movementType, l.qtyChange]), [
    ['CUTTING_CONSUME', -8],
    ['CUTTING_OFFCUT', 2],
  ]);
});

test('a cutting plan is consumed once, only from OPEN or APPROVED, with sensible numbers', async () => {
  plan({ status: 'DRAFT' });
  setStock(10);
  assert.equal((await consumePlan(post('/x', { warehouse_id: 'w1' }), ctx('p1'))).status, 409);

  plan();
  assert.equal((await consumePlan(post('/x', {}), ctx('p1'))).status, 400); // no warehouse
  assert.equal((await consumePlan(post('/x', { warehouse_id: 'w1', reusable_offcut: 99 }), ctx('p1'))).status, 400);
  assert.equal((await consumePlan(post('/x', { warehouse_id: 'w1' }), ctx('p1'))).status, 200);
  assert.equal((await consumePlan(post('/x', { warehouse_id: 'w1' }), ctx('p1'))).status, 409);
  assert.equal(stockOf(), 4);
});

test('a cutting plan needing more than the stock is refused and stays APPROVED', async () => {
  plan({ stockNeeded: 50 });
  setStock(10);
  const res = await consumePlan(post('/x', { warehouse_id: 'w1' }), ctx('p1'));
  assert.equal(res.status, 400);
  assert.equal(db.state.cuttingPlans.get('p1').status, 'APPROVED');
  assert.equal(stockOf(), 10);
});

// ── Reorder ────────────────────────────────────────────────────────────────

test('reorder preview lists low stock and the run creates draft indents without duplicating', async () => {
  setStock(20, { booked: 5, reorderLevel: 50, maxLevel: 200 });

  const preview = await (await reorderPreview(new NextRequest('http://localhost/api/v1/stock/reorder'))).json();
  assert.equal(preview.count, 1);
  assert.equal(preview.data[0].suggested_qty, 185);

  const run = await reorderRun(post('/api/v1/stock/reorder', {}));
  const created = await run.json();
  assert.equal(run.status, 201);
  assert.equal(created.count, 1);
  assert.equal(created.data[0].status, 'FOR_APPROVAL');
  assert.equal(created.data[0].lines[0].qty, 185);

  const second = await reorderRun(post('/api/v1/stock/reorder', {}));
  assert.equal(second.status, 200);
  assert.equal((await second.json()).count, 0);
});

test('with sign-in enforced, the reorder run needs a role or the cron secret', async () => {
  setStock(20, { reorderLevel: 50, maxLevel: 200 });
  process.env.AUTH_ENFORCE = 'true';
  process.env.REORDER_CRON_SECRET = 'cron-secret-123';

  assert.equal((await reorderRun(post('/api/v1/stock/reorder', {}))).status, 401);
  assert.equal(
    (await reorderRun(post('/api/v1/stock/reorder', {}, { 'x-user-id': 'u1', 'x-user-role': 'Operator' }))).status,
    403
  );
  assert.equal((await reorderRun(post('/api/v1/stock/reorder', {}, { 'x-cron-secret': 'wrong' }))).status, 401);
  assert.equal((await reorderRun(post('/api/v1/stock/reorder', {}, { 'x-cron-secret': 'cron-secret-123' }))).status, 201);
});

test('middleware lets only the reorder POST through with the cron secret', async () => {
  process.env.AUTH_ENFORCE = 'true';
  process.env.REORDER_CRON_SECRET = 'cron-secret-123';
  const hdr = { 'x-cron-secret': 'cron-secret-123' };
  const call = (path: string, method: string, headers: Record<string, string>) =>
    middleware(new NextRequest(`http://localhost${path}`, { method, headers }));

  assert.notEqual((await call('/api/v1/stock/reorder', 'POST', hdr)).status, 401);
  assert.equal((await call('/api/v1/stock/reorder', 'POST', { 'x-cron-secret': 'nope' })).status, 401);
  assert.equal((await call('/api/v1/stock/reorder', 'GET', hdr)).status, 401);
  assert.equal((await call('/api/v1/items', 'POST', hdr)).status, 401);
});

// ── Outward approval and reservations (STOCK_HONOR_RESERVATIONS) ───────────

const outward = (id: string, qty: number, salesOrder: string | null = null) =>
  db.state.txns.set(id, {
    id, grnNo: id.toUpperCase(), direction: 'OUTWARD', status: 'PENDING', itemId: 'i1', qty, salesOrder,
    srcWarehouseId: 'w1', destWarehouseId: null, poId: null, inspectedBy: 'Ravi',
  });
const reservation = (id: string, qty: number, reference: string) =>
  db.state.reservations.set(id, {
    id, reservationNo: id, itemId: 'i1', warehouseId: 'w1', stage: 'RM', qty, qtyConsumed: 0, reference, status: 'ACTIVE', createdAt: new Date(),
  });

test('without the flag, reserved stock does not block an outward (existing behaviour)', async () => {
  setStock(10, { booked: 8 });
  outward('t1', 5);
  assert.equal((await approveTxn(post('/x'), ctx('t1'))).status, 200);
  assert.equal(stockOf(), 5);
});

test('with the flag, reserved stock is protected and a sales-order dispatch uses its own reservation', async () => {
  process.env.STOCK_HONOR_RESERVATIONS = 'true';
  setStock(10, { booked: 8 });
  reservation('r1', 8, 'SO-1');

  outward('t1', 5); // no sales order: only 2 unreserved
  const blocked = await approveTxn(post('/x'), ctx('t1'));
  assert.equal(blocked.status, 400);
  assert.equal(stockOf(), 10);
  assert.equal(db.state.txns.get('t1').status, 'PENDING');

  outward('t2', 5, 'SO-1');
  assert.equal((await approveTxn(post('/x'), ctx('t2'))).status, 200);
  assert.equal(stockOf(), 5);
  assert.equal(db.state.reservations.get('r1').qtyConsumed, 5);
  assert.equal(db.state.reservations.get('r1').status, 'ACTIVE');
  assert.equal(db.state.inventory.get('i1|w1|RM').booked, 3);

  outward('t3', 3, 'SO-1');
  assert.equal((await approveTxn(post('/x'), ctx('t3'))).status, 200);
  assert.equal(db.state.reservations.get('r1').status, 'CONSUMED');
  assert.equal(db.state.inventory.get('i1|w1|RM').booked, 0);
  assert.equal(stockOf(), 2);
});

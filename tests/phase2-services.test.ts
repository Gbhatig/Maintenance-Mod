import test from 'node:test';
import assert from 'node:assert/strict';
import { claimPosting, postMovement } from '../src/lib/stock-service';
import {
  consumeReservations,
  outstandingReserved,
  releaseReservation,
  reserveStock,
} from '../src/lib/reservation-service';
import { computeReorderSuggestions, createReorderIndents } from '../src/lib/reorder-service';
import { createFakeDb } from './helpers/fake-db';

const KEY = { itemId: 'i1', warehouseId: 'w1', stage: 'RM' };

function withStock(stock: number, booked = 0) {
  const db = createFakeDb();
  db.state.inventory.set('i1|w1|RM', {
    id: 'inv0', ...KEY, currentStock: stock, onHand: stock, booked, reorderLevel: 0, maxLevel: 0,
  });
  return db;
}

test('removal respecting reservations is refused when the stock is reserved for others', async () => {
  const { prisma, state } = withStock(10, 8);

  await assert.rejects(
    () => postMovement(prisma, { ...KEY, qtyChange: -3, movementType: 'MRN', respectReservations: {} }),
    (err: any) => err.code === 'INSUFFICIENT_STOCK' && err.details?.available === 2 && err.details?.reserved === 8
  );
  assert.equal(state.inventory.get('i1|w1|RM').currentStock, 10);

  // the part covered by the caller's own reservation is allowed
  await postMovement(prisma, { ...KEY, qtyChange: -3, movementType: 'MRN', respectReservations: { coveredQty: 3 } });
  assert.equal(state.inventory.get('i1|w1|RM').currentStock, 7);
});

test('removal without the reservation check ignores booked (existing behaviour)', async () => {
  const { prisma, state } = withStock(10, 8);
  await postMovement(prisma, { ...KEY, qtyChange: -9, movementType: 'MRN' });
  assert.equal(state.inventory.get('i1|w1|RM').currentStock, 1);
});

test('reserving sets stock aside and cannot exceed the unreserved stock', async () => {
  const { prisma, state } = withStock(10);
  const r = await reserveStock(prisma, { ...KEY, qty: 6, reservationNo: 'RSV-1', reference: 'SO-1' });
  assert.equal(r.status, 'ACTIVE');
  assert.equal(state.inventory.get('i1|w1|RM').booked, 6);

  await assert.rejects(
    () => reserveStock(prisma, { ...KEY, qty: 5, reservationNo: 'RSV-2' }),
    (err: any) => err.code === 'INSUFFICIENT_AVAILABLE' && err.details?.available === 4
  );
  assert.equal(state.inventory.get('i1|w1|RM').booked, 6);
  assert.equal(state.reservations.size, 1);
});

test('reserving with no stock row fails and invalid quantities are rejected', async () => {
  const { prisma } = createFakeDb();
  await assert.rejects(
    () => reserveStock(prisma, { ...KEY, qty: 1, reservationNo: 'RSV-1' }),
    (err: any) => err.code === 'INSUFFICIENT_AVAILABLE'
  );
  await assert.rejects(
    () => reserveStock(prisma, { ...KEY, qty: 0, reservationNo: 'RSV-1' }),
    (err: any) => err.code === 'INVALID_QUANTITY'
  );
});

test('releasing gives the reserved quantity back, once', async () => {
  const { prisma, state } = withStock(10);
  const r = await reserveStock(prisma, { ...KEY, qty: 6, reservationNo: 'RSV-1' });

  await releaseReservation(prisma, r.id);
  assert.equal(state.inventory.get('i1|w1|RM').booked, 0);
  assert.equal(state.reservations.get(r.id).status, 'RELEASED');

  await assert.rejects(() => releaseReservation(prisma, r.id), (err: any) => err.code === 'INVALID_STATE' && err.status === 409);
  await assert.rejects(() => releaseReservation(prisma, 'nope'), (err: any) => err.status === 404);
  assert.equal(state.inventory.get('i1|w1|RM').booked, 0);
});

test('consuming reservations uses the oldest first and keeps booked in step', async () => {
  const { prisma, state } = withStock(20);
  const a = await reserveStock(prisma, { ...KEY, qty: 6, reservationNo: 'RSV-1', reference: 'SO-1' });
  const b = await reserveStock(prisma, { ...KEY, qty: 4, reservationNo: 'RSV-2', reference: 'SO-1' });
  await reserveStock(prisma, { ...KEY, qty: 3, reservationNo: 'RSV-3', reference: 'SO-OTHER' });

  assert.equal(await outstandingReserved(prisma, KEY, 'SO-1', 100), 10);
  assert.equal(await outstandingReserved(prisma, KEY, 'SO-1', 7), 7);

  const consumed = await consumeReservations(prisma, KEY, 'SO-1', 7);
  assert.equal(consumed, 7);
  assert.equal(state.reservations.get(a.id).status, 'CONSUMED');
  assert.equal(state.reservations.get(b.id).qtyConsumed, 1);
  assert.equal(state.reservations.get(b.id).status, 'ACTIVE');
  assert.equal(state.inventory.get('i1|w1|RM').booked, 13 - 7);
});

test('a document can only be posted once', async () => {
  const { prisma } = createFakeDb();
  await claimPosting(prisma, 'MATERIAL_CONVERSION', 'c1');
  await assert.rejects(
    () => claimPosting(prisma, 'MATERIAL_CONVERSION', 'c1'),
    (err: any) => err.code === 'ALREADY_POSTED' && err.status === 409
  );
  await claimPosting(prisma, 'CUTTING_PLAN', 'c1'); // different type is independent
});

function reorderDb() {
  const db = createFakeDb();
  const { state } = db;
  state.warehouses.set('w1', { id: 'w1', siteId: 's1', name: 'Main Store', isDeleted: false });
  const item = (id: string, itemType: string) =>
    state.items.set(id, { id, itemCode: id.toUpperCase(), name: `Item ${id}`, unit: 'Kg', itemType, isDeleted: false });
  item('i1', 'RAW_MATERIAL'); // low -> reorder
  item('i2', 'MANUFACTURED'); // never purchased
  item('i3', 'RAW_MATERIAL'); // plenty of stock
  item('i4', 'RAW_MATERIAL'); // reorder level 0 = not tracked
  const row = (itemId: string, stock: number, booked: number, reorderLevel: number, maxLevel: number) =>
    state.inventory.set(`${itemId}|w1|RM`, {
      id: `inv-${itemId}`, itemId, warehouseId: 'w1', stage: 'RM', currentStock: stock, onHand: stock, booked, reorderLevel, maxLevel,
    });
  row('i1', 20, 5, 50, 200);
  row('i2', 1, 0, 50, 200);
  row('i3', 500, 0, 50, 200);
  row('i4', 0, 0, 0, 0);
  return db;
}

test('reorder suggestions count only low purchasable stock and use available (stock minus booked)', async () => {
  const { prisma } = reorderDb();
  const out = await computeReorderSuggestions(prisma);

  assert.equal(out.length, 1);
  assert.equal(out[0].itemCode, 'I1');
  assert.equal(out[0].availableStock, 15);
  assert.equal(out[0].shortage, 185); // up to max level 200
  assert.equal(out[0].suggestedQty, 185);
});

test('quantity already on open indents is subtracted, closed indents are not', async () => {
  const { prisma, state } = reorderDb();
  const indent = (id: string, status: string, qty: number) => {
    state.indents.set(id, { id, siteId: 's1', status, isDeleted: false });
    state.indentItems.push({ id: `l-${id}`, indentId: id, itemId: 'i1', qtyPrimary: qty });
  };
  indent('a', 'FOR_APPROVAL', 60);
  indent('b', 'RECEIVED', 999);

  const out = await computeReorderSuggestions(prisma);
  assert.equal(out[0].openIndentQty, 60);
  assert.equal(out[0].suggestedQty, 125);
});

test('creating reorder indents makes one draft per site and a rerun finds nothing left to order', async () => {
  const { prisma, state } = reorderDb();
  const suggestions = await computeReorderSuggestions(prisma);
  const created = await createReorderIndents(prisma, suggestions, { leadDays: 5, now: new Date('2026-10-15T00:00:00Z') });

  assert.equal(created.length, 1);
  assert.equal(created[0].status, 'FOR_APPROVAL');
  assert.equal(created[0].siteId, 's1');
  assert.equal(created[0].items[0].qtyPrimary, 185);
  assert.match(created[0].indentNumber, /^IND-\d{8}-[0-9A-Z]{4}$/);
  assert.equal(state.indents.size, 1);

  assert.equal((await computeReorderSuggestions(prisma)).length, 0);
});

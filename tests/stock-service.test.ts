import test from 'node:test';
import assert from 'node:assert/strict';
import {
  documentNumber,
  postMovement,
  retryOnUnique,
  round4,
  stageForItemType,
  StockError,
} from '../src/lib/stock-service';
import { createFakeDb } from './helpers/fake-db';

const KEY = { itemId: 'i1', warehouseId: 'w1', stage: 'RM' };

test('inward movement creates the stock row with the old defaults and a ledger row', async () => {
  const { prisma, state } = createFakeDb();
  const { inventory, ledger } = await postMovement(prisma, { ...KEY, qtyChange: 25, movementType: 'GRN', refNo: 'GRN-1' });

  assert.equal(inventory.currentStock, 25);
  assert.equal(inventory.onHand, 25);
  assert.equal(inventory.reorderLevel, 50);
  assert.equal(inventory.maxLevel, 1000);
  assert.equal(ledger.qtyChange, 25);
  assert.equal(ledger.balanceAfter, 25);
  assert.equal(state.ledger.length, 1);
});

test('inward movement adds to existing stock', async () => {
  const { prisma } = createFakeDb();
  await postMovement(prisma, { ...KEY, qtyChange: 10, movementType: 'GRN' });
  const { inventory, ledger } = await postMovement(prisma, { ...KEY, qtyChange: 5, movementType: 'GRN' });
  assert.equal(inventory.currentStock, 15);
  assert.equal(ledger.balanceAfter, 15);
});

test('outward movement removes stock and records a negative ledger row', async () => {
  const { prisma, state } = createFakeDb();
  await postMovement(prisma, { ...KEY, qtyChange: 10, movementType: 'GRN' });
  const { inventory, ledger } = await postMovement(prisma, { ...KEY, qtyChange: -4, movementType: 'MRN' });
  assert.equal(inventory.currentStock, 6);
  assert.equal(ledger.qtyChange, -4);
  assert.equal(ledger.balanceAfter, 6);
  assert.equal(state.ledger.length, 2);
});

test('outward movement larger than stock is refused and changes nothing', async () => {
  const { prisma, state } = createFakeDb();
  await postMovement(prisma, { ...KEY, qtyChange: 3, movementType: 'GRN' });

  await assert.rejects(
    () => postMovement(prisma, { ...KEY, qtyChange: -5, movementType: 'MRN' }),
    (err: any) => {
      assert.ok(err instanceof StockError);
      assert.equal(err.code, 'INSUFFICIENT_STOCK');
      assert.equal(err.details?.available, 3);
      assert.equal(err.details?.requested, 5);
      return true;
    }
  );

  assert.equal(state.inventory.get('i1|w1|RM').currentStock, 3);
  assert.equal(state.ledger.length, 1);
});

test('outward movement with no stock row reports 0 available', async () => {
  const { prisma } = createFakeDb();
  await assert.rejects(
    () => postMovement(prisma, { ...KEY, qtyChange: -1, movementType: 'MRN' }),
    (err: any) => err.code === 'INSUFFICIENT_STOCK' && err.details?.available === 0
  );
});

test('a zero or non-numeric change is rejected', async () => {
  const { prisma } = createFakeDb();
  for (const qtyChange of [0, NaN]) {
    await assert.rejects(
      () => postMovement(prisma, { ...KEY, qtyChange, movementType: 'ADJUSTMENT' }),
      (err: any) => err.code === 'INVALID_QUANTITY'
    );
  }
});

test('on_hand is clamped at 0 instead of going negative', async () => {
  const { prisma, state } = createFakeDb();
  await postMovement(prisma, { ...KEY, qtyChange: 10, movementType: 'GRN' });
  state.inventory.get('i1|w1|RM').onHand = 4; // e.g. edited by hand earlier

  const { inventory } = await postMovement(prisma, { ...KEY, qtyChange: -6, movementType: 'MRN' });
  assert.equal(inventory.currentStock, 4);
  assert.equal(inventory.onHand, 0);
});

test('stage follows the item type like the old approve route', () => {
  assert.equal(stageForItemType('MANUFACTURED'), 'FG');
  assert.equal(stageForItemType('RAW_MATERIAL'), 'RM');
  assert.equal(stageForItemType(undefined), 'RM');
});

test('round4 trims float noise', () => {
  assert.equal(round4(0.1 + 0.2), 0.3);
  assert.equal(round4(1.23456789), 1.2346);
});

test('document numbers look like PREFIX-YYYYMMDD-XXXX', () => {
  assert.match(documentNumber('TRF', new Date(2026, 9, 15)), /^TRF-20261015-[0-9A-Z]{4}$/);
});

test('retryOnUnique retries unique-constraint clashes and rethrows anything else', async () => {
  let calls = 0;
  const value = await retryOnUnique(async () => {
    calls++;
    if (calls < 3) throw Object.assign(new Error('dup'), { code: 'P2002' });
    return 'ok';
  });
  assert.equal(value, 'ok');
  assert.equal(calls, 3);

  await assert.rejects(
    () => retryOnUnique(async () => { throw new Error('boom'); }),
    /boom/
  );

  let attempts = 0;
  await assert.rejects(
    () =>
      retryOnUnique(async () => {
        attempts++;
        throw Object.assign(new Error('dup'), { code: 'P2002' });
      }, 2),
    /dup/
  );
  assert.equal(attempts, 2);
});

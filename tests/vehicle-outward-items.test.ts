import './helpers/alias';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getVehicleSameDayIssuedItems,
  OutwardTxnLike,
  toLocalDateKey,
} from '../src/lib/vehicle-outward-items';

function makeOutward(overrides: Partial<OutwardTxnLike>): OutwardTxnLike {
  return {
    id: 'txn-1',
    direction: 'OUTWARD',
    grn_no: 'MRN-100100',
    mrn_type: 'VEHICLE_ISSUE',
    partner_name: 'JH12MJ4545 (Tipper)',
    truck_number: 'JH12MJ4545',
    item_id: 'item-1',
    item_code: 'NOEM-0001',
    item_name: 'Axle Leaf',
    qty: 2,
    unit: 'Pcs',
    status: 'APPROVED',
    txn_date: '2026-12-15T10:30:00',
    ...overrides,
  };
}

test('getVehicleSameDayIssuedItems returns only items issued to target vehicle on the same day', () => {
  const txns: OutwardTxnLike[] = [
    makeOutward({ id: 't1', item_id: 'i1', item_code: 'ITM-001', qty: 2, txn_date: '2026-12-15T09:00:00' }),
    makeOutward({ id: 't2', item_id: 'i1', item_code: 'ITM-001', qty: 3, txn_date: '2026-12-15T14:00:00' }),
    makeOutward({ id: 't3', item_id: 'i2', item_code: 'ITM-002', qty: 1, txn_date: '2026-12-14T16:00:00' }), // previous day
    makeOutward({
      id: 't4',
      item_id: 'i3',
      item_code: 'ITM-003',
      truck_number: 'OTHER-VEH',
      partner_name: 'OTHER-VEH',
      txn_date: '2026-12-15T11:00:00',
    }), // different vehicle
    makeOutward({ id: 't5', item_id: 'i4', item_code: 'ITM-004', status: 'WITHDRAWN', txn_date: '2026-12-15T12:00:00' }), // withdrawn
  ];

  const items = getVehicleSameDayIssuedItems({
    outwardTxns: txns,
    vehicleNumber: 'jh12mj4545',
    targetDate: '2026-12-15',
  });

  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'i1');
  assert.equal(items[0].available_stock, 5);
  assert.equal(items[0].issueId, 't1');
});

test('toLocalDateKey normalizes YYYY-MM-DD strings and timestamps consistently', () => {
  assert.equal(toLocalDateKey('2026-12-15'), '2026-12-15');
  assert.equal(toLocalDateKey(new Date(2026, 11, 15, 23, 59, 0)), '2026-12-15');
  assert.equal(toLocalDateKey(null), '');
});

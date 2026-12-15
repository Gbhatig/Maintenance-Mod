import './helpers/alias';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractRequestGroupNo,
  formatTransactionDateTime,
  groupTransactionsIntoFolders,
  TransactionGroupItem,
} from '../src/lib/transaction-groups';

function makeTxn(overrides: Partial<TransactionGroupItem>): TransactionGroupItem {
  return {
    id: 'txn-1',
    direction: 'OUTWARD',
    grn_no: 'MRN-100001-1',
    mrn_type: 'Site A Store',
    partner_name: 'Site A Store',
    src_warehouse_id: 'wh-central',
    src_warehouse_name: 'Central Warehouse',
    dest_warehouse_id: 'wh-site-a',
    dest_warehouse_name: 'Site A Store',
    item_id: 'item-1',
    item_code: 'ITM-001',
    item_name: 'Bearing',
    qty: 5,
    unit: 'Pcs',
    status: 'PENDING',
    txn_date: '2026-12-15T10:00:00.000Z',
    created_at: '2026-12-15T10:00:00.000Z',
    ...overrides,
  };
}

test('extractRequestGroupNo extracts base ref from multi-line MRN/GRN numbers', () => {
  assert.equal(extractRequestGroupNo('MRN-482910-1'), 'MRN-482910');
  assert.equal(extractRequestGroupNo('MRN-482910-12'), 'MRN-482910');
  assert.equal(extractRequestGroupNo('GRN-482910-3'), 'GRN-482910');
  assert.equal(extractRequestGroupNo('MRN-482910'), 'MRN-482910');
  assert.equal(extractRequestGroupNo('GRN-1'), 'GRN-1');
  assert.equal(extractRequestGroupNo(null), null);
});

test('multi-item outward request from Central Warehouse to Site Warehouse groups into one single folder', () => {
  const txns = [
    makeTxn({ id: 't3', grn_no: 'MRN-555111-3', item_code: 'ITM-003', qty: 2 }),
    makeTxn({ id: 't1', grn_no: 'MRN-555111-1', item_code: 'ITM-001', qty: 10 }),
    makeTxn({ id: 't2', grn_no: 'MRN-555111-2', item_code: 'ITM-002', qty: 4 }),
  ];

  const groups = groupTransactionsIntoFolders(txns);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].isFolder, true);
  assert.equal(groups[0].baseRef, 'MRN-555111');
  assert.deepEqual(
    groups[0].items.map((i) => i.grn_no),
    ['MRN-555111-1', 'MRN-555111-2', 'MRN-555111-3']
  );
});

test('single-item central-to-site outward request and central transfer inward also appear as a folder', () => {
  const outSingle = makeTxn({ id: 't-out', direction: 'OUTWARD', grn_no: 'MRN-777001' });
  const inSingle = makeTxn({
    id: 't-in',
    direction: 'INWARD',
    grn_no: 'GRN-777001',
    mrn_type: 'CENTRAL_TRANSFER',
    sales_order: 'MRN-777001',
  });

  const outGroups = groupTransactionsIntoFolders([outSingle]);
  assert.equal(outGroups.length, 1);
  assert.equal(outGroups[0].isFolder, true);

  const inGroups = groupTransactionsIntoFolders([inSingle]);
  assert.equal(inGroups.length, 1);
  assert.equal(inGroups[0].isFolder, true);
});

test('separate outward requests or legacy single-item vendor GRNs remain distinct', () => {
  const req1 = makeTxn({
    id: 'r1',
    grn_no: 'MRN-111222',
    txn_date: '2026-12-15T10:00:00.000Z',
  });
  const req2 = makeTxn({
    id: 'r2',
    grn_no: 'MRN-111222',
    txn_date: '2026-12-15T10:05:00.000Z',
  });
  const legacyVendorGrn = makeTxn({
    id: 'v1',
    direction: 'INWARD',
    grn_no: 'GRN-9001',
    mrn_type: 'STANDARD',
    src_warehouse_id: null,
    src_warehouse_name: null,
    dest_warehouse_id: 'wh-central',
    dest_warehouse_name: 'Central Warehouse',
    partner_name: 'ABC Suppliers',
  });

  const outGroups = groupTransactionsIntoFolders([req1, req2]);
  assert.equal(outGroups.length, 2);

  const vendorGroups = groupTransactionsIntoFolders([legacyVendorGrn]);
  assert.equal(vendorGroups.length, 1);
  assert.equal(vendorGroups[0].isFolder, false);
});

test('formatTransactionDateTime formats valid dates with date and time', () => {
  const formatted = formatTransactionDateTime('2026-12-15T10:15:30.000Z');
  assert.notEqual(formatted, '-');
  assert.ok(formatted.includes('2026'));
  assert.equal(formatTransactionDateTime(null), '-');
});

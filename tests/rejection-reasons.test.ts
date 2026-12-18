import './helpers/alias';
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { db } from './helpers/prisma-mock';
import { GET as getLiveInventory } from '../src/app/api/v1/live-inventory/route';
import {
  formatIqcRejectionSummary,
  iqcRowToRejectionDetails,
  parseIqcRejectionsJson,
} from '../src/lib/rejection-reasons';

let origQueryRaw: any;
let origFindMany: any;
let origLedgerFindMany: any;

beforeEach(() => {
  const p: any = db.prisma;
  origQueryRaw = p.$queryRaw;
  origFindMany = p.liveInventory.findMany;
  origLedgerFindMany = p.stockLedger?.findMany;
});

afterEach(() => {
  const p: any = db.prisma;
  p.$queryRaw = origQueryRaw;
  p.liveInventory.findMany = origFindMany;
  if (origLedgerFindMany) {
    p.stockLedger.findMany = origLedgerFindMany;
  } else {
    delete p.stockLedger.findMany;
  }
});

test('rejection-reasons helpers parse JSON lines and format IQC summaries cleanly', () => {
  const raw = JSON.stringify([
    { reason_id: 'r1', reason_label: 'Wrong Part Received', qty: 5, unit: 'Pcs' },
    { reason_id: 'r2', reason_label: 'Damage', qty: 2, unit: 'Pcs' },
  ]);

  const parsed = parseIqcRejectionsJson(raw);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].reason_label, 'Wrong Part Received');

  const summary = formatIqcRejectionSummary(raw, 'Cracked housing', 'GRN-1001');
  assert.equal(
    summary,
    'Wrong Part Received (5 Pcs), Damage (2 Pcs), Note: Cracked housing [GRN-1001]'
  );

  const details = iqcRowToRejectionDetails({
    rejections_json: raw,
    remarks: 'Cracked housing',
    rejected_qty: 7,
    grn_no: 'GRN-1001',
    inspected_by: 'Inspector',
    created_at: new Date('2026-12-17T10:00:00Z'),
  });
  assert.equal(details.length, 2);
  assert.equal(details[0].reason, 'Wrong Part Received');
  assert.equal(details[0].remarks, 'Cracked housing');
  assert.equal(details[1].remarks, null);
});

test('GET /api/v1/live-inventory?stage=REJECTED includes IQC reasons and StockLedger fallback across sites', async () => {
  const p: any = db.prisma;

  p.liveInventory.findMany = async () => [
    {
      id: 'inv-rej-cen',
      itemId: 'it-1',
      warehouseId: 'wh-cen',
      stage: 'REJECTED',
      currentStock: 15,
      booked: 0,
      onHand: 15,
      subconQty: 0,
      reorderLevel: 0,
      maxLevel: 0,
      updatedAt: new Date('2026-12-17T11:00:00Z'),
      item: { itemCode: 'NOEM-0011', name: '4Way Valve', unit: 'Pcs', itemGroup: { name: 'NON OEM' } },
      warehouse: { name: 'Central Central Depot', siteId: 'site-cen', site: { name: 'Central' } },
    },
    {
      id: 'inv-rej-sub',
      itemId: 'it-2',
      warehouseId: 'wh-sub',
      stage: 'REJECTED',
      currentStock: 3,
      booked: 0,
      onHand: 3,
      subconQty: 0,
      reorderLevel: 0,
      maxLevel: 0,
      updatedAt: new Date('2026-12-17T11:30:00Z'),
      item: { itemCode: 'OEM-0100', name: 'Seal Kit', unit: 'Kit', itemGroup: { name: 'OEM' } },
      warehouse: { name: 'Bhowra Store', siteId: 'site-bhowra', site: { name: 'BHOWRA' } },
    },
  ];

  p.$queryRaw = async () => [
    {
      item_id: 'it-1',
      warehouse_id: 'wh-cen',
      grn_no: 'GRN-655449',
      rejected_qty: 5,
      rejections_json: JSON.stringify([{ reason_id: '1', reason_label: 'Wrong Part Received', qty: 5, unit: 'Pcs' }]),
      remarks: '',
      inspected_by: 'Kanhiya kumar',
      created_at: new Date('2026-12-15T14:38:14Z'),
    },
    {
      item_id: 'it-1',
      warehouse_id: 'wh-cen',
      grn_no: 'GRN-141342-5',
      rejected_qty: 10,
      rejections_json: JSON.stringify([{ reason_id: '2', reason_label: 'Bend', qty: 10, unit: 'Pcs' }]),
      remarks: 'Bent stem',
      inspected_by: 'saurav',
      created_at: new Date('2026-12-14T19:20:46Z'),
    },
  ];

  p.stockLedger.findMany = async () => [
    {
      itemId: 'it-2',
      warehouseId: 'wh-sub',
      qtyChange: 3,
      refType: 'LIVE_INVENTORY',
      refNo: null,
      reason: 'Corroded gasket during site check',
      actor: 'Storekeeper',
      createdAt: new Date('2026-12-17T11:25:00Z'),
    },
  ];

  const req = new NextRequest('http://localhost/api/v1/live-inventory?stage=REJECTED');
  const res = await getLiveInventory(req);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.data.length, 2);

  const cenRow = body.data.find((d: any) => d.id === 'inv-rej-cen');
  assert.equal(cenRow.rejection_reasons.length, 2);
  assert.equal(cenRow.rejection_reasons[0].reason, 'Wrong Part Received');
  assert.equal(cenRow.rejection_reasons[1].reason, 'Bend');
  assert.match(cenRow.rejection_reason, /Wrong Part Received \(5 Pcs\) \[GRN-655449\]/);
  assert.match(cenRow.rejection_reason, /Bend \(10 Pcs\), Note: Bent stem \[GRN-141342-5\]/);

  const subRow = body.data.find((d: any) => d.id === 'inv-rej-sub');
  assert.equal(subRow.rejection_reasons.length, 1);
  assert.equal(subRow.rejection_reasons[0].reason, 'Corroded gasket during site check');
  assert.match(subRow.rejection_reason, /Corroded gasket during site check/);
});

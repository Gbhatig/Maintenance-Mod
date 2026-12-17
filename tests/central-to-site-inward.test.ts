import './helpers/alias';
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { db } from './helpers/prisma-mock';
import { POST as approveTxn } from '../src/app/api/v1/transactions/[id]/approve/route';
import { POST as createTxn } from '../src/app/api/v1/transactions/route';
import { resolvePermissionContext } from '../src/lib/request-user';

let origStockTransfer: any;
let origQueryRaw: any;
let origCount: any;
let origCreate: any;

beforeEach(() => {
  const s = db.state;
  s.inventory = new Map();
  s.ledger = [];
  s.txns = new Map();
  s.items = new Map([['it-1', { id: 'it-1', itemCode: 'ITM-1', name: 'Leaf', itemType: 'RAW_MATERIAL', unit: 'Pcs' }]]);
  s.pos = new Map();
  s.warehouses = new Map([
    ['wh-cen', { id: 'wh-cen', siteId: 'site-cen', orgRole: 'CENTRAL', isStockHolding: true, isDeleted: false, site: { siteType: 'CENTRAL' } }],
    ['wh-sub', { id: 'wh-sub', siteId: 'site-sub', orgRole: 'SUB_WAREHOUSE', isStockHolding: true, isDeleted: false, site: { siteType: 'SUB_SITE' } }],
  ]);

  const p: any = db.prisma;
  origStockTransfer = p.stockTransfer;
  origQueryRaw = p.$queryRaw;
  origCount = p.inventoryTransaction.count;
  origCreate = p.inventoryTransaction.create;
  p.inventoryTransaction.create = async ({ data }: any) => {
    const row = { id: 'tx-created-' + (s.txns.size + 1), ...data, createdAt: new Date() };
    s.txns.set(row.id, row);
    return row;
  };
});

afterEach(() => {
  const p: any = db.prisma;
  p.stockTransfer = origStockTransfer;
  p.$queryRaw = origQueryRaw;
  p.inventoryTransaction.count = origCount;
  p.inventoryTransaction.create = origCreate;
});

test('site inward of Central dispatch succeeds once Central approves dispatch and marks transfer COMPLETED', async () => {
  const s = db.state;
  const p: any = db.prisma;

  s.txns.set('out-1', {
    id: 'out-1',
    direction: 'OUTWARD',
    grnNo: 'MRN-1001-1',
    mrnType: 'Site Store',
    srcWarehouseId: 'wh-cen',
    destWarehouseId: 'wh-sub',
    itemId: 'it-1',
    qty: 10,
    unit: 'Pcs',
    status: 'PENDING',
  });
  s.txns.set('in-1', {
    id: 'in-1',
    direction: 'INWARD',
    grnNo: 'GRN-1001-1',
    mrnType: 'CENTRAL_TRANSFER',
    salesOrder: 'MRN-1001-1',
    srcWarehouseId: 'wh-cen',
    destWarehouseId: 'wh-sub',
    itemId: 'it-1',
    qty: 10,
    unit: 'Pcs',
    status: 'PENDING',
  });

  const transfers = new Map([
    [
      'trf-1',
      {
        id: 'trf-1',
        transferNo: 'TRF-1',
        srcWarehouseId: 'wh-cen',
        destWarehouseId: 'wh-sub',
        status: 'APPROVED',
        lines: [{ itemId: 'it-1', qty: 10 }],
      },
    ],
  ]);

  p.inventoryTransaction.count = async ({ where }: any = {}) =>
    [...s.txns.values()].filter((t) => {
      if (where?.direction && t.direction !== where.direction) return false;
      if (where?.mrnType && t.mrnType !== where.mrnType) return false;
      if (where?.srcWarehouseId && t.srcWarehouseId !== where.srcWarehouseId) return false;
      if (where?.destWarehouseId && t.destWarehouseId !== where.destWarehouseId) return false;
      if (where?.grnNo?.startsWith && !(t.grnNo || '').startsWith(where.grnNo.startsWith)) return false;
      if (where?.status?.not && t.status === where.status.not) return false;
      return true;
    }).length;

  p.stockTransfer = {
    findMany: async ({ where }: any = {}) =>
      [...transfers.values()].filter(
        (tr) =>
          (!where?.srcWarehouseId || tr.srcWarehouseId === where.srcWarehouseId) &&
          (!where?.destWarehouseId || tr.destWarehouseId === where.destWarehouseId) &&
          (!where?.status || tr.status === where.status)
      ),
    update: async ({ where, data }: any) => {
      const tr = transfers.get(where.id)!;
      Object.assign(tr, data);
      return tr;
    },
  };

  // Before Central approves MRN-1001-1, site receipt is blocked with 400 DISPATCH_NOT_APPROVED
  const blocked = await approveTxn(
    new NextRequest('http://localhost/api/v1/transactions/in-1/approve', { method: 'POST' }),
    { params: { id: 'in-1' } }
  );
  assert.equal(blocked.status, 400);

  // Central approves outward dispatch
  s.txns.get('out-1').status = 'APPROVED';

  // Site approves inward receipt -> stock added to wh-sub and StockTransfer marked COMPLETED
  const ok = await approveTxn(
    new NextRequest('http://localhost/api/v1/transactions/in-1/approve', { method: 'POST' }),
    { params: { id: 'in-1' } }
  );
  assert.equal(ok.status, 200);
  assert.equal(s.txns.get('in-1').status, 'APPROVED');
  assert.equal(s.inventory.get('it-1|wh-sub|RM')?.currentStock, 10);
  assert.equal(transfers.get('trf-1')?.status, 'COMPLETED');
});

test('POST /api/v1/transactions allows CENTRAL_TRANSFER inward to site from approved Central dispatch and blocks direct vendor inward to site', async () => {
  const s = db.state;
  const p: any = db.prisma;

  s.txns.set('out-approved', {
    id: 'out-approved',
    direction: 'OUTWARD',
    grnNo: 'MRN-2001',
    srcWarehouseId: 'wh-cen',
    destWarehouseId: 'wh-sub',
    itemId: 'it-1',
    qty: 5,
    status: 'APPROVED',
  });

  p.$queryRaw = async (strings: TemplateStringsArray) => {
    const sql = strings.join(' ');
    if (sql.includes('SELECT w.id, w.org_role')) {
      return [{ id: 'wh-sub', org_role: 'SUB_WAREHOUSE', is_stock_holding: true, site_type: 'SUB_SITE' }];
    }
    if (sql.includes('SELECT COUNT(*) as cnt')) {
      return [{ cnt: 1 }];
    }
    return [];
  };

  const directBlocked = await createTxn(
    new NextRequest('http://localhost/api/v1/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        direction: 'INWARD',
        partner_name: 'Vendor X',
        dest_warehouse_id: 'wh-sub',
        item_id: 'it-1',
        qty: 5,
      }),
    })
  );
  assert.equal(directBlocked.status, 403);

  const transferOk = await createTxn(
    new NextRequest('http://localhost/api/v1/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        direction: 'INWARD',
        mrn_type: 'CENTRAL_TRANSFER',
        partner_name: 'Central Depot',
        sales_order: 'MRN-2001',
        src_warehouse_id: 'wh-cen',
        dest_warehouse_id: 'wh-sub',
        item_id: 'it-1',
        qty: 5,
      }),
    })
  );
  assert.equal(transferOk.status, 200);
});

test('resolvePermissionContext does not restrict Admin even when AUTH_ENFORCE=false', () => {
  const saved = process.env.AUTH_ENFORCE;
  process.env.AUTH_ENFORCE = 'false';
  try {
    const req = new NextRequest('http://localhost/api/v1/transactions/x/approve', {
      method: 'POST',
      headers: {
        'x-user-id': 'u-admin',
        'x-user-role': 'Admin',
        'x-employee-user-id': 'eu-1',
      },
    });
    assert.equal(
      resolvePermissionContext(req, { siteId: 'site-sub', moduleKey: 'INVENTORY_LIVE', capability: 'canPostStockMovement' }),
      undefined
    );
  } finally {
    process.env.AUTH_ENFORCE = saved;
  }
});

test('POST /api/v1/transactions refuses a site receipt above what Central dispatched, or a second receipt of the same dispatch', async () => {
  const s = db.state;
  const p: any = db.prisma;

  s.txns.set('out-approved-2', {
    id: 'out-approved-2',
    direction: 'OUTWARD',
    grnNo: 'MRN-3001',
    srcWarehouseId: 'wh-cen',
    destWarehouseId: 'wh-sub',
    itemId: 'it-1',
    qty: 5,
    status: 'APPROVED',
  });

  p.$queryRaw = async (strings: TemplateStringsArray) => {
    const sql = strings.join(' ');
    if (sql.includes('SELECT w.id, w.org_role')) {
      return [{ id: 'wh-sub', org_role: 'SUB_WAREHOUSE', is_stock_holding: true, site_type: 'SUB_SITE' }];
    }
    if (sql.includes('SELECT COUNT(*) as cnt')) return [{ cnt: 1 }];
    return [];
  };

  const receive = (qty: number, itemId = 'it-1') =>
    createTxn(
      new NextRequest('http://localhost/api/v1/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          direction: 'INWARD',
          mrn_type: 'CENTRAL_TRANSFER',
          partner_name: 'Central Depot',
          sales_order: 'MRN-3001',
          src_warehouse_id: 'wh-cen',
          dest_warehouse_id: 'wh-sub',
          item_id: itemId,
          qty,
        }),
      })
    );

  const tooMuch = await receive(1000);
  assert.equal(tooMuch.status, 400);
  assert.equal((await tooMuch.json()).error.code, 'RECEIPT_EXCEEDS_DISPATCH');

  const wrongItem = await receive(1, 'it-other');
  assert.equal(wrongItem.status, 400);

  const first = await receive(5);
  assert.equal(first.status, 200);

  const again = await receive(5);
  assert.equal(again.status, 400);
  assert.equal((await again.json()).error.code, 'RECEIPT_EXCEEDS_DISPATCH');
});

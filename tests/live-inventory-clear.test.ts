import './helpers/alias';
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { db } from './helpers/prisma-mock';
import { canClearLiveInventory } from '../src/lib/site-helpers';
import { DELETE as clearLiveInventory } from '../src/app/api/v1/live-inventory/route';

const del = (url: string) =>
  new NextRequest(`http://localhost${url}`, {
    method: 'DELETE',
    headers: { 'x-user-role': 'admin', 'x-user-name': 'Tester' },
  });

let sitesStore: Map<string, any>;
let origSite: any;
let origWh: any;
let origInv: any;
let origLedger: any;
let origTx: any;

beforeEach(() => {
  const s = db.state;
  s.inventory = new Map([
    ['i1|wh-cen|RM', { id: 'inv-1', itemId: 'i1', warehouseId: 'wh-cen', stage: 'RM', currentStock: 10 }],
    ['i1|wh-sub|RM', { id: 'inv-2', itemId: 'i1', warehouseId: 'wh-sub', stage: 'RM', currentStock: 5 }],
  ]);
  s.ledger = [];
  s.warehouses = new Map([
    ['wh-cen', { id: 'wh-cen', siteId: 'site-cen', orgRole: 'CENTRAL', isDeleted: false }],
    ['wh-sub', { id: 'wh-sub', siteId: 'site-sub', orgRole: 'SUB_WAREHOUSE', isDeleted: false }],
  ]);

  sitesStore = new Map([
    ['site-hq', { id: 'site-hq', siteType: 'HQ', isGlobal: true, isDeleted: false }],
    ['site-cen', { id: 'site-cen', siteType: 'CENTRAL', isGlobal: false, isDeleted: false }],
    ['site-sub', { id: 'site-sub', siteType: 'SUB_SITE', isGlobal: false, isDeleted: false }],
  ]);

  const p: any = db.prisma;
  origSite = p.site;
  origWh = p.warehouse;
  origInv = p.liveInventory;
  origLedger = p.stockLedger;
  origTx = p.$transaction;

  p.$transaction = async (fn: (tx: any) => Promise<any>) => fn(p);

  p.stockLedger = {
    ...origLedger,
    createMany: async ({ data }: any) => {
      s.ledger.push(...data);
      return { count: data.length };
    },
  };

  p.site = {
    findUnique: async ({ where }: any) => sitesStore.get(where.id) ?? null,
  };

  p.warehouse = {
    findMany: async ({ where }: any = {}) => {
      const all = [...s.warehouses.values()].map((w) => ({
        ...w,
        site: sitesStore.get(w.siteId) ?? null,
      }));
      return all.filter((w) => {
        if (where?.isDeleted === false && w.isDeleted) return false;
        if (where?.id?.in && !where.id.in.includes(w.id)) return false;
        if (where?.siteId && w.siteId !== where.siteId) return false;
        if (where?.OR) {
          const matchesOr = where.OR.some((cond: any) => {
            if (cond.orgRole && w.orgRole === cond.orgRole) return true;
            if (cond.site?.siteType) {
              const allowed = typeof cond.site.siteType === 'string'
                ? [cond.site.siteType]
                : cond.site.siteType.in || [];
              if (w.site && allowed.includes(w.site.siteType) && (!cond.site.isDeleted || !w.site.isDeleted)) {
                return true;
              }
            }
            return false;
          });
          if (!matchesOr) return false;
        }
        return true;
      });
    },
  };

  p.liveInventory = {
    ...origInv,
    deleteMany: async ({ where }: any = {}) => {
      let count = 0;
      for (const [k, row] of s.inventory.entries()) {
        if (where?.stage && row.stage !== where.stage) continue;
        if (where?.warehouseId) {
          if (typeof where.warehouseId === 'string' && row.warehouseId !== where.warehouseId) continue;
          if (where.warehouseId.in && !where.warehouseId.in.includes(row.warehouseId)) continue;
        }
        s.inventory.delete(k);
        count++;
      }
      return { count };
    },
  };
});

afterEach(() => {
  const p: any = db.prisma;
  p.site = origSite;
  p.warehouse = origWh;
  p.liveInventory = origInv;
  p.stockLedger = origLedger;
  p.$transaction = origTx;
});

test('canClearLiveInventory allows Central and HQ and hides Clear Data on sub-sites', () => {
  const hqSite = { id: 'site-hq', site_type: 'HQ', is_global: true };
  const cenSite = { id: 'site-cen', site_type: 'CENTRAL', is_global: false };
  const subSite = { id: 'site-sub', site_type: 'SUB_SITE', is_global: false };
  const warehouses = [
    { id: 'wh-cen', org_role: 'CENTRAL', site: cenSite },
    { id: 'wh-sub', org_role: 'SUB_WAREHOUSE', site: subSite },
  ];

  assert.equal(canClearLiveInventory('site-hq', hqSite, 'ALL', warehouses), true);
  assert.equal(canClearLiveInventory('site-cen', cenSite, 'ALL', warehouses), true);
  assert.equal(canClearLiveInventory('site-cen', cenSite, 'wh-cen', warehouses), true);
  assert.equal(canClearLiveInventory('site-sub', subSite, 'ALL', warehouses), false);
  assert.equal(canClearLiveInventory('site-sub', subSite, 'wh-sub', warehouses), false);
  assert.equal(canClearLiveInventory('ALL', null, 'wh-sub', warehouses), false);
  assert.equal(canClearLiveInventory('ALL', null, 'wh-cen', warehouses), true);
  assert.equal(canClearLiveInventory('site-sub', null, 'ALL', warehouses), false);
});

test('DELETE /api/v1/live-inventory rejects sub-site and sub-site warehouse with 403', async () => {
  const resSite = await clearLiveInventory(del('/api/v1/live-inventory?stage=RM&site_id=site-sub'));
  assert.equal(resSite.status, 403);
  assert.equal(db.state.inventory.size, 2);

  const resWh = await clearLiveInventory(del('/api/v1/live-inventory?stage=RM&warehouse_id=wh-sub'));
  assert.equal(resWh.status, 403);
  assert.equal(db.state.inventory.size, 2);
});

test('DELETE /api/v1/live-inventory clears only Central inventory for Central, HQ, and unfiltered stage clear', async () => {
  const resCentral = await clearLiveInventory(del('/api/v1/live-inventory?stage=RM&site_id=site-cen'));
  assert.equal(resCentral.status, 200);
  assert.equal((await resCentral.json()).count, 1);
  assert.equal(db.state.inventory.has('i1|wh-cen|RM'), false);
  assert.equal(db.state.inventory.has('i1|wh-sub|RM'), true);

  // Restore Central row and verify HQ also clears only Central
  db.state.inventory.set('i1|wh-cen|RM', {
    id: 'inv-1',
    itemId: 'i1',
    warehouseId: 'wh-cen',
    stage: 'RM',
    currentStock: 10,
  });
  const resHq = await clearLiveInventory(del('/api/v1/live-inventory?stage=RM&site_id=site-hq'));
  assert.equal(resHq.status, 200);
  assert.equal((await resHq.json()).count, 1);
  assert.equal(db.state.inventory.has('i1|wh-cen|RM'), false);
  assert.equal(db.state.inventory.has('i1|wh-sub|RM'), true);

  // Restore Central row and verify unfiltered stage=RM clear still leaves sub-site untouched
  db.state.inventory.set('i1|wh-cen|RM', {
    id: 'inv-1',
    itemId: 'i1',
    warehouseId: 'wh-cen',
    stage: 'RM',
    currentStock: 10,
  });
  const resAll = await clearLiveInventory(del('/api/v1/live-inventory?stage=RM'));
  assert.equal(resAll.status, 200);
  assert.equal((await resAll.json()).count, 1);
  assert.equal(db.state.inventory.has('i1|wh-sub|RM'), true);
});

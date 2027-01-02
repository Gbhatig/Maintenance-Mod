import './helpers/alias';
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { db } from './helpers/prisma-mock';
import { DELETE as deleteSite } from '../src/app/api/v1/sites/[id]/route';

const del = (url: string) => new NextRequest(`http://localhost${url}`, { method: 'DELETE' });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

let sitesStore: Map<string, any>;
let employeeSitesStore: any[];
let origSite: any;
let origWh: any;
let origMachine: any;
let origEmpSite: any;
let origTx: any;

beforeEach(() => {
  const s = db.state;
  s.inventory = new Map();
  s.ledger = [];
  s.warehouses = new Map();
  s.machines = new Map();

  sitesStore = new Map([
    ['s-devra', { id: 's-devra', name: 'devra site', isDeleted: false, parentSiteId: null }],
  ]);
  employeeSitesStore = [];

  const p: any = db.prisma;
  origSite = p.site;
  origWh = p.warehouse;
  origMachine = p.machine;
  origEmpSite = p.employeeSite;
  origTx = p.$transaction;

  p.$transaction = async (fn: (tx: any) => Promise<any>) => fn(p);

  p.site = {
    findUnique: async ({ where, include }: any) => {
      const row = sitesStore.get(where.id);
      if (!row) return null;
      const out = { ...row };
      if (include?._count?.select) {
        const activeWh = [...s.warehouses.values()].filter(
          (w) => w.siteId === row.id && !w.isDeleted
        ).length;
        const activeMc = [...s.machines.values()].filter(
          (m) => m.siteId === row.id && !m.isDeleted
        ).length;
        const activeEmp = employeeSitesStore.filter((e) => e.siteId === row.id).length;
        out._count = { warehouses: activeWh, machines: activeMc, employees: activeEmp };
      }
      return out;
    },
    updateMany: async ({ where, data }: any) => {
      let count = 0;
      for (const row of sitesStore.values()) {
        if (where.parentSiteId && row.parentSiteId === where.parentSiteId) {
          Object.assign(row, data);
          count++;
        }
      }
      return { count };
    },
    update: async ({ where, data }: any) => {
      const row = sitesStore.get(where.id);
      Object.assign(row, data);
      return row;
    },
  };

  p.warehouse = {
    findMany: async ({ where }: any = {}) =>
      [...s.warehouses.values()].filter(
        (w) =>
          (!where?.siteId || w.siteId === where.siteId) &&
          (where?.isDeleted === false ? !w.isDeleted : true)
      ),
    updateMany: async ({ where, data }: any) => {
      let count = 0;
      for (const w of s.warehouses.values()) {
        if (w.siteId === where.siteId && (!where.isDeleted === undefined || w.isDeleted === where.isDeleted)) {
          Object.assign(w, data);
          count++;
        }
      }
      return { count };
    },
  };

  p.machine = {
    updateMany: async ({ where, data }: any) => {
      let count = 0;
      for (const m of s.machines.values()) {
        if (m.siteId === where.siteId && !m.isDeleted) {
          Object.assign(m, data);
          count++;
        }
      }
      return { count };
    },
  };

  p.employeeSite = {
    deleteMany: async ({ where }: any) => {
      const before = employeeSitesStore.length;
      employeeSitesStore = employeeSitesStore.filter((e) => e.siteId !== where.siteId);
      return { count: before - employeeSitesStore.length };
    },
  };
});

afterEach(() => {
  const p: any = db.prisma;
  p.site = origSite;
  p.warehouse = origWh;
  p.machine = origMachine;
  p.employeeSite = origEmpSite;
  p.$transaction = origTx;
});

test('DELETE /api/v1/sites/[id] ignores soft-deleted dependents and deletes site', async () => {
  db.state.warehouses.set('w-old', { id: 'w-old', siteId: 's-devra', isDeleted: true });
  db.state.machines.set('m-old', { id: 'm-old', siteId: 's-devra', isDeleted: true });

  const res = await deleteSite(del('/api/v1/sites/s-devra'), ctx('s-devra'));
  assert.equal(res.status, 204);
  assert.equal(sitesStore.get('s-devra').isDeleted, true);
});

test('DELETE /api/v1/sites/[id] blocks active dependents with 409 and force=true liquidates stock + deletes', async () => {
  db.state.warehouses.set('w-devra', { id: 'w-devra', siteId: 's-devra', isDeleted: false });
  db.state.inventory.set('i1|w-devra|RM', {
    id: 'inv-1',
    itemId: 'i1',
    warehouseId: 'w-devra',
    stage: 'RM',
    currentStock: 500,
    onHand: 500,
    booked: 0,
  });

  const blocked = await deleteSite(del('/api/v1/sites/s-devra'), ctx('s-devra'));
  assert.equal(blocked.status, 409);
  const blockedBody = await blocked.json();
  assert.equal(blockedBody.error.code, 'HAS_DEPENDENTS');
  assert.equal(blockedBody.error.dependents.warehouses, 1);

  const forced = await deleteSite(del('/api/v1/sites/s-devra?force=true'), ctx('s-devra'));
  assert.equal(forced.status, 204);
  assert.equal(sitesStore.get('s-devra').isDeleted, true);
  assert.equal(db.state.warehouses.get('w-devra').isDeleted, true);
  assert.equal(db.state.inventory.get('i1|w-devra|RM').currentStock, 0);
  assert.equal(db.state.ledger.length, 1);
  assert.equal(db.state.ledger[0].qtyChange, -500);
});

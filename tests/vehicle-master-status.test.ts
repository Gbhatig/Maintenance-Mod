import './helpers/alias';
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { db } from './helpers/prisma-mock';
import { GET as getVehicles, POST as createVehicle } from '../src/app/api/v1/vehicles/route';
import { PATCH as patchVehicle } from '../src/app/api/v1/vehicles/[id]/route';
import { GET as getVehicleStatusLogs } from '../src/app/api/v1/vehicles/[id]/status-logs/route';

let vehiclesStore: Map<string, any>;
let statusLogsStore: any[];
let sitesStore: Map<string, any>;

let origVehicle: any;
let origStatusLog: any;
let origSite: any;
let origTx: any;

beforeEach(() => {
  vehiclesStore = new Map([
    [
      'veh-1',
      {
        id: 'veh-1',
        vehicleNumber: 'JH10-AB-1001',
        name: 'Excavator 01',
        model: 'CAT 320D',
        type: 'EXCAVATOR',
        siteId: 'site-sub',
        currentMeterReading: 1200,
        meterUnit: 'HOURS',
        status: 'ACTIVE',
        isDeleted: false,
      },
    ],
  ]);
  statusLogsStore = [];
  sitesStore = new Map([
    ['site-hq', { id: 'site-hq', name: 'HQ', code: 'STE-0010', siteType: 'HQ', isGlobal: true }],
    ['site-cen', { id: 'site-cen', name: 'Central', code: 'STE-0003', siteType: 'CENTRAL', isGlobal: false }],
    ['site-sub', { id: 'site-sub', name: 'BHOWRA', code: 'STE-0005', siteType: 'SUB_SITE', isGlobal: false }],
  ]);

  const p: any = db.prisma;
  origVehicle = p.vehicle;
  origStatusLog = p.vehicleStatusLog;
  origSite = p.site;
  origTx = p.$transaction;

  p.$transaction = async (fn: (tx: any) => Promise<any>) => fn(p);

  p.site = {
    findUnique: async ({ where }: any) => sitesStore.get(where.id) ?? null,
  };

  p.vehicle = {
    findMany: async ({ where }: any = {}) =>
      [...vehiclesStore.values()]
        .filter((v) => {
          if (where?.isDeleted === false && v.isDeleted) return false;
          if (where?.siteId && v.siteId !== where.siteId) return false;
          if (where?.status && v.status !== where.status) return false;
          return true;
        })
        .map((v) => ({ ...v, site: v.siteId ? sitesStore.get(v.siteId) || null : null })),
    findUnique: async ({ where }: any) => {
      const v = vehiclesStore.get(where.id);
      if (!v) return null;
      return { ...v, site: v.siteId ? sitesStore.get(v.siteId) || null : null };
    },
    create: async ({ data }: any) => {
      const duplicate = [...vehiclesStore.values()].find(
        (v) => v.vehicleNumber === data.vehicleNumber
      );
      if (duplicate) {
        throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
      }
      const created = {
        id: `veh-${vehiclesStore.size + 1}`,
        status: 'ACTIVE',
        isDeleted: false,
        ...data,
      };
      vehiclesStore.set(created.id, created);
      return { ...created, site: created.siteId ? sitesStore.get(created.siteId) || null : null };
    },
    update: async ({ where, data }: any) => {
      const existing = vehiclesStore.get(where.id);
      if (!existing) throw Object.assign(new Error('Not found'), { code: 'P2025' });
      const updated = { ...existing, ...data };
      vehiclesStore.set(where.id, updated);
      return { ...updated, site: updated.siteId ? sitesStore.get(updated.siteId) || null : null };
    },
  };

  p.vehicleStatusLog = {
    create: async ({ data }: any) => {
      const row = { id: `vlog-${statusLogsStore.length + 1}`, ...data, createdAt: new Date() };
      statusLogsStore.unshift(row);
      return row;
    },
    findMany: async ({ where }: any = {}) =>
      statusLogsStore.filter((l) => !where?.vehicleId || l.vehicleId === where.vehicleId),
  };
});

afterEach(() => {
  const p: any = db.prisma;
  p.vehicle = origVehicle;
  p.vehicleStatusLog = origStatusLog;
  p.site = origSite;
  p.$transaction = origTx;
});

test('POST /api/v1/vehicles requires vehicle_number and starting meter reading', async () => {
  const missingNum = await createVehicle(
    new NextRequest('http://localhost/api/v1/vehicles', {
      method: 'POST',
      headers: { 'x-user-role': 'admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ vehicle_number: '   ', current_meter_reading: 100 }),
    })
  );
  assert.equal(missingNum.status, 400);

  const missingMeter = await createVehicle(
    new NextRequest('http://localhost/api/v1/vehicles', {
      method: 'POST',
      headers: { 'x-user-role': 'admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ vehicle_number: 'V-900', current_meter_reading: '' }),
    })
  );
  assert.equal(missingMeter.status, 400);

  const negativeMeter = await createVehicle(
    new NextRequest('http://localhost/api/v1/vehicles', {
      method: 'POST',
      headers: { 'x-user-role': 'admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({ vehicle_number: 'V-900', current_meter_reading: -5 }),
    })
  );
  assert.equal(negativeMeter.status, 400);

  const ok = await createVehicle(
    new NextRequest('http://localhost/api/v1/vehicles', {
      method: 'POST',
      headers: { 'x-user-role': 'admin', 'x-user-name': 'Site Manager', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vehicle_number: 'v-900',
        name: 'Dumper 9',
        site_id: 'site-sub',
        current_meter_reading: 250,
      }),
    })
  );
  assert.equal(ok.status, 201);
  const body = await ok.json();
  assert.equal(body.data.vehicleNumber, 'V-900');
  assert.equal(body.data.currentMeterReading, 250);
  assert.equal(statusLogsStore.length, 1);
  assert.equal(statusLogsStore[0].newStatus, 'ACTIVE');
});

test('PATCH /api/v1/vehicles/[id] lets any site edit vehicle, restricts Active/Inactive to HQ, and logs status transitions', async () => {
  // Any site can edit details
  const editRes = await patchVehicle(
    new NextRequest('http://localhost/api/v1/vehicles/veh-1', {
      method: 'PATCH',
      headers: { 'x-user-role': 'manager', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vehicle_number: 'JH10-AB-1002',
        name: 'Excavator Updated',
        model: 'CAT 330',
        current_meter_reading: 1350,
      }),
    }),
    { params: { id: 'veh-1' } }
  );
  assert.equal(editRes.status, 200);
  const edited = (await editRes.json()).data;
  assert.equal(edited.vehicleNumber, 'JH10-AB-1002');
  assert.equal(edited.name, 'Excavator Updated');
  assert.equal(edited.currentMeterReading, 1350);

  // Sub-site cannot make vehicle Non-Active
  const subSiteToggle = await patchVehicle(
    new NextRequest('http://localhost/api/v1/vehicles/veh-1', {
      method: 'PATCH',
      headers: { 'x-user-role': 'admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'INACTIVE',
        status_reason: 'Try from sub-site',
        caller_site_id: 'site-sub',
      }),
    }),
    { params: { id: 'veh-1' } }
  );
  assert.equal(subSiteToggle.status, 403);

  // HQ marks vehicle Non-Active -> succeeds & logs transition
  const hqDeactivate = await patchVehicle(
    new NextRequest('http://localhost/api/v1/vehicles/veh-1', {
      method: 'PATCH',
      headers: { 'x-user-role': 'admin', 'x-user-name': 'HQ Admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'INACTIVE',
        status_reason: 'Engine overhaul',
        caller_site_id: 'site-hq',
      }),
    }),
    { params: { id: 'veh-1' } }
  );
  assert.equal(hqDeactivate.status, 200);
  assert.equal((await hqDeactivate.json()).data.status, 'INACTIVE');

  // HQ re-activates vehicle -> succeeds & logs transition
  const hqActivate = await patchVehicle(
    new NextRequest('http://localhost/api/v1/vehicles/veh-1', {
      method: 'PATCH',
      headers: { 'x-user-role': 'admin', 'x-user-name': 'HQ Admin', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'ACTIVE',
        status_reason: 'Overhaul completed',
        caller_site_id: 'site-hq',
      }),
    }),
    { params: { id: 'veh-1' } }
  );
  assert.equal(hqActivate.status, 200);
  assert.equal((await hqActivate.json()).data.status, 'ACTIVE');

  // Check status logs endpoint
  const logsRes = await getVehicleStatusLogs(
    new NextRequest('http://localhost/api/v1/vehicles/veh-1/status-logs'),
    { params: { id: 'veh-1' } }
  );
  assert.equal(logsRes.status, 200);
  const logsJson = await logsRes.json();
  assert.equal(logsJson.data.length, 2);
  assert.equal(logsJson.data[0].previousStatus, 'INACTIVE');
  assert.equal(logsJson.data[0].newStatus, 'ACTIVE');
  assert.equal(logsJson.data[0].reason, 'Overhaul completed');
  assert.equal(logsJson.data[1].previousStatus, 'ACTIVE');
  assert.equal(logsJson.data[1].newStatus, 'INACTIVE');
  assert.equal(logsJson.data[1].reason, 'Engine overhaul');

  // HQ GET /api/v1/vehicles?site_id=site-hq returns vehicles across all sites
  const hqGetRes = await getVehicles(
    new NextRequest('http://localhost/api/v1/vehicles?site_id=site-hq')
  );
  assert.equal(hqGetRes.status, 200);
  const hqGetJson = await hqGetRes.json();
  assert.equal(hqGetJson.data.length, 1);
});

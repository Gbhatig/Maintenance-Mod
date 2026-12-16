import './helpers/alias';
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { db } from './helpers/prisma-mock';
import { parseAuditJson, recordAuditLog } from '../src/lib/audit-log';
import { GET as getAuditLogs } from '../src/app/api/v1/audit-logs/route';

let origUser: any;
let origEmpUser: any;
let origAuditLog: any;
let origAccessAuditLog: any;
let origStockLedger: any;
let origWarehouse: any;

beforeEach(() => {
  const p: any = db.prisma;
  origUser = p.user;
  origEmpUser = p.employeeUser;
  origAuditLog = p.auditLog;
  origAccessAuditLog = p.accessAuditLog;
  origStockLedger = p.stockLedger;
  origWarehouse = p.warehouse;

  const siteA = { id: 'site-a', code: 'STE-A', name: 'Site Alpha', siteType: 'SUB_SITE', isGlobal: false, isDeleted: false };
  const siteCen = { id: 'site-cen', code: 'STE-C', name: 'Central Hub', siteType: 'CENTRAL', isGlobal: false, isDeleted: false };

  const usersData = [
    {
      id: 'u-1',
      username: 'alice',
      employeeId: 'emp-1',
      lastLoginAt: new Date('2026-12-16T10:00:00Z'),
      isLocked: false,
      createdAt: new Date('2026-12-01T00:00:00Z'),
      employee: {
        id: 'emp-1',
        empCode: 'EMP-01',
        name: 'Alice Store',
        email: 'alice@example.com',
        status: 'ACTIVE',
        role: { name: 'Storekeeper' },
        department: { name: 'Store' },
        sites: [{ site: siteA }],
      },
    },
    {
      id: 'u-2',
      username: 'bob',
      employeeId: 'emp-2',
      lastLoginAt: new Date('2026-12-16T09:00:00Z'),
      isLocked: false,
      createdAt: new Date('2026-12-01T00:00:00Z'),
      employee: {
        id: 'emp-2',
        empCode: 'EMP-02',
        name: 'Bob Central',
        email: 'bob@example.com',
        status: 'ACTIVE',
        role: { name: 'Manager' },
        department: { name: 'Store' },
        sites: [{ site: siteCen }],
      },
    },
  ];

  const auditLogsData = [
    {
      id: 'al-1',
      entityName: 'USER_SESSION',
      entityId: 'u-1',
      action: 'LOGIN',
      actorId: 'u-1',
      diff: JSON.stringify({ username: 'alice', ip: '10.0.0.10', siteIds: ['site-a'], sites: [siteA] }),
      createdAt: new Date('2026-12-16T10:00:00Z'),
      actor: usersData[0],
    },
    {
      id: 'al-2',
      entityName: 'USER_SESSION',
      entityId: 'u-2',
      action: 'LOGIN_FAILED',
      actorId: 'u-2',
      diff: JSON.stringify({ username: 'bob', ip: '10.0.0.20', siteIds: ['site-cen'], sites: [siteCen], reason: 'Invalid password' }),
      createdAt: new Date('2026-12-16T09:00:00Z'),
      actor: usersData[1],
    },
  ];

  const iamLogsData = [
    {
      id: 'ial-1',
      employeeUserId: 'eu-1',
      siteId: 'site-a',
      action: 'PROVISIONED',
      actor: 'Admin',
      beforeState: '{}',
      afterState: JSON.stringify({ role: 'STORE_KEEPER' }),
      isDeleted: false,
      createdAt: new Date('2026-12-16T08:00:00Z'),
      site: siteA,
      employeeUser: {
        id: 'eu-1',
        employeeCode: 'EMP-01',
        username: 'alice',
        employeeId: 'emp-1',
        employee: { name: 'Alice Store' },
      },
    },
  ];

  const warehousesData = [
    { id: 'wh-a', name: 'Alpha WH', code: 'WH-A', siteId: 'site-a', site: siteA },
    { id: 'wh-c', name: 'Central WH', code: 'WH-C', siteId: 'site-cen', site: siteCen },
  ];

  const ledgerData = [
    {
      id: 'sl-1',
      itemId: 'it-1',
      warehouseId: 'wh-c',
      stage: 'RM',
      movementType: 'GRN',
      qtyChange: 25,
      balanceAfter: 25,
      refType: 'INVENTORY_TRANSACTION',
      refId: 'tx-1',
      refNo: 'GRN-001',
      reason: 'Vendor receipt',
      actor: 'Bob Central',
      createdAt: new Date('2026-12-16T11:00:00Z'),
    },
  ];

  p.user = {
    findMany: async () => usersData,
    findUnique: async ({ where }: any) => {
      const match = usersData.find((u) => u.id === where.id);
      if (!match) return null;
      return {
        ...match,
        employee: {
          sites: match.employee.sites.map((s) => ({ site: s.site })),
        },
      };
    },
  };
  p.employeeUser = {
    findMany: async () => [
      { id: 'eu-1', employeeId: 'emp-1', siteId: 'site-a', status: 'ACTIVE', site: siteA },
    ],
  };
  p.auditLog = {
    findMany: async () => auditLogsData,
    create: async ({ data }: any) => ({ id: 'al-new', ...data, createdAt: new Date() }),
  };
  p.accessAuditLog = {
    findMany: async () => iamLogsData,
  };
  p.stockLedger = {
    findMany: async () => ledgerData,
  };
  p.warehouse = {
    findMany: async () => warehousesData,
  };
});

afterEach(() => {
  const p: any = db.prisma;
  p.user = origUser;
  p.employeeUser = origEmpUser;
  p.auditLog = origAuditLog;
  p.accessAuditLog = origAccessAuditLog;
  p.stockLedger = origStockLedger;
  p.warehouse = origWarehouse;
});

test('parseAuditJson and recordAuditLog handle JSON payloads and DB errors safely', async () => {
  assert.deepEqual(parseAuditJson('{"ip":"1.2.3.4"}'), { ip: '1.2.3.4' });
  assert.deepEqual(parseAuditJson('not-json'), { raw: 'not-json' });
  assert.deepEqual(parseAuditJson(null), {});

  let created: any = null;
  await recordAuditLog(
    { auditLog: { create: async ({ data }: any) => (created = data) } },
    { entityName: 'USER_SESSION', entityId: 'u-1', action: 'LOGIN', actorId: 'u-1', diff: { ip: '127.0.0.1' } }
  );
  assert.equal(created.action, 'LOGIN');
  assert.equal(created.diff, '{"ip":"127.0.0.1"}');

  // Must not throw if db write fails
  const origErr = console.error;
  console.error = () => {};
  try {
    await recordAuditLog(
      { auditLog: { create: async () => { throw new Error('DB down'); } } },
      { entityName: 'USER_SESSION', entityId: 'u-1', action: 'LOGIN', actorId: 'u-1' }
    );
  } finally {
    console.error = origErr;
  }
});

test('GET /api/v1/audit-logs returns unified site-filtered events and user login directory', async () => {
  const savedAuth = process.env.AUTH_ENFORCE;
  process.env.AUTH_ENFORCE = 'false';
  try {
    const allRes = await getAuditLogs(new NextRequest('http://localhost/api/v1/audit-logs'));
    assert.equal(allRes.status, 200);
    const allJson = await allRes.json();
    assert.equal(allJson.data.events.length, 4);
    assert.equal(allJson.data.users.length, 2);
    assert.equal(allJson.data.summary.logged_in_users_count, 2);
    assert.equal(allJson.data.summary.failed_logins_count, 1);

    const aliceRow = allJson.data.users.find((u: any) => u.username === 'alice');
    assert.equal(aliceRow.login_count, 1);
    assert.equal(aliceRow.last_login_ip, '10.0.0.10');

    // Site filter to site-a returns only Alice's session & IAM events and Alice in users directory
    const siteARes = await getAuditLogs(new NextRequest('http://localhost/api/v1/audit-logs?site_id=site-a'));
    assert.equal(siteARes.status, 200);
    const siteAJson = await siteARes.json();
    assert.equal(siteAJson.data.events.length, 2);
    assert.equal(siteAJson.data.users.length, 1);
    assert.equal(siteAJson.data.users[0].username, 'alice');

    // Source filter SESSION returns only login/session events
    const sessRes = await getAuditLogs(new NextRequest('http://localhost/api/v1/audit-logs?source=SESSION&action=LOGIN'));
    assert.equal(sessRes.status, 200);
    const sessJson = await sessRes.json();
    assert.equal(sessJson.data.events.length, 1);
    assert.equal(sessJson.data.events[0].actor_username, 'alice');
  } finally {
    process.env.AUTH_ENFORCE = savedAuth;
  }
});

test('GET /api/v1/audit-logs enforces site isolation for non-admin sub-site callers when AUTH_ENFORCE=true', async () => {
  const savedAuth = process.env.AUTH_ENFORCE;
  process.env.AUTH_ENFORCE = 'true';
  try {
    const forbiddenRes = await getAuditLogs(
      new NextRequest('http://localhost/api/v1/audit-logs?site_id=site-cen', {
        headers: { 'x-user-id': 'u-1', 'x-user-name': 'Alice', 'x-user-role': 'Storekeeper' },
      })
    );
    assert.equal(forbiddenRes.status, 403);

    const scopedRes = await getAuditLogs(
      new NextRequest('http://localhost/api/v1/audit-logs', {
        headers: { 'x-user-id': 'u-1', 'x-user-name': 'Alice', 'x-user-role': 'Storekeeper' },
      })
    );
    assert.equal(scopedRes.status, 200);
    const scopedJson = await scopedRes.json();
    assert.equal(scopedJson.data.users.length, 1);
    assert.equal(scopedJson.data.users[0].username, 'alice');
    assert.equal(scopedJson.data.events.every((e: any) => e.site_ids.includes('site-a')), true);
  } finally {
    process.env.AUTH_ENFORCE = savedAuth;
  }
});

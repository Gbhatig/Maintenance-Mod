import './helpers/alias';
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { db } from './helpers/prisma-mock';
import { GET as listIndents } from '../src/app/api/v1/purchase-indents/route';
import { POST as approveIndent } from '../src/app/api/v1/purchase-indents/[id]/approve/route';
import { PATCH as patchIndent } from '../src/app/api/v1/purchase-indents/[id]/route';

let origSite: any;
let origIndent: any;
let origUser: any;
let origEmpUser: any;
let origGrant: any;
let origNotif: any;

beforeEach(() => {
  const p: any = db.prisma;
  origSite = p.site;
  origIndent = p.purchaseIndent;
  origUser = p.user;
  origEmpUser = p.employeeUser;
  origGrant = p.userPermissionGrant;
  origNotif = p.notificationLog;

  const sites = new Map<string, any>([
    ['site-hq', { id: 'site-hq', name: 'Headquarters', siteType: 'HQ', isGlobal: true, isDeleted: false }],
    ['site-cen', { id: 'site-cen', name: 'Central Warehouse', siteType: 'CENTRAL', isGlobal: false, isDeleted: false }],
    ['site-sub', { id: 'site-sub', name: 'Sub Plant A', siteType: 'SUB_SITE', isGlobal: false, isDeleted: false }],
  ]);

  const indents = new Map<string, any>([
    [
      'ind-sub',
      {
        id: 'ind-sub',
        indentNumber: 'IND-2026-0001',
        siteId: 'site-sub',
        status: 'FOR_APPROVAL',
        isDeleted: false,
        items: [],
        purchaseOrders: [],
        site: sites.get('site-sub'),
        notes: null,
        approvedBy: null,
        createdAt: new Date(),
      },
    ],
    [
      'ind-cen',
      {
        id: 'ind-cen',
        indentNumber: 'IND-2026-0002',
        siteId: 'site-cen',
        status: 'FOR_APPROVAL',
        isDeleted: false,
        items: [],
        purchaseOrders: [],
        site: sites.get('site-cen'),
        notes: null,
        approvedBy: null,
        createdAt: new Date(),
      },
    ],
  ]);

  p.site = {
    findUnique: async ({ where }: any) => sites.get(where.id) ?? null,
    findFirst: async ({ where }: any = {}) =>
      [...sites.values()].find((s) => (!where?.siteType || s.siteType === where.siteType) && !s.isDeleted) ?? null,
  };

  p.purchaseIndent = {
    findMany: async ({ where }: any = {}) =>
      [...indents.values()].filter((ind) => {
        if (where?.isDeleted === false && ind.isDeleted) return false;
        if (where?.siteId && ind.siteId !== where.siteId) return false;
        if (where?.status && typeof where.status === 'string' && ind.status !== where.status) return false;
        return true;
      }),
    count: async ({ where }: any = {}) =>
      [...indents.values()].filter((ind) => {
        if (where?.isDeleted === false && ind.isDeleted) return false;
        if (where?.siteId && ind.siteId !== where.siteId) return false;
        if (where?.status && typeof where.status === 'string' && ind.status !== where.status) return false;
        return true;
      }).length,
    findUnique: async ({ where }: any) => indents.get(where.id) ?? null,
    updateMany: async ({ where, data }: any) => {
      const row = indents.get(where.id);
      if (!row || (where.status && row.status !== where.status)) return { count: 0 };
      Object.assign(row, data);
      return { count: 1 };
    },
    update: async ({ where, data }: any) => {
      const row = indents.get(where.id);
      Object.assign(row, data);
      return row;
    },
  };

  p.user = {
    findUnique: async ({ where }: any) => {
      if (where.id === 'u-cen') {
        return { employee: { sites: [{ site: sites.get('site-cen') }] } };
      }
      if (where.id === 'u-hq') {
        return { employee: { sites: [{ site: sites.get('site-hq') }] } };
      }
      return null;
    },
  };

  p.employeeUser = {
    findUnique: async ({ where }: any) =>
      where.id === 'eu-hq' ? { id: 'eu-hq', status: 'ACTIVE', isDeleted: false } : null,
  };

  p.userPermissionGrant = {
    findUnique: async ({ where }: any) => {
      const k = where?.employeeUserId_siteId_moduleKey;
      if (k?.employeeUserId === 'eu-hq' && k?.siteId === 'site-hq' && k?.moduleKey === 'PURCHASE_ORDERS') {
        return { canAccess: true, canRead: true, canApprovePO: true, isDeleted: false };
      }
      return null;
    },
  };

  p.notificationLog = {
    create: async ({ data }: any) => ({ id: 'n-1', ...data }),
  };
});

afterEach(() => {
  const p: any = db.prisma;
  p.site = origSite;
  p.purchaseIndent = origIndent;
  p.user = origUser;
  p.employeeUser = origEmpUser;
  p.userPermissionGrant = origGrant;
  p.notificationLog = origNotif;
});

test('GET /api/v1/purchase-indents routes all site PIs to HQ while scoping Central and Sub-Sites to their own PIs', async () => {
  const hqRes = await listIndents(new NextRequest('http://localhost/api/v1/purchase-indents?site_id=site-hq'));
  assert.equal(hqRes.status, 200);
  const hqJson = await hqRes.json();
  assert.equal(hqJson.data.length, 2);

  const cenRes = await listIndents(new NextRequest('http://localhost/api/v1/purchase-indents?site_id=site-cen'));
  assert.equal(cenRes.status, 200);
  const cenJson = await cenRes.json();
  assert.equal(cenJson.data.length, 1);
  assert.equal(cenJson.data[0].site_id, 'site-cen');

  const subRes = await listIndents(new NextRequest('http://localhost/api/v1/purchase-indents?site_id=site-sub'));
  assert.equal(subRes.status, 200);
  const subJson = await subRes.json();
  assert.equal(subJson.data.length, 1);
  assert.equal(subJson.data[0].site_id, 'site-sub');
});

test('POST /api/v1/purchase-indents/[id]/approve blocks Central Warehouse and Sub-Sites and allows HQ only', async () => {
  const savedAuth = process.env.AUTH_ENFORCE;

  // 1. Sign-in off: Central Warehouse and Sub-Site are blocked (403)
  process.env.AUTH_ENFORCE = 'false';
  try {
    const cenAttempt = await approveIndent(
      new NextRequest('http://localhost/api/v1/purchase-indents/ind-sub/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ site_id: 'site-cen', approved_by: 'Central Manager' }),
      }),
      { params: { id: 'ind-sub' } }
    );
    assert.equal(cenAttempt.status, 403);

    const subAttempt = await approveIndent(
      new NextRequest('http://localhost/api/v1/purchase-indents/ind-sub/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ site_id: 'site-sub', approved_by: 'Sub Manager' }),
      }),
      { params: { id: 'ind-sub' } }
    );
    assert.equal(subAttempt.status, 403);

    const hqAttempt = await approveIndent(
      new NextRequest('http://localhost/api/v1/purchase-indents/ind-sub/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ site_id: 'site-hq', approved_by: 'HQ Manager' }),
      }),
      { params: { id: 'ind-sub' } }
    );
    assert.equal(hqAttempt.status, 200);
    assert.equal((await hqAttempt.json()).data.status, 'APPROVED');
  } finally {
    process.env.AUTH_ENFORCE = savedAuth;
  }

  // 2. Sign-in on: Central Manager is blocked (403); HQ Manager approves Central's PI (200)
  process.env.AUTH_ENFORCE = 'true';
  try {
    const cenUserAttempt = await approveIndent(
      new NextRequest('http://localhost/api/v1/purchase-indents/ind-cen/approve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': 'u-cen',
          'x-user-name': 'Central Manager',
          'x-user-role': 'Manager',
          'x-employee-user-id': 'eu-cen',
        },
        body: JSON.stringify({}),
      }),
      { params: { id: 'ind-cen' } }
    );
    assert.equal(cenUserAttempt.status, 403);

    const hqUserAttempt = await approveIndent(
      new NextRequest('http://localhost/api/v1/purchase-indents/ind-cen/approve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-user-id': 'u-hq',
          'x-user-name': 'HQ Manager',
          'x-user-role': 'Manager',
          'x-employee-user-id': 'eu-hq',
        },
        body: JSON.stringify({}),
      }),
      { params: { id: 'ind-cen' } }
    );
    assert.equal(hqUserAttempt.status, 200);
    assert.equal((await hqUserAttempt.json()).data.status, 'APPROVED');
  } finally {
    process.env.AUTH_ENFORCE = savedAuth;
  }
});

test('PATCH /api/v1/purchase-indents/[id] blocks Central Warehouse from rejecting indents and allows HQ', async () => {
  const savedAuth = process.env.AUTH_ENFORCE;
  process.env.AUTH_ENFORCE = 'false';
  try {
    const cenReject = await patchIndent(
      new NextRequest('http://localhost/api/v1/purchase-indents/ind-sub', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'REJECTED_WITHDRAWN', site_id: 'site-cen' }),
      }),
      { params: { id: 'ind-sub' } }
    );
    assert.equal(cenReject.status, 403);

    const hqReject = await patchIndent(
      new NextRequest('http://localhost/api/v1/purchase-indents/ind-sub', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'REJECTED_WITHDRAWN', site_id: 'site-hq' }),
      }),
      { params: { id: 'ind-sub' } }
    );
    assert.equal(hqReject.status, 200);
    assert.equal((await hqReject.json()).data.status, 'REJECTED_WITHDRAWN');
  } finally {
    process.env.AUTH_ENFORCE = savedAuth;
  }
});

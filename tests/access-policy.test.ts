import './helpers/alias';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { ACCESS_POLICY, findAccessRule } from '../src/lib/access-policy';
import { ROLE_TEMPLATE_DEFINITIONS } from '../src/lib/iam-constants';
import { db } from './helpers/prisma-mock';
import { authorize, passwordVersion, refuseOwnApproval } from '../src/lib/access';
import { assertPermission } from '../src/lib/employee-provisioning-service';

const API = path.resolve(__dirname, '../src/app/api/v1');
const HANDLER = /export async function (GET|POST|PUT|PATCH|DELETE)\(/g;

function routes(dir = API): Array<{ route: string; source: string }> {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return routes(full);
    if (e.name !== 'route.ts') return [];
    return [{ route: path.relative(API, dir).split(path.sep).join('/'), source: fs.readFileSync(full, 'utf8') }];
  });
}
const guarded = routes().filter((r) => !r.route.startsWith('auth/'));

test('every API action has exactly one rule and calls authorize() before anything else', () => {
  const found = new Set<string>();
  for (const { route, source } of guarded) {
    const parts = source.split(HANDLER); // [before, method, body, method, body, ...]
    assert.ok(parts.length > 1, `${route}: no handlers recognised`);
    // `export { PUT as PATCH }` gives a guarded handler a second name; it needs the same rule.
    for (const [, original, alias] of source.matchAll(/export \{ (\w+) as (\w+) \};/g)) {
      found.add(`${alias} ${route}`);
      assert.deepEqual(ACCESS_POLICY[`${alias} ${route}`], ACCESS_POLICY[`${original} ${route}`], `${alias} ${route}`);
    }
    const rest = source.replace(/export \{ \w+ as \w+ \};/g, '');
    assert.ok(!/export (const (GET|POST|PUT|PATCH|DELETE)\b|\{)/.test(rest), `${route}: unsupported export style`);
    for (let i = 1; i < parts.length; i += 2) {
      const key = `${parts[i]} ${route}`;
      found.add(key);
      assert.ok(ACCESS_POLICY[key], `No rule for "${key}" in src/lib/access-policy.ts`);
      assert.match(
        parts[i + 1],
        /^[\s\S]*?\{\n {2}const denied = (hasValidCronSecret\(request\) \? null : )?await authorize\(\w+\);\n {2}if \(denied\) return denied;/,
        `${key} does not start with authorize()`
      );
    }
  }
  assert.deepEqual(Object.keys(ACCESS_POLICY).filter((k) => !found.has(k)), [], 'rules without a route');
});

test('fixed paths win over [id] paths and unknown actions have no rule', () => {
  assert.deepEqual(findAccessRule('POST', '/api/v1/items/bulk-import'), ['MASTERS_ITEMS', 'canBulkCsvImportExport']);
  assert.deepEqual(findAccessRule('GET', '/api/v1/purchase-orders/schedules/'), ['PURCHASE_ORDERS', 'canRead']);
  assert.deepEqual(findAccessRule('POST', '/api/v1/vendor-bills/b1/pay'), ['VENDOR_PAYMENTS', 'canWrite']);
  assert.equal(findAccessRule('PUT', '/api/v1/dashboard'), null);
  assert.equal(findAccessRule('GET', '/api/v1/something-new'), null);
});

// ── authorize() with a signed-in account ───────────────────────────────────
const HASH = 'scrypt$hash';
let account: any = null;
(db.prisma as any).employeeUser = { findUnique: async () => account };

function signInAs(code: string, over: Record<string, unknown> = {}) {
  const spec = ROLE_TEMPLATE_DEFINITIONS.find((r) => r.code === code)!;
  account = {
    id: 'u1', status: 'ACTIVE', isDeleted: false, mustResetPassword: false, passwordHash: HASH, siteId: 's1',
    roleTemplate: { code, name: spec.name }, employee: { name: 'Asha', isDeleted: false },
    permissionGrants: Object.entries(spec.grants).map(([moduleKey, g]) => ({ siteId: 's1', moduleKey, ...g })),
    ...over,
  };
}
const ask = async (action: string, headers: Record<string, string> = {}) => {
  const [method, route] = action.split(' ');
  const url = `http://localhost/api/v1/${route.replace(/\[\w+\]/g, 'x1')}`;
  const res = await authorize(
    new NextRequest(url, { method, headers: { 'x-user-id': 'u1', 'x-user-pv': passwordVersion(HASH), ...headers } })
  );
  return res ? res.status : 200;
};
const enforced = async (fn: () => Promise<void>) => {
  process.env.AUTH_ENFORCE = 'true';
  try {
    await fn();
  } finally {
    delete process.env.AUTH_ENFORCE;
  }
};

test('each role can do its own job and nothing else', () =>
  enforced(async () => {
    //                                         SUPER  ADMIN  PROC   STORE  PROD   MAINT  AUDIT
    const table: Record<string, number[]> = {
      'POST purchase-orders':                  [200, 200, 200, 403, 403, 403, 403],
      'POST purchase-orders/[id]/approve':     [200, 200, 200, 403, 403, 403, 403],
      'GET purchase-orders':                   [200, 200, 200, 200, 200, 403, 200],
      'POST vendor-bills/[id]/pay':            [200, 200, 403, 403, 403, 403, 403],
      'POST stock/adjustments':                [200, 200, 403, 200, 200, 403, 403],
      'POST transactions/[id]/approve':        [200, 200, 403, 200, 200, 403, 403],
      'POST cutting-plans/[id]/consume':       [200, 200, 403, 403, 200, 403, 403],
      'POST vendor-returns':                   [200, 200, 200, 200, 403, 403, 403],
      'POST vendors':                          [200, 200, 200, 403, 403, 403, 403],
      'GET vendors':                           [200, 200, 200, 200, 200, 403, 200],
      'POST items':                            [200, 200, 200, 200, 403, 403, 403],
      'DELETE items/[id]':                     [200, 200, 403, 403, 403, 403, 403],
      'POST work-orders':                      [200, 200, 403, 403, 403, 200, 403],
      'GET iam/employees':                     [200, 200, 403, 403, 403, 403, 200],
      'POST iam/employees':                    [200, 200, 403, 403, 403, 403, 403],
      'PUT iam/employees/[id]/permissions':    [200, 200, 403, 403, 403, 403, 403],
      'PUT sites/[id]':                        [200, 200, 403, 403, 403, 403, 403],
      'GET attendance-punches':                [200, 200, 403, 403, 403, 403, 200],
      'POST attendance-punches':               [200, 200, 403, 403, 403, 403, 403],
      'GET biometric-devices':                 [200, 200, 403, 403, 403, 403, 403],
      'POST biometric-devices':                [200, 200, 403, 403, 403, 403, 403],
      'PATCH biometric-devices':               [200, 200, 403, 403, 403, 403, 403],
      'GET sites':                             [200, 200, 200, 200, 200, 200, 200],
      'POST system/format':                   [200, 403, 403, 403, 403, 403, 403],
    };
    for (const [action, expected] of Object.entries(table)) {
      for (let i = 0; i < ROLE_TEMPLATE_DEFINITIONS.length; i++) {
        const code = ROLE_TEMPLATE_DEFINITIONS[i].code;
        signInAs(code);
        assert.equal(await ask(action), expected[i], `${code} → ${action}`);
      }
    }
    // The auditor changes nothing at all.
    signInAs('AUDITOR_READONLY');
    for (const action of Object.keys(ACCESS_POLICY)) {
      if (!action.startsWith('GET ') && action !== 'PATCH notifications') assert.equal(await ask(action), 403, action);
    }
  }));

test('disabled, removed, unknown and stale-password sessions are refused', () =>
  enforced(async () => {
    signInAs('PLANT_ADMIN', { status: 'INACTIVE' });
    assert.equal(await ask('GET sites'), 401);
    signInAs('PLANT_ADMIN', { employee: { name: 'Asha', isDeleted: true } });
    assert.equal(await ask('GET sites'), 401);
    signInAs('PLANT_ADMIN');
    assert.equal(await ask('GET sites', { 'x-user-pv': 'old' }), 401);
    signInAs('PLANT_ADMIN', { mustResetPassword: true });
    assert.equal(await ask('GET sites'), 403);
    account = null;
    assert.equal(await ask('GET sites'), 401);
  }));

test('nobody approves what they created or last changed', () =>
  enforced(async () => {
    const req = new NextRequest('http://localhost/x', { headers: { 'x-user-name': encodeURIComponent('Asha K') } });
    assert.equal(refuseOwnApproval(req, ['asha k ', null])?.status, 403);
    assert.equal(refuseOwnApproval(req, ['Ravi', 'Asha K'])?.status, 403);
    assert.equal(refuseOwnApproval(req, ['Ravi', undefined]), null);
  }));

test('site staff act for their own site; HQ, Central and administrators for all', async () => {
  const check = (site: any, roleCode: string, siteId: string) =>
    assertPermission(
      {
        employeeUser: {
          findUnique: async () => ({ id: 'u1', status: 'ACTIVE', isDeleted: false, siteId: 's1', site, roleTemplate: { code: roleCode } }),
        },
        userPermissionGrant: {
          findUnique: async ({ where }: any) =>
            where.employeeUserId_siteId_moduleKey.siteId === 's1' ? { canAccess: true, canApprovePO: true } : null,
        },
      },
      { employeeUserId: 'u1', siteId, moduleKey: 'PURCHASE_ORDERS', capability: 'canApprovePO' }
    );
  await check({ siteType: 'SUB_SITE' }, 'PROCUREMENT_OFFICER', 's1');
  await assert.rejects(check({ siteType: 'SUB_SITE' }, 'PROCUREMENT_OFFICER', 's2'));
  await check({ siteType: 'HQ' }, 'PROCUREMENT_OFFICER', 's2');
  await check({ siteType: 'SUB_SITE' }, 'PLANT_ADMIN', 's2');
});

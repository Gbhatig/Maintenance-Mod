import './helpers/alias';
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { db } from './helpers/prisma-mock';
import { accountCan, authorize, passwordVersion, refuseManaging, refuseRemovingEmployee } from '../src/lib/access';
import { ACCESS_POLICY, FEATURE_CAPABILITIES, permissionsOf } from '../src/lib/access-policy';
import { levelFlags, levelOf, levelsFor } from '../src/lib/access-levels';
import { ERP_MODULES, getRoleTemplateSpec, type ErpModuleKey } from '../src/lib/iam-constants';

const HASH = 'scrypt$hash';
let accounts: Record<string, any>;

/** An account with its role's access, plus extra settings per feature. */
function person(id: string, code: string, extra: Partial<Record<ErpModuleKey, object>> = {}, siteId = 's1') {
  const grants = { ...getRoleTemplateSpec(code).grants, ...extra };
  accounts[id] = {
    id, employeeId: `emp-${id}`, status: 'ACTIVE', isDeleted: false, mustResetPassword: false, passwordHash: HASH,
    siteId, site: { id: siteId, siteType: 'SUB_SITE', isGlobal: false },
    roleTemplate: { code, name: code }, employee: { name: id, isDeleted: false },
    permissionGrants: Object.entries(grants).map(([moduleKey, g]) => ({ siteId, moduleKey, ...g })),
  };
  return accounts[id];
}
const as = (id: string, action = 'GET sites') => {
  const [method, route] = action.split(' ');
  return new NextRequest(`http://localhost/api/v1/${route.replace(/\[\w+\]/g, 'x1')}`, {
    method,
    headers: { 'x-user-id': id, 'x-user-pv': passwordVersion(HASH) },
  });
};
const status = async (r: Promise<Response | null>) => (await r)?.status ?? 200;

beforeEach(() => {
  process.env.AUTH_ENFORCE = 'true';
  accounts = {};
  (db.prisma as any).employeeUser = {
    findUnique: async ({ where }: any) =>
      accounts[where.id] ?? Object.values(accounts).find((a) => where.employeeId && a.employeeId === where.employeeId) ?? null,
  };
});
afterEach(() => {
  delete process.env.AUTH_ENFORCE;
});

test('a Super Administrator may do everything, even with no saved permissions', async () => {
  person('super', 'SUPER_ADMIN').permissionGrants = [];
  for (const action of Object.keys(ACCESS_POLICY)) assert.equal(await status(authorize(as('super', action))), 200, action);
  assert.equal(await status(authorize(as('super', 'PUT no-such-route'))), 403);
});

test('every action with a permission can be given to, and taken from, one person', async () => {
  for (const [action, rule] of Object.entries(ACCESS_POLICY)) {
    for (const [feature, capability] of permissionsOf(rule)) {
      assert.ok(FEATURE_CAPABILITIES[feature].has(capability), `${action} is not offered on screen`);
      const none = Object.fromEntries(ERP_MODULES.map((m) => [m.key, {}]));
      person('p', 'AUDITOR_READONLY', none);
      accounts.p.permissionGrants = accounts.p.permissionGrants.map((g: any) => ({ siteId: 's1', moduleKey: g.moduleKey }));
      assert.equal(await status(authorize(as('p', action))), 403, action);
      Object.assign(accounts.p.permissionGrants.find((g: any) => g.moduleKey === feature), { canAccess: true, [capability]: true });
      assert.equal(await status(authorize(as('p', action))), 200, action);
    }
  }
});

test('the check inside a route is for the same feature as the rule for the route', () => {
  const root = path.resolve(__dirname, '../src/app/api/v1');
  for (const [action, rule] of Object.entries(ACCESS_POLICY)) {
    const source = fs.readFileSync(path.join(root, action.split(' ')[1], 'route.ts'), 'utf8');
    const inside = [...source.matchAll(/assertRoutePermission\([\s\S]*?moduleKey: '(\w+)'/g)].map((m) => m[1]);
    const allowed = Object.entries(ACCESS_POLICY)
      .filter(([a]) => a.split(' ')[1] === action.split(' ')[1])
      .flatMap(([, r]) => permissionsOf(r).map(([f]) => f as string));
    for (const feature of inside) assert.ok(allowed.includes(feature), `${action}: checks ${feature} inside`);
  }
});

test('only a Super Administrator manages administrators', async () => {
  person('super', 'SUPER_ADMIN');
  person('admin', 'PLANT_ADMIN');
  person('admin2', 'PLANT_ADMIN');
  person('store', 'STORE_KEEPER');
  for (const targetId of ['admin', 'store']) assert.equal(await status(refuseManaging(as('super'), { targetId })), 200);
  assert.equal(await status(refuseManaging(as('admin'), { targetId: 'super' })), 403);
  assert.equal(await status(refuseManaging(as('admin'), { targetId: 'admin2' })), 403);
  assert.equal(await status(refuseManaging(as('admin'), { targetId: 'store' })), 200);
  assert.equal(await status(refuseManaging(as('admin'), { targetId: 'store', roleCode: 'SUPER_ADMIN' })), 403);
  assert.equal(await status(refuseManaging(as('admin'), { targetId: 'store', roleCode: 'PLANT_ADMIN' })), 403);
  assert.equal(await status(refuseManaging(as('admin'), { targetId: 'store', roleCode: 'MAINTENANCE_TECH' })), 200);

  assert.equal(await status(refuseRemovingEmployee(as('admin'), 'emp-super')), 403);
  assert.equal(await status(refuseRemovingEmployee(as('super'), 'emp-super')), 403, 'not yourself');
  assert.equal(await status(refuseRemovingEmployee(as('super'), 'emp-admin')), 200);
  assert.equal(await status(refuseRemovingEmployee(as('admin'), 'emp-store')), 200);
});

test('someone given "Logins & Access" cannot hand out more than they have, or reach other sites', async () => {
  const access = { ACCESS_CONTROL: { canAccess: true, canRead: true, canWrite: true } };
  person('lead', 'STORE_KEEPER', access);
  person('store', 'STORE_KEEPER');
  person('buyer', 'PROCUREMENT_OFFICER');
  person('far', 'STORE_KEEPER', {}, 's2');
  const give = (moduleKey: ErpModuleKey, flags: object) =>
    status(refuseManaging(as('lead'), { targetId: 'store', patches: [{ moduleKey, flags }] }));
  assert.equal(await give('QUALITY', { canAccess: true, canWrite: true }), 200);
  assert.equal(await give('PURCHASE_ORDERS', { canApprovePO: true }), 403);
  assert.equal(await give('VENDOR_PAYMENTS', { canWrite: true }), 403);
  assert.equal(await status(refuseManaging(as('lead'), { targetId: 'buyer' })), 403, 'can do more than they can');
  assert.equal(await status(refuseManaging(as('lead'), { targetId: 'far' })), 403);
  assert.equal(await status(refuseManaging(as('lead'), { targetId: 'store', siteId: 's2' })), 403);
  assert.equal(await status(refuseManaging(as('lead'), { roleCode: 'PROCUREMENT_OFFICER', siteId: 's1' })), 403);
});

test('administrator-only features: Plant Administrators have them until they are taken away', () => {
  const admin = person('admin', 'PLANT_ADMIN');
  admin.permissionGrants = admin.permissionGrants.filter((g: any) => g.moduleKey !== 'VENDOR_PAYMENTS');
  assert.equal(accountCan(admin, 'VENDOR_PAYMENTS', 'canWrite'), true);
  admin.permissionGrants.push({ siteId: 's1', moduleKey: 'VENDOR_PAYMENTS', canAccess: false });
  assert.equal(accountCan(admin, 'VENDOR_PAYMENTS', 'canWrite'), false);
});

test('each level on the Access Control screen reads back as itself', () => {
  for (const { key } of ERP_MODULES) {
    assert.ok(levelsFor(key).length >= 2, key);
    for (const level of levelsFor(key)) assert.equal(levelOf(key, levelFlags(key, level)), level, `${key} ${level}`);
  }
});

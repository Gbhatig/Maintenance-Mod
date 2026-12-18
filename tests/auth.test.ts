import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { signToken, verifyToken, SESSION_COOKIE } from '../src/lib/auth';
import { hashPassword, verifyPassword } from '../src/lib/password';
import { middleware } from '../src/middleware';

process.env.AUTH_SECRET = 'test-secret-with-more-than-16-chars';
const claims = { sub: 'u1', username: 'asha', name: 'Asha K', role: 'Admin', typ: 'access' as const };

test('a signed token verifies and carries its claims', async () => {
  const token = await signToken(claims, 60);
  const out = await verifyToken(token);
  assert.equal(out?.sub, 'u1');
  assert.equal(out?.role, 'Admin');
});

test('tampered, expired, wrong-secret and wrong-type tokens are rejected', async () => {
  const token = await signToken(claims, 60);
  const [h, , s] = token.split('.');
  const forgedPayload = Buffer.from(JSON.stringify({ ...claims, role: 'Admin2', iat: 1, exp: 9999999999 })).toString('base64url');
  assert.equal(await verifyToken(`${h}.${forgedPayload}.${s}`), null);

  assert.equal(await verifyToken(await signToken(claims, -10)), null);
  assert.equal(await verifyToken(await signToken({ ...claims, typ: 'refresh' }, 60)), null);
  assert.equal(await verifyToken(await signToken({ ...claims, typ: 'refresh' }, 60), 'refresh') !== null, true);

  const other = await signToken(claims, 60);
  process.env.AUTH_SECRET = 'a-completely-different-secret-value';
  assert.equal(await verifyToken(other), null);
  process.env.AUTH_SECRET = 'test-secret-with-more-than-16-chars';

  assert.equal(await verifyToken('not.a.jwt'), null);
  assert.equal(await verifyToken(''), null);
});

test('passwords hash, verify and never match wrongly', async () => {
  const stored = await hashPassword('correct horse battery');
  assert.match(stored, /^scrypt\$16384\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
  assert.equal(await verifyPassword('correct horse battery', stored), true);
  assert.equal(await verifyPassword('wrong', stored), false);
  assert.equal(await verifyPassword('x', null), false);
  assert.equal(await verifyPassword('x', 'bcrypt$whatever'), false);
  assert.notEqual(stored, await hashPassword('correct horse battery'));
});

function overridden(res: Response): string[] {
  return (res.headers.get('x-middleware-override-headers') || '').split(',');
}

test('middleware strips spoofed x-user-* headers when there is no valid token', async () => {
  process.env.AUTH_ENFORCE = 'false';
  const req = new NextRequest('http://localhost/api/v1/items', {
    headers: { 'x-user-id': 'attacker', 'x-user-role': 'Admin' },
  });
  const res = await middleware(req);
  assert.ok(!overridden(res).includes('x-user-id'));
  assert.equal(res.headers.get('x-middleware-request-x-user-id'), null);
});

test('middleware sets x-user-* from a valid cookie or bearer token', async () => {
  process.env.AUTH_ENFORCE = 'false';
  const token = await signToken(claims, 60);

  const viaCookie = await middleware(
    new NextRequest('http://localhost/api/v1/items', { headers: { cookie: `${SESSION_COOKIE}=${token}` } })
  );
  assert.equal(viaCookie.headers.get('x-middleware-request-x-user-id'), 'u1');
  assert.equal(viaCookie.headers.get('x-middleware-request-x-user-role'), 'Admin');

  const viaBearer = await middleware(
    new NextRequest('http://localhost/api/v1/items', { headers: { authorization: `Bearer ${token}` } })
  );
  assert.equal(viaBearer.headers.get('x-middleware-request-x-user-id'), 'u1');
});

test('with AUTH_ENFORCE=true anonymous API calls get 401 and pages redirect to /login', async () => {
  process.env.AUTH_ENFORCE = 'true';
  try {
    const api = await middleware(new NextRequest('http://localhost/api/v1/items'));
    assert.equal(api.status, 401);

    const page = await middleware(new NextRequest('http://localhost/inventory/live'));
    assert.equal(page.status, 307);
    assert.match(page.headers.get('location') || '', /\/login$/);

    const login = await middleware(new NextRequest('http://localhost/api/v1/auth/login', { method: 'POST' }));
    assert.notEqual(login.status, 401);
    const loginPage = await middleware(new NextRequest('http://localhost/login'));
    assert.notEqual(loginPage.status, 307);

    const token = await signToken(claims, 60);
    const ok = await middleware(
      new NextRequest('http://localhost/api/v1/items', { headers: { authorization: `Bearer ${token}` } })
    );
    assert.notEqual(ok.status, 401);
  } finally {
    process.env.AUTH_ENFORCE = 'false';
  }
});

import { USER_ROLES, isSuperAdminRole, isAdminRole } from '../src/lib/roles';
import { getCallerSites } from '../src/lib/caller-sites';
import { requireRole } from '../src/lib/request-user';

test('USER_ROLES contains all 8 canonical roles and isSuperAdminRole only matches SUPER_ADMIN', () => {
  assert.equal(USER_ROLES.length, 8);
  assert.equal(isSuperAdminRole('SUPER_ADMIN'), true);
  assert.equal(isSuperAdminRole('super_admin'), true);
  assert.equal(isSuperAdminRole('ADMIN'), false);
  assert.equal(isSuperAdminRole('PLANT_MANAGER'), false);
  assert.equal(isSuperAdminRole('OPERATOR'), false);

  assert.equal(isAdminRole('SUPER_ADMIN'), true);
  assert.equal(isAdminRole('ADMIN'), true);
  assert.equal(isAdminRole('Admin'), true);
  assert.equal(isAdminRole('PLANT_MANAGER'), false);
});

test('requireRole handles canonical roles case-insensitively', () => {
  process.env.AUTH_ENFORCE = 'true';
  try {
    const okReq = new NextRequest('http://localhost/api/v1/sites', {
      headers: { 'x-user-id': 'u1', 'x-user-role': 'SUPER_ADMIN' },
    });
    assert.equal(requireRole(okReq, ['SUPER_ADMIN', 'ADMIN']), null);

    const deniedReq = new NextRequest('http://localhost/api/v1/sites', {
      headers: { 'x-user-id': 'u2', 'x-user-role': 'OPERATOR' },
    });
    const res = requireRole(deniedReq, ['SUPER_ADMIN', 'ADMIN']);
    assert.equal(res?.status, 403);
  } finally {
    process.env.AUTH_ENFORCE = 'false';
  }
});

test('getCallerSites grants all sites only to SUPER_ADMIN and scopes other roles to DB dedicated sites', async () => {
  process.env.AUTH_ENFORCE = 'true';
  try {
    const superAdminDb = {
      user: {
        findUnique: async () => ({
          employee: {
            role: { name: 'SUPER_ADMIN' },
            sites: [],
            employeeUser: null,
          },
        }),
      },
    };
    const superRes = await getCallerSites(
      new NextRequest('http://localhost/api/v1/sites', {
        headers: { 'x-user-id': 'u-super', 'x-user-role': 'SUPER_ADMIN' },
      }),
      superAdminDb
    );
    assert.equal(superRes.kind, 'admin');

    const plantManagerDb = {
      user: {
        findUnique: async () => ({
          employee: {
            role: { name: 'PLANT_MANAGER' },
            sites: [
              { site: { id: 'site-1', name: 'Plant 1', siteType: 'SUB_SITE', isGlobal: false, isDeleted: false } },
            ],
            employeeUser: null,
          },
        }),
      },
    };
    const pmRes = await getCallerSites(
      new NextRequest('http://localhost/api/v1/sites', {
        headers: { 'x-user-id': 'u-pm', 'x-user-role': 'PLANT_MANAGER' },
      }),
      plantManagerDb
    );
    assert.equal(pmRes.kind, 'user');
    if (pmRes.kind === 'user') {
      assert.equal(pmRes.sites.length, 1);
      assert.equal(pmRes.sites[0].id, 'site-1');
    }
  } finally {
    process.env.AUTH_ENFORCE = 'false';
  }
});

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

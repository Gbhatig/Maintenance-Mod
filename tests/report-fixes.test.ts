import test from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';

import { isAuthEnforced } from '../src/lib/auth-mode';
import { apiErrorResponse } from '../src/lib/api-error';
import { isRetryableTxError, retryOnConflict } from '../src/lib/stock-service';
import {
  loginRetryAfterSeconds,
  recordLoginFailure,
  recordLoginSuccess,
  resetLoginThrottle,
} from '../src/lib/login-throttle';
import { findCallerSite } from '../src/lib/caller-sites';
import { withoutSecrets } from '../src/lib/sanitize';
import { optionalPaging } from '../src/lib/paging';
import { middleware } from '../src/middleware';
import { signToken } from '../src/lib/auth';

test('sign-in is on unless AUTH_ENFORCE=false', () => {
  const saved = process.env.AUTH_ENFORCE;
  try {
    delete process.env.AUTH_ENFORCE;
    assert.equal(isAuthEnforced(), true);
    process.env.AUTH_ENFORCE = 'true';
    assert.equal(isAuthEnforced(), true);
    process.env.AUTH_ENFORCE = 'FALSE';
    assert.equal(isAuthEnforced(), false);
  } finally {
    process.env.AUTH_ENFORCE = saved;
  }
});

test('middleware strips a client-sent x-employee-user-id and sets it only from the token', async () => {
  process.env.AUTH_SECRET = process.env.AUTH_SECRET || 'test-secret-at-least-32-characters-long!!';
  process.env.AUTH_ENFORCE = 'false';
  const spoofed = await middleware(
    new NextRequest('http://localhost/api/v1/items', { headers: { 'x-employee-user-id': 'someone-else' } })
  );
  assert.equal(spoofed.headers.get('x-middleware-request-x-employee-user-id'), null);

  const token = await signToken({ sub: 'u1', username: 'u', name: 'U', role: 'Storekeeper', eid: 'eu-1', typ: 'access' }, 60);
  const real = await middleware(
    new NextRequest('http://localhost/api/v1/items', {
      headers: { authorization: `Bearer ${token}`, 'x-employee-user-id': 'someone-else' },
    })
  );
  assert.equal(real.headers.get('x-middleware-request-x-employee-user-id'), 'eu-1');
});

test('apiErrorResponse maps common failures to clear status codes', async () => {
  const bad = apiErrorResponse(new SyntaxError('Unexpected token'));
  assert.equal(bad.status, 400);
  const dup = apiErrorResponse({ code: 'P2002', meta: { target: 'warehouses_code_key' } });
  assert.equal(dup.status, 409);
  const missing = apiErrorResponse({ code: 'P2025' });
  assert.equal(missing.status, 404);

  const orig = console.error;
  console.error = () => {};
  try {
    const db = apiErrorResponse({ name: 'PrismaClientUnknownRequestError', message: "Invalid `prisma.x()` Table 'mm.x'" });
    assert.equal(db.status, 500);
    const body = await db.json();
    assert.doesNotMatch(body.error.message, /prisma|Table/i);

    const app = apiErrorResponse(new Error('Vendor has open bills'));
    assert.equal((await app.json()).error.message, 'Vendor has open bills');
  } finally {
    console.error = orig;
  }
});

test('deadlocks and stock-row clashes are retried, other errors are not', async () => {
  assert.equal(isRetryableTxError({ code: 'P2034' }), true);
  assert.equal(isRetryableTxError({ message: 'Transaction failed due to a write conflict or a deadlock' }), true);
  assert.equal(isRetryableTxError({ code: 'P2002', meta: { modelName: 'LiveInventory' } }), true);
  assert.equal(isRetryableTxError({ code: 'P2002', meta: { modelName: 'Warehouse' } }), false);
  assert.equal(isRetryableTxError(new Error('Not enough stock')), false);

  let calls = 0;
  const value = await retryOnConflict(async () => {
    calls++;
    if (calls < 3) throw { code: 'P2034' };
    return 'done';
  });
  assert.equal(value, 'done');
  assert.equal(calls, 3);

  await assert.rejects(retryOnConflict(async () => { throw new Error('Not enough stock'); }), /Not enough stock/);
});

test('login throttle blocks after repeated failures and resets on success', () => {
  resetLoginThrottle();
  for (let i = 0; i < 8; i++) recordLoginFailure('alice', '10.0.0.1');
  assert.ok(loginRetryAfterSeconds('alice', '10.0.0.1') > 0);
  assert.equal(loginRetryAfterSeconds('bob', '10.0.0.2'), 0);
  recordLoginSuccess('alice');
  assert.equal(loginRetryAfterSeconds('alice', '10.0.0.9'), 0);
  resetLoginThrottle();
});

test('findCallerSite picks a site of the allowed type; global sites count as HQ', () => {
  const sites = [
    { id: 's1', name: 'Sub A', siteType: 'SUB_SITE', isGlobal: false },
    { id: 'c1', name: 'Central', siteType: 'CENTRAL', isGlobal: false },
  ];
  assert.equal(findCallerSite(sites, ['CENTRAL', 'HQ'])?.id, 'c1');
  assert.equal(findCallerSite(sites, ['HQ']), undefined);
  assert.equal(findCallerSite([{ id: 'g', name: 'Global', siteType: 'SUB_SITE', isGlobal: true }], ['HQ'])?.id, 'g');
});

test('withoutSecrets removes password hashes at any depth', () => {
  const out = withoutSecrets({ id: 'u', passwordHash: 'x', employee: { password_hash: 'y', name: 'N' }, list: [{ passwordHash: 'z' }] });
  assert.deepEqual(out, { id: 'u', employee: { name: 'N' }, list: [{}] });
});

test('optionalPaging is off unless asked, and is clamped when on', () => {
  assert.equal(optionalPaging(new URLSearchParams('')), null);
  assert.deepEqual(optionalPaging(new URLSearchParams('page=3&page_size=20')), { page: 3, pageSize: 20, skip: 40, take: 20 });
  assert.equal(optionalPaging(new URLSearchParams('page_size=99999'))?.pageSize, 500);
});

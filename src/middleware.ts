import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifyToken } from './lib/auth';
import { isAuthEnforced } from './lib/auth-mode';

/**
 * Session middleware.
 *
 * - Always strips any x-user-* headers a client sends, then sets them from a
 *   verified token. API routes can therefore trust them (see lib/request-user.ts).
 * - Blocks anonymous requests unless AUTH_ENFORCE=false (sign-in is on by
 *   default). AUTH_ENFORCE=false is only for local development or migration.
 *
 * Browsers send the mm_session cookie that /api/v1/auth/login sets, so the
 * existing pages keep working without changes. API clients can send
 * "Authorization: Bearer <access_token>" instead.
 */

const PUBLIC_PATHS = ['/login', '/api/v1/auth/login'];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const headers = new Headers(request.headers);
  headers.delete('x-user-id');
  headers.delete('x-user-name');
  headers.delete('x-user-role');
  // Never trust a client-sent permission identity; it comes only from the verified token.
  headers.delete('x-employee-user-id');

  const authorization = request.headers.get('authorization');
  const token = authorization?.startsWith('Bearer ')
    ? authorization.slice(7).trim()
    : request.cookies.get(SESSION_COOKIE)?.value;

  const claims = token ? await verifyToken(token, 'access') : null;
  if (claims) {
    headers.set('x-user-id', claims.sub);
    headers.set('x-user-name', encodeURIComponent(claims.name || claims.username));
    headers.set('x-user-role', claims.role || '');
    if (claims.eid) headers.set('x-employee-user-id', claims.eid);
  }

  const enforce = isAuthEnforced();
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  // Scheduled reorder job: passes with the shared secret instead of a user session.
  // The route checks the secret again itself.
  const cronSecret = process.env.REORDER_CRON_SECRET;
  const isCronCall =
    request.method === 'POST' &&
    pathname === '/api/v1/stock/reorder' &&
    Boolean(cronSecret) &&
    request.headers.get('x-cron-secret') === cronSecret;

  if (enforce && !claims && !isPublic && !isCronCall) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json(
        { error: { code: 'UNAUTHORIZED', message: 'Sign in required' } },
        { status: 401 }
      );
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.search = '';
    return NextResponse.redirect(loginUrl);
  }

  if (enforce && claims && pathname === '/login') {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = '/';
    homeUrl.search = '';
    return NextResponse.redirect(homeUrl);
  }

  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};

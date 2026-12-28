import { NextResponse, type NextRequest } from 'next/server';
import { SESSION_COOKIE, verifyToken } from './lib/auth';

/**
 * Session middleware.
 *
 * - Always strips any x-user-* headers a client sends, then sets them from a
 *   verified token. API routes can therefore trust them (see lib/request-user.ts).
 * - Only blocks anonymous requests when AUTH_ENFORCE=true. With it unset the
 *   app behaves as before, so it can be rolled out in two steps: deploy, then
 *   set passwords and switch enforcement on.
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

  const authorization = request.headers.get('authorization');
  const token = authorization?.startsWith('Bearer ')
    ? authorization.slice(7).trim()
    : request.cookies.get(SESSION_COOKIE)?.value;

  const claims = token ? await verifyToken(token, 'access') : null;
  if (claims) {
    headers.set('x-user-id', claims.sub);
    headers.set('x-user-name', encodeURIComponent(claims.name || claims.username));
    headers.set('x-user-role', claims.role || '');
  }

  const enforce = process.env.AUTH_ENFORCE === 'true';
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  // Scheduled reorder job: passes with the shared secret instead of a user session.
  // The route checks the secret again itself.
  const cronSecret = process.env.REORDER_CRON_SECRET;
  const isCronCall =
    request.method === 'POST' &&
    pathname === '/api/v1/stock/reorder' &&
    Boolean(cronSecret) &&
    request.headers.get('x-cron-secret') === cronSecret;

  // Biometric terminals (ADMS push) cannot sign in. The /iclock routes check
  // the device serial number against biometric_devices (and ADMS_ALLOWED_IPS)
  // themselves and expose nothing but punch ingestion.
  const isDeviceCall = pathname.startsWith('/iclock/');

  if (enforce && !claims && !isPublic && !isCronCall && !isDeviceCall) {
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

  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};

import { NextRequest, NextResponse } from 'next/server';

/**
 * The signed-in user as seen by API routes.
 *
 * `src/middleware.ts` verifies the session token and then sets the x-user-*
 * headers on the request. It always removes any x-user-* headers sent by the
 * client first, so routes can trust these values.
 */
export interface RequestUser {
  id: string;
  name: string;
  role: string;
  username?: string;
  employeeId?: string;
}

export function getRequestUser(request: NextRequest): RequestUser | null {
  const id = request.headers.get('x-user-id');
  if (!id) return null;
  let name = request.headers.get('x-user-name') || '';
  try {
    name = decodeURIComponent(name);
  } catch {
    // keep raw value
  }
  return {
    id,
    name,
    role: request.headers.get('x-user-role') || '',
    username: name,
    employeeId: id
  };
}

/** True when AUTH_ENFORCE=true, i.e. the middleware rejects anonymous requests. */
export function authEnforced(): boolean {
  return process.env.AUTH_ENFORCE === 'true';
}

/**
 * True when the request carries the shared secret for scheduled jobs
 * (header x-cron-secret equal to the REORDER_CRON_SECRET environment variable).
 */
export function hasValidCronSecret(request: NextRequest): boolean {
  const secret = process.env.REORDER_CRON_SECRET;
  return Boolean(secret) && request.headers.get('x-cron-secret') === secret;
}

/** Name to store as "who did this": the signed-in user, else the fallback, else "system". */
export function actorName(request: NextRequest, fallback?: string | null): string {
  return getRequestUser(request)?.name || fallback || 'system';
}

/**
 * Role gate for dangerous endpoints. Returns a response to send back when the
 * caller is not allowed, or null when the request may continue.
 * When auth is not enforced it never blocks (existing behaviour).
 */
export function requireRole(request: NextRequest, allowedRoles: string[]): NextResponse | null {
  if (!authEnforced()) return null;

  const user = getRequestUser(request);
  if (!user) {
    return NextResponse.json(
      { error: { code: 'UNAUTHORIZED', message: 'Sign in required' } },
      { status: 401 }
    );
  }

  const allowed = allowedRoles.map((r) => r.toLowerCase());
  if (!allowed.includes(user.role.toLowerCase())) {
    return NextResponse.json(
      { error: { code: 'FORBIDDEN', message: 'Your role cannot perform this action' } },
      { status: 403 }
    );
  }
  return null;
}

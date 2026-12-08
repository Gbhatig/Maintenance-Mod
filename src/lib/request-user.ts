import { NextRequest, NextResponse } from 'next/server';
import { assertPermission, PermissionError } from './employee-provisioning-service';
import type { ErpModuleKey, PermissionCapability } from './iam-constants';
import type { MovementInput } from './stock-service';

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

/**
 * Resolve the active IAM EmployeeUser ID from request headers.
 * `x-employee-user-id` is honored explicitly for IAM-scoped requests;
 * when AUTH_ENFORCE=true, falls back to middleware-verified `x-user-id`.
 */
export function getEmployeeUserId(request: NextRequest): string | null {
  const explicit = request.headers.get('x-employee-user-id');
  if (explicit) return explicit;
  if (authEnforced()) {
    return request.headers.get('x-user-id');
  }
  return null;
}

/**
 * Build a MovementPermissionContext for stock-service.ts -> postMovement().
 * Enforces PermissionError (401/403) whenever an IAM caller is present or AUTH_ENFORCE=true.
 */
export function resolvePermissionContext(
  request: NextRequest,
  opts: {
    siteId: string;
    moduleKey: ErpModuleKey;
    capability: PermissionCapability;
  }
): NonNullable<MovementInput['permissionContext']> | undefined {
  const employeeUserId = getEmployeeUserId(request);
  if (!employeeUserId) {
    if (authEnforced()) {
      throw new PermissionError(opts.moduleKey, opts.capability, 'Sign in required');
    }
    return undefined;
  }
  return {
    employeeUserId,
    siteId: opts.siteId,
    moduleKey: opts.moduleKey,
  };
}

/**
 * Enforce granular IAM task-responsibility permission for an API mutation route.
 */
export async function assertRoutePermission(
  request: NextRequest,
  db: any,
  opts: {
    siteId: string;
    moduleKey: ErpModuleKey;
    capability: PermissionCapability;
  }
): Promise<void> {
  const ctx = resolvePermissionContext(request, opts);
  if (!ctx) return;
  await assertPermission(db, {
    employeeUserId: ctx.employeeUserId,
    siteId: opts.siteId,
    moduleKey: opts.moduleKey,
    capability: opts.capability,
  });
}

import { NextRequest } from 'next/server';
import { authEnforced } from './auth';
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

/** The signed-in account's id when sign-in is enforced (set by the middleware, never by the client). */
export function getEmployeeUserId(request: NextRequest): string | null {
  return authEnforced() ? request.headers.get('x-user-id') : null;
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

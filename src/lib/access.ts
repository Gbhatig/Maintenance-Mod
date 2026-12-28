import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authEnforced } from './auth';
import { findAccessRule } from './access-policy';
import { ERP_MODULES, PERMISSION_CAPABILITIES, emptyPermissionFlags } from './iam-constants';
import type { ErpModuleKey, ModulePermissionFlags, PermissionCapability } from './iam-constants';

const deny = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status });

/** Changes whenever the password does, so old sessions stop working after a reset. */
export const passwordVersion = (passwordHash: string) =>
  createHash('sha256').update(passwordHash).digest('hex').slice(0, 16);

/** The signed-in account, freshly read from the database, or null when it may not be used. */
export async function loadAccount(request: NextRequest) {
  const id = request.headers.get('x-user-id');
  if (!id) return null;
  const user = await prisma.employeeUser.findUnique({
    where: { id },
    include: {
      roleTemplate: true,
      site: { select: { id: true, name: true } },
      employee: { select: { name: true, email: true, isDeleted: true } },
      permissionGrants: { where: { isDeleted: false } },
    },
  });
  if (!user || user.isDeleted || user.status !== 'ACTIVE' || user.employee?.isDeleted) return null;
  if (request.headers.get('x-user-pv') !== passwordVersion(user.passwordHash)) return null;
  return user;
}
export type Account = NonNullable<Awaited<ReturnType<typeof loadAccount>>>;

export const isAdmin = (account: Account) => account.roleTemplate.code === 'PLANT_ADMIN';

export const accountCan = (account: Account, module: ErpModuleKey, capability: PermissionCapability) =>
  account.permissionGrants.some((g) => g.moduleKey === module && g.canAccess && g[capability]);

/** Everything the account may do at any of its sites, for showing and hiding buttons. */
export function effectivePermissions(account: Account) {
  const out = {} as Record<ErpModuleKey, ModulePermissionFlags>;
  for (const m of ERP_MODULES) {
    out[m.key] = emptyPermissionFlags();
    for (const c of PERMISSION_CAPABILITIES) out[m.key][c.key] = accountCan(account, m.key, c.key);
  }
  return out;
}

/**
 * First line of every API handler. Returns the refusal to send back, or null to continue.
 * The rule comes from ACCESS_POLICY; an action without a rule is refused.
 */
export async function authorize(request: NextRequest): Promise<NextResponse | null> {
  if (!authEnforced()) return null;

  const account = await loadAccount(request);
  if (!account) return deny(401, 'UNAUTHORIZED', 'Please sign in again.');
  if (account.mustResetPassword) {
    return deny(403, 'PASSWORD_CHANGE_REQUIRED', 'Set a new password before continuing.');
  }

  const rule = findAccessRule(request.method, new URL(request.url).pathname);
  if (rule === 'SIGNED_IN') return null;
  if (rule === 'ADMIN' && isAdmin(account)) return null;
  if (Array.isArray(rule) && accountCan(account, rule[0], rule[1])) return null;
  return deny(403, 'FORBIDDEN', `Your role (${account.roleTemplate.name}) is not allowed to do this.`);
}

/** Extra gate inside a handler for the few steps only a Plant Administrator may do. */
export async function requireAdmin(request: NextRequest): Promise<NextResponse | null> {
  if (!authEnforced()) return null;
  const account = await loadAccount(request);
  if (account && isAdmin(account)) return null;
  return deny(403, 'FORBIDDEN', 'Only a Plant Administrator can do this.');
}

/** Refuses when the signed-in person created or last changed the document they want to approve. */
export function refuseOwnApproval(
  request: NextRequest,
  people: Array<string | null | undefined>
): NextResponse | null {
  if (!authEnforced()) return null;
  let me = request.headers.get('x-user-name') || '';
  try {
    me = decodeURIComponent(me);
  } catch {
    // keep raw value
  }
  const same = (p: string | null | undefined) => !!p && p.trim().toLowerCase() === me.trim().toLowerCase();
  return people.some(same)
    ? deny(403, 'SELF_APPROVAL_BLOCKED', 'You created or last changed this, so someone else must approve it.')
    : null;
}

/** Never send password hashes to the browser. */
export function withoutPassword<T extends { passwordHash?: unknown }>(user: T): Omit<T, 'passwordHash'> {
  const { passwordHash: _hidden, ...safe } = user;
  return safe;
}

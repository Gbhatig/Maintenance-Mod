import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authEnforced } from './auth';
import { FEATURE_CAPABILITIES, findAccessRule, permissionsOf } from './access-policy';
import { ERP_MODULES, emptyPermissionFlags, featureFlags, getRoleTemplateSpec, isAdminRole } from './iam-constants';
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
      site: { select: { id: true, name: true, siteType: true, isGlobal: true } },
      employee: { select: { name: true, email: true, isDeleted: true } },
      permissionGrants: { where: { isDeleted: false } },
    },
  });
  if (!user || user.isDeleted || user.status !== 'ACTIVE' || user.employee?.isDeleted) return null;
  if (request.headers.get('x-user-pv') !== passwordVersion(user.passwordHash)) return null;
  return user;
}
export type Account = NonNullable<Awaited<ReturnType<typeof loadAccount>>>;

export const isSuperAdmin = (account: Account) => account.roleTemplate.code === 'SUPER_ADMIN';

type AccessHolder = {
  roleTemplate: { code: string };
  permissionGrants: Array<{ siteId: string; moduleKey: string }>;
};

/** The person's flags for a feature, once for each site they have settings at. */
function flagsPerSite(holder: AccessHolder, module: ErpModuleKey): ModulePermissionFlags[] {
  const sites = Array.from(new Set(holder.permissionGrants.map((g) => g.siteId)));
  return (sites.length ? sites : ['']).map((siteId) =>
    featureFlags(
      module,
      (key) => holder.permissionGrants.find((g) => g.siteId === siteId && g.moduleKey === key),
      holder.roleTemplate.code
    )
  );
}

export const accountCan = (account: AccessHolder, module: ErpModuleKey, capability: PermissionCapability) =>
  flagsPerSite(account, module).some((f) => f.canAccess && f[capability]);

/** Everything the account may do at any of its sites, for showing and hiding buttons. */
export function effectivePermissions(account: AccessHolder) {
  const out = {} as Record<ErpModuleKey, ModulePermissionFlags>;
  for (const m of ERP_MODULES) {
    out[m.key] = emptyPermissionFlags();
    for (const f of flagsPerSite(account, m.key)) {
      if (!f.canAccess) continue;
      for (const c of Object.keys(f) as PermissionCapability[]) out[m.key][c] = out[m.key][c] || f[c];
    }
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
  if (rule && isSuperAdmin(account)) return null;
  if (rule && permissionsOf(rule).some(([feature, capability]) => accountCan(account, feature, capability))) return null;
  return deny(403, 'FORBIDDEN', `Your role (${account.roleTemplate.name}) is not allowed to do this.`);
}

/** Extra gate inside a handler, for a step that needs more than the action's own rule. */
export async function requirePermission(
  request: NextRequest,
  module: ErpModuleKey,
  capability: PermissionCapability
): Promise<NextResponse | null> {
  if (!authEnforced()) return null;
  const account = await loadAccount(request);
  if (account && accountCan(account, module, capability)) return null;
  return deny(403, 'FORBIDDEN', 'You do not have permission to do this.');
}

type FlagMatrix = Partial<Record<ErpModuleKey, Partial<ModulePermissionFlags>>>;

/** True when `wanted` holds nothing that matters beyond what `own` has. */
function withinAccess(wanted: FlagMatrix, own: Record<ErpModuleKey, ModulePermissionFlags>) {
  return ERP_MODULES.every(({ key }) =>
    Array.from(FEATURE_CAPABILITIES[key]).every((c) => !wanted[key]?.[c] || (own[key].canAccess && own[key][c]))
  );
}

const actsForAllSites = (a: Account) =>
  isAdminRole(a.roleTemplate.code) || Boolean(a.site?.isGlobal) || ['HQ', 'CENTRAL'].includes(a.site?.siteType ?? '');

/**
 * Who may manage whose login. A Super Administrator may manage everyone. Anyone else with
 * "Logins & Access" may not touch administrators, may not manage someone who can do more
 * than they can, and may not give out anything they do not have themselves.
 */
export async function refuseManaging(
  request: NextRequest,
  change: {
    targetId?: string;
    siteId?: string;
    roleCode?: string;
    patches?: Array<{ moduleKey: ErpModuleKey; flags: Partial<ModulePermissionFlags> }>;
  }
): Promise<NextResponse | null> {
  if (!authEnforced()) return null;
  const me = await loadAccount(request);
  if (!me) return deny(401, 'UNAUTHORIZED', 'Please sign in again.');
  if (isSuperAdmin(me)) return null;
  const own = effectivePermissions(me);
  const sites = [change.siteId];

  if (change.targetId) {
    const target = await prisma.employeeUser.findUnique({
      where: { id: change.targetId },
      include: { roleTemplate: true, permissionGrants: { where: { isDeleted: false } } },
    });
    if (!target) return deny(404, 'NOT_FOUND', 'Account not found.');
    if (isAdminRole(target.roleTemplate.code)) {
      return deny(403, 'FORBIDDEN', "Only a Super Administrator can change an administrator's account.");
    }
    if (!withinAccess(effectivePermissions(target), own)) {
      return deny(403, 'FORBIDDEN', 'This person can do things you cannot, so you cannot manage their account.');
    }
    sites.push(target.siteId);
  }
  if (!actsForAllSites(me) && sites.some((s) => s && s !== me.siteId)) {
    return deny(403, 'FORBIDDEN', 'You can only manage accounts at your own site.');
  }
  if (change.roleCode) {
    if (isAdminRole(change.roleCode)) {
      return deny(403, 'FORBIDDEN', 'Only a Super Administrator can make someone an administrator.');
    }
    if (!withinAccess(getRoleTemplateSpec(change.roleCode).grants, own)) {
      return deny(403, 'FORBIDDEN', 'This role can do things you cannot, so you cannot give it.');
    }
  }
  const wanted: FlagMatrix = Object.fromEntries((change.patches ?? []).map((p) => [p.moduleKey, p.flags]));
  if (!withinAccess(wanted, own)) {
    return deny(403, 'FORBIDDEN', 'You cannot give access that you do not have yourself.');
  }
  return null;
}

/** Stops people removing or deactivating their own employee record, or an administrator's. */
export async function refuseRemovingEmployee(request: NextRequest, employeeId: string): Promise<NextResponse | null> {
  if (!authEnforced()) return null;
  const me = await loadAccount(request);
  if (!me) return deny(401, 'UNAUTHORIZED', 'Please sign in again.');
  if (me.employeeId === employeeId) return deny(403, 'FORBIDDEN', 'You cannot remove yourself.');
  if (isSuperAdmin(me)) return null;
  const target = await prisma.employeeUser.findUnique({ where: { employeeId }, include: { roleTemplate: true } });
  return target && isAdminRole(target.roleTemplate.code)
    ? deny(403, 'FORBIDDEN', 'Only a Super Administrator can remove an administrator.')
    : null;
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

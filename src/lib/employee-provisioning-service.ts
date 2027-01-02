import crypto from 'node:crypto';
import { hashPassword } from './password';
import {
  ERP_MODULES,
  PERMISSION_CAPABILITIES,
  ROLE_TEMPLATE_DEFINITIONS,
  allFeatureFlags,
  emptyPermissionFlags,
  featureFlags,
  getRoleTemplateSpec,
  isAdminRole,
  pickFlags,
  type ErpModuleKey,
  type ModulePermissionFlags,
  type PermissionCapability,
  type RoleTemplateCode,
} from './iam-constants';

export class PermissionError extends Error {
  status: number;
  code: string;
  moduleKey: string;
  capability: string;

  constructor(moduleKey: string, capability: string, message?: string) {
    super(message || `Requires [${capability}] responsibility on [${moduleKey}]`);
    this.name = 'PermissionError';
    this.status = 403;
    this.code = 'FORBIDDEN';
    this.moduleKey = moduleKey;
    this.capability = capability;
  }
}

export function generateTempPassword(): string {
  // Unambiguous alphanumeric token (avoids 0/O, 1/l/I)
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(12);
  let out = '';
  for (let i = 0; i < 12; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return `Tgs@${out.slice(0, 8)}`;
}

function buildUsername(name: string, empCode: string): string {
  const base = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 24);
  const suffix = empCode.toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${base || 'user'}.${suffix}`;
}

const TX = { timeout: 15000, maxWait: 10000 };

/** A role's access for every feature. Roles saved before a feature existed have no entry for it. */
function roleFlags(role: { code: string; baselineGrants?: string | null } | null | undefined) {
  const code = role?.code || 'AUDITOR_READONLY';
  let stored: Partial<Record<ErpModuleKey, object>> = getRoleTemplateSpec(code).grants;
  try {
    if (role?.baselineGrants) stored = JSON.parse(role.baselineGrants);
  } catch {
    // Unreadable: use the built-in definition.
  }
  return allFeatureFlags((key) => stored[key], code);
}

/** Idempotently seed the standard RoleTemplate rows into the database. */
export async function ensureRoleTemplates(db: any) {
  const existing = await db.roleTemplate.findMany({ where: { isDeleted: false } });
  const byCode = new Map<string, any>(existing.map((r: any) => [r.code, r]));

  for (const spec of ROLE_TEMPLATE_DEFINITIONS) {
    if (!byCode.has(spec.code)) {
      const created = await db.roleTemplate.create({
        data: {
          code: spec.code,
          name: spec.name,
          description: spec.description,
          baselineGrants: JSON.stringify(spec.grants),
          isSystem: true,
          isDeleted: false,
        },
      });
      byCode.set(spec.code, created);
    }
  }

  return Array.from(byCode.values());
}

export interface ProvisionEmployeeInput {
  name: string;
  email?: string | null;
  mobile?: string | null;
  siteId: string;
  department: string;
  departmentId?: string | null;
  roleId?: string | null;
  roleTemplateCode: RoleTemplateCode | string;
  actor?: string;
  employeeId?: string | null;
  landingPage?: string;
  warehouseIds?: string[];
}

/**
 * Zero-touch atomic onboarding: creates/links Employee + User + EmployeeUser,
 * seeds full UserPermissionGrant matrix from RoleTemplate, and records AccessAuditLog.
 */
export async function createAndProvisionEmployee(db: any, input: ProvisionEmployeeInput) {
  const runInTx = async (tx: any) => {
    await ensureRoleTemplates(tx);

    const roleTemplate = await tx.roleTemplate.findUnique({
      where: { code: input.roleTemplateCode },
    });
    if (!roleTemplate || roleTemplate.isDeleted) {
      throw new Error(`RoleTemplate "${input.roleTemplateCode}" not found`);
    }

    const existingEmpCount = await tx.employeeUser.count();
    const empBaseCount = tx.employee ? await tx.employee.count() : existingEmpCount;
    let seq = Math.max(existingEmpCount, empBaseCount) + 1;
    let employeeCode = `EMP-${String(seq).padStart(4, '0')}`;
    while (await tx.employeeUser.findUnique({ where: { employeeCode } })) {
      seq += 1;
      employeeCode = `EMP-${String(seq).padStart(4, '0')}`;
    }

    const username = buildUsername(input.name, employeeCode);
    const temporaryPassword = generateTempPassword();
    const passwordHash = await hashPassword(temporaryPassword);

    // Create linked Employee + User records when Employee table is active and no employeeId was supplied
    let linkedEmployeeId = input.employeeId || null;
    if (!linkedEmployeeId && input.departmentId && input.roleId && tx.employee) {
      const emp = await tx.employee.create({
        data: {
          empCode: employeeCode,
          name: input.name.trim(),
          mobile: input.mobile?.trim() || null,
          email: input.email?.trim() || null,
          departmentId: input.departmentId,
          roleId: input.roleId,
          landingPage: input.landingPage || 'DEFAULT',
          sites: { create: [{ siteId: input.siteId }] },
          warehouses:
            input.warehouseIds && input.warehouseIds.length > 0
              ? { create: input.warehouseIds.map((wId) => ({ warehouseId: wId })) }
              : undefined,
        },
      });
      linkedEmployeeId = emp.id;

      if (tx.user) {
        await tx.user.create({
          data: {
            employeeId: emp.id,
            username,
            passwordHash,
            isLocked: false,
          },
        });
      }
    }

    const employeeUser = await tx.employeeUser.create({
      data: {
        employeeId: linkedEmployeeId,
        employeeCode,
        username,
        passwordHash,
        mustResetPassword: true,
        siteId: input.siteId,
        department: input.department.trim(),
        roleTemplateId: roleTemplate.id,
        status: 'ACTIVE',
        isDeleted: false,
      },
    });

    const baseline = roleFlags(roleTemplate);

    const grants: any[] = [];
    for (const mod of ERP_MODULES) {
      const grant = await tx.userPermissionGrant.create({
        data: {
          employeeUserId: employeeUser.id,
          siteId: input.siteId,
          moduleKey: mod.key,
          ...baseline[mod.key],
          isCustomOverride: false,
          isDeleted: false,
        },
      });
      grants.push(grant);
    }

    await tx.accessAuditLog.create({
      data: {
        employeeUserId: employeeUser.id,
        siteId: input.siteId,
        action: 'PROVISIONED',
        actor: input.actor || 'Admin',
        beforeState: JSON.stringify({}),
        afterState: JSON.stringify({
          employeeCode,
          username,
          roleTemplate: roleTemplate.code,
          department: input.department,
          siteId: input.siteId,
          grantsCount: grants.length,
        }),
      },
    });

    return {
      employeeUser,
      roleTemplate,
      temporaryPassword,
      grants,
    };
  };

  return typeof db.$transaction === 'function' ? db.$transaction(runInTx, TX) : runInTx(db);
}

export interface PermissionOverridePatch {
  moduleKey: ErpModuleKey;
  flags: Partial<ModulePermissionFlags>;
}

/**
 * Live permission override editor: updates per-module flags for an EmployeeUser,
 * marks isCustomOverride relative to RoleTemplate baseline, and logs AccessAuditLog.
 */
export async function updateEmployeePermissions(
  db: any,
  params: {
    employeeUserId: string;
    siteId?: string;
    patches: PermissionOverridePatch[];
    actor?: string;
  }
) {
  const runInTx = async (tx: any) => {
    const user = await tx.employeeUser.findUnique({
      where: { id: params.employeeUserId },
      include: { roleTemplate: true },
    });
    if (!user || user.isDeleted) {
      throw new Error('EmployeeUser not found');
    }

    const targetSiteId = params.siteId || user.siteId;
    const roleCode = user.roleTemplate?.code || 'AUDITOR_READONLY';
    if (roleCode === 'SUPER_ADMIN') {
      throw new Error('A Super Administrator always has full access. Change their role first.');
    }
    const baseline = roleFlags(user.roleTemplate);
    const rows: any[] = await tx.userPermissionGrant.findMany({
      where: { employeeUserId: user.id, siteId: targetSiteId, isDeleted: false },
    });
    // At another site there is nothing yet, so start from the role.
    const before = rows.length
      ? allFeatureFlags((key) => rows.find((r) => r.moduleKey === key), roleCode)
      : baseline;

    // Features that were still following a module being changed keep what they have now:
    // only the features that were asked for may change.
    const patches = [...params.patches];
    for (const mod of ERP_MODULES) {
      const parentChanges = mod.parent && params.patches.some((p) => p.moduleKey === mod.parent);
      if (parentChanges && !patches.some((p) => p.moduleKey === mod.key)) patches.push({ moduleKey: mod.key, flags: {} });
    }

    const beforeSnapshot: Record<string, ModulePermissionFlags> = {};
    const afterSnapshot: Record<string, ModulePermissionFlags> = {};
    const updatedGrants: any[] = [];

    for (const patch of patches) {
      const existing = rows.find((r) => r.moduleKey === patch.moduleKey);
      const prevFlags = before[patch.moduleKey];
      const nextFlags = emptyPermissionFlags({ ...prevFlags, ...pickFlags(patch.flags) });
      const changed = PERMISSION_CAPABILITIES.some((cap) => nextFlags[cap.key] !== prevFlags[cap.key]);
      if (existing && !changed) {
        updatedGrants.push(existing);
        continue;
      }
      if (changed) {
        beforeSnapshot[patch.moduleKey] = prevFlags;
        afterSnapshot[patch.moduleKey] = nextFlags;
      }
      const isCustomOverride = PERMISSION_CAPABILITIES.some(
        (cap) => nextFlags[cap.key] !== baseline[patch.moduleKey][cap.key]
      );
      // Upsert: a soft-deleted row may still hold this employee, site and feature.
      updatedGrants.push(
        await tx.userPermissionGrant.upsert({
          where: {
            employeeUserId_siteId_moduleKey: {
              employeeUserId: user.id,
              siteId: targetSiteId,
              moduleKey: patch.moduleKey,
            },
          },
          update: { ...nextFlags, isCustomOverride, isDeleted: false },
          create: {
            employeeUserId: user.id,
            siteId: targetSiteId,
            moduleKey: patch.moduleKey,
            ...nextFlags,
            isCustomOverride,
            isDeleted: false,
          },
        })
      );
    }
    if (Object.keys(afterSnapshot).length === 0) return updatedGrants;

    await tx.accessAuditLog.create({
      data: {
        employeeUserId: user.id,
        siteId: targetSiteId,
        action: 'PERMISSION_UPDATED',
        actor: params.actor || 'Admin',
        beforeState: JSON.stringify(beforeSnapshot),
        afterState: JSON.stringify(afterSnapshot),
      },
    });

    return updatedGrants;
  };

  return typeof db.$transaction === 'function' ? db.$transaction(runInTx, TX) : runInTx(db);
}

/**
 * Deterministic permission guard for API routes & stock-service mutations.
 * Throws PermissionError (403 FORBIDDEN) when the employee lacks the capability.
 */
export async function assertPermission(
  db: any,
  params: {
    employeeUserId: string;
    siteId: string;
    moduleKey: ErpModuleKey;
    capability: PermissionCapability;
  }
): Promise<void> {
  const user = await db.employeeUser.findUnique({
    where: { id: params.employeeUserId },
    select: {
      id: true,
      status: true,
      isDeleted: true,
      siteId: true,
      roleTemplate: { select: { code: true } },
      site: { select: { isGlobal: true, siteType: true } },
    },
  });

  if (!user || user.isDeleted || user.status !== 'ACTIVE') {
    throw new PermissionError(
      params.moduleKey,
      params.capability,
      'User account is inactive or not provisioned.'
    );
  }

  const roleCode = user.roleTemplate?.code || '';
  if (roleCode === 'SUPER_ADMIN') return;

  const rowAt = async (siteId: string, moduleKey: ErpModuleKey) => {
    const row = await db.userPermissionGrant.findUnique({
      where: { employeeUserId_siteId_moduleKey: { employeeUserId: params.employeeUserId, siteId, moduleKey } },
    });
    return row && !row.isDeleted ? row : null;
  };
  // The feature's own setting, else that of the module it belongs to.
  const parent = ERP_MODULES.find((m) => m.key === params.moduleKey)?.parent;
  const grantAt = async (siteId: string) =>
    (await rowAt(siteId, params.moduleKey)) ?? (parent ? rowAt(siteId, parent) : null);
  // Administrators, and staff of HQ, Central or Global sites, act for every site.
  // Everyone else only for a site they were given.
  const actsForAllSites =
    isAdminRole(roleCode) || Boolean(user.site?.isGlobal) || ['HQ', 'CENTRAL'].includes(user.site?.siteType);
  let grant = params.siteId ? await grantAt(params.siteId) : null;
  if (!grant && user.siteId && (actsForAllSites || !params.siteId)) grant = await grantAt(user.siteId);

  const flags = featureFlags(params.moduleKey, () => grant, roleCode);
  if (!flags.canAccess || !flags[params.capability]) {
    throw new PermissionError(params.moduleKey, params.capability);
  }
}

/** Give the account a new one-time password. Signs the person out everywhere. */
export async function resetEmployeePassword(db: any, params: { employeeUserId: string; actor: string }) {
  const user = await db.employeeUser.findUnique({ where: { id: params.employeeUserId } });
  if (!user || user.isDeleted) throw new Error('Account not found');
  const temporaryPassword = generateTempPassword();
  await db.employeeUser.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(temporaryPassword), mustResetPassword: true },
  });
  await db.accessAuditLog.create({
    data: {
      employeeUserId: user.id,
      siteId: user.siteId,
      action: 'PASSWORD_RESET',
      actor: params.actor,
      beforeState: '{}',
      afterState: '{}',
    },
  });
  return { username: user.username, temporaryPassword };
}

/** Enable or disable an account, or move it to another role (which resets its permissions to that role). */
export async function updateEmployeeAccount(
  db: any,
  params: { employeeUserId: string; status?: string; roleTemplateCode?: string; actor: string }
) {
  return db.$transaction(async (tx: any) => {
    if (params.roleTemplateCode) await ensureRoleTemplates(tx);
    const user = await tx.employeeUser.findUnique({
      where: { id: params.employeeUserId },
      include: { roleTemplate: true },
    });
    if (!user || user.isDeleted) throw new Error('Account not found');

    const data: any = {};
    if (params.status) data.status = params.status;
    if (params.roleTemplateCode && params.roleTemplateCode !== user.roleTemplate.code) {
      const role = await tx.roleTemplate.findUnique({ where: { code: params.roleTemplateCode } });
      if (!role || role.isDeleted) throw new Error('Unknown role');
      data.roleTemplateId = role.id;
      const grants = getRoleTemplateSpec(role.code).grants;
      for (const mod of ERP_MODULES) {
        await tx.userPermissionGrant.updateMany({
          where: { employeeUserId: user.id, moduleKey: mod.key },
          data: { ...grants[mod.key], isCustomOverride: false },
        });
      }
    }
    await tx.employeeUser.update({ where: { id: user.id }, data });
    await tx.accessAuditLog.create({
      data: {
        employeeUserId: user.id,
        siteId: user.siteId,
        action: 'ACCOUNT_UPDATED',
        actor: params.actor,
        beforeState: JSON.stringify({ status: user.status, role: user.roleTemplate.code }),
        afterState: JSON.stringify({
          status: params.status || user.status,
          role: params.roleTemplateCode || user.roleTemplate.code,
        }),
      },
    });
  }, TX);
}

/**
 * Create or recover a Plant Administrator from the command line
 * (npm run user:set-password), for first setup or a forgotten admin password.
 */
export async function setAccountPassword(
  db: any,
  params: { username: string; password: string; empCode?: string }
): Promise<string> {
  const username = params.username.trim().toLowerCase();
  const passwordHash = await hashPassword(params.password);
  const existing = await db.employeeUser.findUnique({ where: { username } });
  if (existing) {
    await db.employeeUser.update({
      where: { id: existing.id },
      data: { passwordHash, mustResetPassword: false, status: 'ACTIVE', isDeleted: false },
    });
    return `Password updated for "${username}".`;
  }

  const empCode = params.empCode || (username === 'admin' ? 'EMP-0001' : '');
  const employee = await db.employee.findFirst({
    where: { empCode, isDeleted: false },
    include: { sites: true, department: true },
  });
  if (!employee) throw new Error(`No account "${username}" and no employee "${empCode}". Add the employee code as a third argument.`);
  if (await db.employeeUser.findFirst({ where: { OR: [{ employeeId: employee.id }, { employeeCode: empCode }] } })) {
    throw new Error(`Employee ${empCode} already has an account under another username.`);
  }
  const siteId = employee.sites[0]?.siteId || (await db.site.findFirst({ where: { isDeleted: false } }))?.id;
  if (!siteId) throw new Error('Create a site first.');

  await ensureRoleTemplates(db);
  const role = await db.roleTemplate.findUnique({ where: { code: 'PLANT_ADMIN' } });
  const grants = getRoleTemplateSpec('PLANT_ADMIN').grants;
  await db.employeeUser.create({
    data: {
      employeeId: employee.id,
      employeeCode: empCode,
      username,
      passwordHash,
      mustResetPassword: false,
      siteId,
      department: employee.department?.name || 'Administration',
      roleTemplateId: role.id,
      permissionGrants: { create: ERP_MODULES.map((m) => ({ siteId, moduleKey: m.key, ...grants[m.key] })) },
    },
  });
  return `Created Plant Administrator "${username}" for employee ${empCode}.`;
}

/**
 * Make an existing account a Super Administrator from the command line
 * (npm run user:make-super-admin). The first one can only be made this way;
 * after that a Super Administrator can appoint others on screen.
 */
export async function makeSuperAdmin(db: any, rawUsername: string): Promise<string> {
  const username = rawUsername.trim().toLowerCase();
  const user = await db.employeeUser.findUnique({ where: { username } });
  if (!user || user.isDeleted) throw new Error(`No account "${username}".`);
  await updateEmployeeAccount(db, {
    employeeUserId: user.id,
    status: 'ACTIVE',
    roleTemplateCode: 'SUPER_ADMIN',
    actor: 'command line',
  });
  return `"${username}" is now a Super Administrator.`;
}

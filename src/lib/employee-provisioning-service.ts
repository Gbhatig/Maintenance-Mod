import crypto from 'node:crypto';
import { hashPassword } from './password';
import {
  ERP_MODULES,
  PERMISSION_CAPABILITIES,
  ROLE_TEMPLATE_DEFINITIONS,
  emptyPermissionFlags,
  getRoleTemplateSpec,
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

/** Idempotently seed the 6 standard RoleTemplate rows into the database. */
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

    const baselineSpec = getRoleTemplateSpec(roleTemplate.code);
    let parsedBaseline: Record<string, ModulePermissionFlags> = baselineSpec.grants;
    try {
      parsedBaseline = JSON.parse(roleTemplate.baselineGrants);
    } catch {
      parsedBaseline = baselineSpec.grants;
    }

    const grants: any[] = [];
    for (const mod of ERP_MODULES) {
      const flags = emptyPermissionFlags(parsedBaseline[mod.key] || {});
      const grant = await tx.userPermissionGrant.create({
        data: {
          employeeUserId: employeeUser.id,
          siteId: input.siteId,
          moduleKey: mod.key,
          ...flags,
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

  return typeof db.$transaction === 'function' ? db.$transaction(runInTx) : runInTx(db);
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
    const baselineSpec = getRoleTemplateSpec(user.roleTemplate?.code || 'AUDITOR_READONLY');
    let baselineGrants: Record<string, ModulePermissionFlags> = baselineSpec.grants;
    try {
      if (user.roleTemplate?.baselineGrants) {
        baselineGrants = JSON.parse(user.roleTemplate.baselineGrants);
      }
    } catch {
      baselineGrants = baselineSpec.grants;
    }

    const beforeSnapshot: Record<string, ModulePermissionFlags> = {};
    const afterSnapshot: Record<string, ModulePermissionFlags> = {};
    const updatedGrants: any[] = [];

    for (const patch of params.patches) {
      const existing = await tx.userPermissionGrant.findUnique({
        where: {
          employeeUserId_siteId_moduleKey: {
            employeeUserId: user.id,
            siteId: targetSiteId,
            moduleKey: patch.moduleKey,
          },
        },
      });

      const baseFlags = emptyPermissionFlags(baselineGrants[patch.moduleKey] || {});
      const prevFlags = existing
        ? emptyPermissionFlags(existing)
        : emptyPermissionFlags(baseFlags);

      const nextFlags = emptyPermissionFlags({
        ...prevFlags,
        ...patch.flags,
      });

      const isCustomOverride = PERMISSION_CAPABILITIES.some(
        (cap) => nextFlags[cap.key] !== baseFlags[cap.key]
      );

      beforeSnapshot[patch.moduleKey] = prevFlags;
      afterSnapshot[patch.moduleKey] = nextFlags;

      if (existing) {
        const updated = await tx.userPermissionGrant.update({
          where: { id: existing.id },
          data: {
            ...nextFlags,
            isCustomOverride,
            isDeleted: false,
          },
        });
        updatedGrants.push(updated);
      } else {
        const created = await tx.userPermissionGrant.create({
          data: {
            employeeUserId: user.id,
            siteId: targetSiteId,
            moduleKey: patch.moduleKey,
            ...nextFlags,
            isCustomOverride,
            isDeleted: false,
          },
        });
        updatedGrants.push(created);
      }
    }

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

  return typeof db.$transaction === 'function' ? db.$transaction(runInTx) : runInTx(db);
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
    select: { id: true, status: true, isDeleted: true },
  });

  if (!user || user.isDeleted || user.status !== 'ACTIVE') {
    throw new PermissionError(
      params.moduleKey,
      params.capability,
      'User account is inactive or not provisioned.'
    );
  }

  const grant = await db.userPermissionGrant.findUnique({
    where: {
      employeeUserId_siteId_moduleKey: {
        employeeUserId: params.employeeUserId,
        siteId: params.siteId,
        moduleKey: params.moduleKey,
      },
    },
  });

  if (!grant || grant.isDeleted || !grant.canAccess || !grant[params.capability]) {
    throw new PermissionError(params.moduleKey, params.capability);
  }
}

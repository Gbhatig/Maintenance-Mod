import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { apiErrorResponse } from '@/lib/api-error';
import { authEnforced, getRequestUser } from '@/lib/request-user';
import { isSuperAdminRole, normalizeUserRole } from '@/lib/roles';
import { getRoleTemplateSpec, type ErpModuleKey, type ModulePermissionFlags } from '@/lib/iam-constants';

function buildPermissionGrants(params: {
  roleCode: string;
  iamGrants?: Array<any>;
  baselineGrantsJson?: string | null;
}): Partial<Record<ErpModuleKey, Partial<ModulePermissionFlags>>> {
  const { roleCode, iamGrants, baselineGrantsJson } = params;

  if (iamGrants && iamGrants.length > 0) {
    const map: Partial<Record<ErpModuleKey, Partial<ModulePermissionFlags>>> = {};
    for (const g of iamGrants) {
      if (g.isDeleted) continue;
      map[g.moduleKey as ErpModuleKey] = {
        canAccess: Boolean(g.canAccess),
        canRead: Boolean(g.canRead),
        canWrite: Boolean(g.canWrite),
        canDelete: Boolean(g.canDelete),
        canApprovePO: Boolean(g.canApprovePO),
        canPostStockMovement: Boolean(g.canPostStockMovement),
        canExecuteCuttingPlan: Boolean(g.canExecuteCuttingPlan),
        canRunMaterialConversion: Boolean(g.canRunMaterialConversion),
        canProcessVendorReturn: Boolean(g.canProcessVendorReturn),
        canBulkCsvImportExport: Boolean(g.canBulkCsvImportExport),
      };
    }
    return map;
  }

  if (baselineGrantsJson) {
    try {
      const parsed = JSON.parse(baselineGrantsJson);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {
      // fall through to template spec
    }
  }

  return getRoleTemplateSpec(roleCode).grants;
}

export async function GET(request: NextRequest) {
  try {
    const reqUser = getRequestUser(request);
    if (!reqUser) {
      if (!authEnforced()) {
        return NextResponse.json({
          data: {
            id: 'dev-anonymous',
            username: 'superadmin',
            name: 'Super Admin (Auth Disabled)',
            role: 'SUPER_ADMIN',
            is_super_admin: true,
            site_ids: [],
            sites: [],
            warehouse_ids: [],
            permissionGrants: getRoleTemplateSpec('SUPER_ADMIN').grants,
            landing_page: 'DEFAULT',
          },
        });
      }
      return NextResponse.json(
        { error: { code: 'UNAUTHORIZED', message: 'Sign in required' } },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: reqUser.id },
      include: {
        employee: {
          include: {
            role: true,
            department: true,
            sites: { include: { site: true } },
            warehouses: { include: { warehouse: true } },
          },
        },
      },
    });

    if (!user || user.isLocked) {
      return NextResponse.json(
        { error: { code: 'UNAUTHORIZED', message: 'User account is locked or not found' } },
        { status: 401 }
      );
    }

    const employee = user.employee;
    let employeeUser: any = null;
    if (employee?.id && (prisma as any).employeeUser) {
      try {
        employeeUser = await (prisma as any).employeeUser.findUnique({
          where: { employeeId: employee.id },
          include: {
            site: true,
            roleTemplate: true,
            permissionGrants: { where: { isDeleted: false } },
          },
        });
      } catch {
        employeeUser = null;
      }
    }

    const rawRole = employee?.role?.name || employeeUser?.roleTemplate?.code || reqUser.role || 'OPERATOR';
    const role = normalizeUserRole(rawRole);
    const isSuperAdmin = isSuperAdminRole(role);

    // Collect dedicated sites from DB (EmployeeSite + EmployeeUser.site)
    const siteMap = new Map<string, { id: string; code: string; name: string; site_type: string; is_global: boolean }>();
    for (const s of employee?.sites || []) {
      if (s.site && !s.site.isDeleted) {
        siteMap.set(s.site.id, {
          id: s.site.id,
          code: s.site.code,
          name: s.site.name,
          site_type: s.site.siteType || 'SUB_SITE',
          is_global: Boolean(s.site.isGlobal),
        });
      }
    }
    if (employeeUser?.site && !employeeUser.site.isDeleted && !siteMap.has(employeeUser.site.id)) {
      siteMap.set(employeeUser.site.id, {
        id: employeeUser.site.id,
        code: employeeUser.site.code,
        name: employeeUser.site.name,
        site_type: employeeUser.site.siteType || 'SUB_SITE',
        is_global: Boolean(employeeUser.site.isGlobal),
      });
    }

    const sites = Array.from(siteMap.values());
    const siteIds = sites.map((s) => s.id);
    const warehouseIds = employee?.warehouses.map((w) => w.warehouseId) || [];

    const permissionGrants = buildPermissionGrants({
      roleCode: employeeUser?.roleTemplate?.code || role,
      iamGrants: employeeUser?.permissionGrants,
      baselineGrantsJson: employeeUser?.roleTemplate?.baselineGrants,
    });

    return NextResponse.json({
      data: {
        id: user.id,
        username: user.username,
        employee_id: employee?.id || null,
        name: employee?.name || user.username,
        role,
        empCode: employee?.empCode || employeeUser?.employeeCode || '',
        department: employee?.department?.name || employeeUser?.department || '',
        email: employee?.email || '',
        is_super_admin: isSuperAdmin,
        site_ids: siteIds,
        sites,
        warehouse_ids: warehouseIds,
        employeeUserId: employeeUser?.id || null,
        roleTemplateCode: employeeUser?.roleTemplate?.code || role,
        permissionGrants,
        landing_page: employee?.landingPage || 'DEFAULT',
      },
    });
  } catch (error: any) {
    return apiErrorResponse(error, 'Failed to load user session.');
  }
}

export const dynamic = 'force-dynamic';

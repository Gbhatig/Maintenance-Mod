/**
 * Create (or update) login credentials for all 8 canonical ERP roles in the database
 * and print their username, password, role, and assigned site.
 *
 * Usage:
 *   npm run user:seed-roles
 */
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/password';
import { USER_ROLES, isSuperAdminRole } from '../src/lib/roles';
import { getRoleTemplateSpec, type ErpModuleKey } from '../src/lib/iam-constants';
import { ensureRoleTemplates } from '../src/lib/employee-provisioning-service';

const prisma = new PrismaClient();

const ROLE_ACCOUNT_SPECS: Array<{
  role: (typeof USER_ROLES)[number];
  username: string;
  password: string;
  name: string;
  empCode: string;
  department: string;
}> = [
  {
    role: 'SUPER_ADMIN',
    username: 'superadmin',
    password: 'SuperAdmin@123',
    name: 'Super Administrator',
    empCode: 'EMP-SA-01',
    department: 'IT',
  },
  {
    role: 'ADMIN',
    username: 'admin',
    password: 'Admin@12345',
    name: 'Site Administrator',
    empCode: 'EMP-AD-01',
    department: 'IT',
  },
  {
    role: 'PLANT_MANAGER',
    username: 'plant_manager',
    password: 'PlantMgr@123',
    name: 'Plant Manager',
    empCode: 'EMP-PM-01',
    department: 'Planning',
  },
  {
    role: 'INVENTORY_HEAD',
    username: 'inventory_head',
    password: 'Inventory@123',
    name: 'Inventory Head',
    empCode: 'EMP-IH-01',
    department: 'Store',
  },
  {
    role: 'PRODUCTION_ENGINEER',
    username: 'production_eng',
    password: 'ProdEng@123',
    name: 'Production Engineer',
    empCode: 'EMP-PE-01',
    department: 'Production',
  },
  {
    role: 'QUALITY_INSPECTOR',
    username: 'quality_insp',
    password: 'Quality@123',
    name: 'Quality Inspector',
    empCode: 'EMP-QI-01',
    department: 'Quality',
  },
  {
    role: 'MAINTENANCE_LEAD',
    username: 'maint_lead',
    password: 'MaintLead@123',
    name: 'Maintenance Lead',
    empCode: 'EMP-ML-01',
    department: 'Maintenance',
  },
  {
    role: 'OPERATOR',
    username: 'operator',
    password: 'Operator@123',
    name: 'Shopfloor Operator',
    empCode: 'EMP-OP-01',
    department: 'Production',
  },
];

async function main() {
  // 1. Ensure at least one active site exists
  let site = await prisma.site.findFirst({
    where: { isDeleted: false, status: 'ACTIVE' },
    orderBy: { createdAt: 'asc' },
  });
  if (!site) {
    site = await prisma.site.create({
      data: {
        code: 'STE-0001',
        name: 'Plant 1 (Main Facility)',
        city: 'Gurugram',
        state: 'Haryana',
        country: 'IN',
        siteType: 'SUB_SITE',
        isGlobal: false,
      },
    });
  }

  // 2. Ensure RoleTemplates exist
  const templates = await ensureRoleTemplates(prisma);
  const templateByCode = new Map<string, any>(templates.map((t: any) => [t.code, t]));

  const createdRows: Array<{
    Role: string;
    Username: string;
    Password: string;
    SiteScope: string;
  }> = [];

  for (const spec of ROLE_ACCOUNT_SPECS) {
    // Ensure Department
    let dept = await prisma.department.findFirst({ where: { name: spec.department, isDeleted: false } });
    if (!dept) {
      dept = await prisma.department.create({ data: { name: spec.department } });
    }

    // Ensure Role
    const templateSpec = getRoleTemplateSpec(spec.role);
    let role = await prisma.role.findFirst({ where: { name: spec.role, departmentId: null, isDeleted: false } });
    if (!role) {
      role = await prisma.role.create({
        data: {
          name: spec.role,
          departmentId: null,
          permissionSet: JSON.stringify({ role: spec.role }),
        },
      });
    }

    // Ensure Employee
    let employee = await prisma.employee.findFirst({ where: { empCode: spec.empCode } });
    if (!employee) {
      employee = await prisma.employee.create({
        data: {
          empCode: spec.empCode,
          name: spec.name,
          email: `${spec.username}@tgs-invent.com`,
          departmentId: dept.id,
          roleId: role.id,
          status: 'ACTIVE',
          isDeleted: false,
        },
      });
    } else {
      employee = await prisma.employee.update({
        where: { id: employee.id },
        data: {
          name: spec.name,
          departmentId: dept.id,
          roleId: role.id,
          status: 'ACTIVE',
          isDeleted: false,
        },
      });
    }

    // Dedicated site assignment for non-SUPER_ADMIN users
    if (!isSuperAdminRole(spec.role)) {
      await prisma.employeeSite.upsert({
        where: { employeeId_siteId: { employeeId: employee.id, siteId: site.id } },
        update: {},
        create: { employeeId: employee.id, siteId: site.id },
      });
    }

    // Ensure User login credentials
    const passwordHash = await hashPassword(spec.password);
    const existingUser = await prisma.user.findFirst({
      where: { OR: [{ username: spec.username }, { employeeId: employee.id }] },
    });
    if (existingUser) {
      await prisma.user.update({
        where: { id: existingUser.id },
        data: {
          username: spec.username,
          passwordHash,
          employeeId: employee.id,
          isLocked: false,
        },
      });
    } else {
      await prisma.user.create({
        data: {
          username: spec.username,
          passwordHash,
          employeeId: employee.id,
          isLocked: false,
        },
      });
    }

    // Ensure EmployeeUser & UserPermissionGrant rows in DB
    const roleTemplate = templateByCode.get(spec.role);
    if (roleTemplate) {
      let empUser = await prisma.employeeUser.findFirst({
        where: { OR: [{ employeeId: employee.id }, { username: spec.username }] },
      });
      if (!empUser) {
        empUser = await prisma.employeeUser.create({
          data: {
            employeeId: employee.id,
            employeeCode: spec.empCode,
            username: spec.username,
            passwordHash,
            mustResetPassword: false,
            siteId: site.id,
            department: spec.department,
            roleTemplateId: roleTemplate.id,
            status: 'ACTIVE',
          },
        });
      } else {
        empUser = await prisma.employeeUser.update({
          where: { id: empUser.id },
          data: {
            employeeId: employee.id,
            employeeCode: spec.empCode,
            username: spec.username,
            passwordHash,
            mustResetPassword: false,
            siteId: site.id,
            department: spec.department,
            roleTemplateId: roleTemplate.id,
            status: 'ACTIVE',
            isDeleted: false,
          },
        });
      }

      for (const [moduleKey, flags] of Object.entries(templateSpec.grants) as Array<[ErpModuleKey, any]>) {
        await prisma.userPermissionGrant.upsert({
          where: {
            employeeUserId_siteId_moduleKey: {
              employeeUserId: empUser.id,
              siteId: site.id,
              moduleKey,
            },
          },
          update: {
            canAccess: Boolean(flags.canAccess),
            canRead: Boolean(flags.canRead),
            canWrite: Boolean(flags.canWrite),
            canDelete: Boolean(flags.canDelete),
            canApprovePO: Boolean(flags.canApprovePO),
            canPostStockMovement: Boolean(flags.canPostStockMovement),
            canExecuteCuttingPlan: Boolean(flags.canExecuteCuttingPlan),
            canRunMaterialConversion: Boolean(flags.canRunMaterialConversion),
            canProcessVendorReturn: Boolean(flags.canProcessVendorReturn),
            canBulkCsvImportExport: Boolean(flags.canBulkCsvImportExport),
            isDeleted: false,
          },
          create: {
            employeeUserId: empUser.id,
            siteId: site.id,
            moduleKey,
            canAccess: Boolean(flags.canAccess),
            canRead: Boolean(flags.canRead),
            canWrite: Boolean(flags.canWrite),
            canDelete: Boolean(flags.canDelete),
            canApprovePO: Boolean(flags.canApprovePO),
            canPostStockMovement: Boolean(flags.canPostStockMovement),
            canExecuteCuttingPlan: Boolean(flags.canExecuteCuttingPlan),
            canRunMaterialConversion: Boolean(flags.canRunMaterialConversion),
            canProcessVendorReturn: Boolean(flags.canProcessVendorReturn),
            canBulkCsvImportExport: Boolean(flags.canBulkCsvImportExport),
          },
        });
      }
    }

    createdRows.push({
      Role: spec.role,
      Username: spec.username,
      Password: spec.password,
      SiteScope: isSuperAdminRole(spec.role) ? 'ALL SITES' : `${site.code} (${site.name})`,
    });
  }

  console.log('\n=== Provisioned ERP Role Credentials ===');
  console.table(createdRows);
}

main()
  .catch((err) => {
    console.error('Error seeding role credentials:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

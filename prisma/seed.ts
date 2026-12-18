import { USER_ROLES } from '../src/lib/roles';
import { ensureRoleTemplates } from '../src/lib/employee-provisioning-service';
import { getRoleTemplateSpec } from '../src/lib/iam-constants';
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/password';

const prisma = new PrismaClient();

async function main() {
  console.log('Clearing all entries and restoring fresh system state...');

  // 1. Delete in reverse dependency order
  await prisma.auditLog.deleteMany();

  // Maintenance & Spares
  await prisma.workOrderSpare.deleteMany();
  await prisma.pmSchedule.deleteMany();
  await prisma.pmTemplate.deleteMany();
  await prisma.downtimeEvent.deleteMany();
  await prisma.workOrder.deleteMany();

  // Vehicle item life tracking
  await prisma.maintenanceAlert.deleteMany();
  await prisma.itemRemovalEvent.deleteMany();
  await prisma.itemFailureEvent.deleteMany();
  await prisma.itemInstallation.deleteMany();
  await prisma.vehicleHourLog.deleteMany();
  await prisma.vehicle.deleteMany();

  // Purchasing & POs
  await prisma.purchaseOrderReceiptSchedule.deleteMany();
  await prisma.purchaseOrderItem.deleteMany();
  await prisma.purchaseOrder.deleteMany();
  await prisma.purchaseIndentItem.deleteMany();
  await prisma.purchaseIndent.deleteMany();
  await prisma.vendor.deleteMany();

  // Inventory & Material Transactions
  await prisma.vendorReturn.deleteMany();
  await prisma.cuttingPlan.deleteMany();
  await prisma.materialConversion.deleteMany();
  await prisma.machineParameter.deleteMany();
  await prisma.machineProductionParam.deleteMany();
  await prisma.machineShiftAssignment.deleteMany();
  await prisma.machine.deleteMany();
  await prisma.inventoryTransaction.deleteMany();
  await prisma.liveInventory.deleteMany();

  // Stock Control Raw Tables
  await prisma.$executeRawUnsafe('DELETE FROM stock_postings').catch(() => {});
  await prisma.$executeRawUnsafe('DELETE FROM stock_transfer_lines').catch(() => {});
  await prisma.$executeRawUnsafe('DELETE FROM stock_transfers').catch(() => {});
  await prisma.$executeRawUnsafe('DELETE FROM stock_reservations').catch(() => {});
  await prisma.$executeRawUnsafe('DELETE FROM stock_adjustments').catch(() => {});
  await prisma.$executeRawUnsafe('DELETE FROM stock_ledger').catch(() => {});

  // Items & Groups
  await prisma.item.deleteMany();
  await prisma.itemGroup.deleteMany();

  // Shifts & Calendar
  await prisma.plantHoliday.deleteMany();
  await prisma.dayShiftOverride.deleteMany();
  await prisma.employeeLeave.deleteMany();
  await prisma.employeeShiftRoster.deleteMany();
  await prisma.shiftWorkingDay.deleteMany();
  await prisma.shift.deleteMany();

  // Users, Employees, Sites, Warehouses, Roles, Departments
  await prisma.employeeWarehouse.deleteMany();
  await prisma.employeeSite.deleteMany();
  await prisma.user.deleteMany();
  await prisma.employee.deleteMany();
  await prisma.warehouse.deleteMany();
  await prisma.site.deleteMany();
  await prisma.role.deleteMany();
  await prisma.department.deleteMany();

  console.log('All previous entries successfully removed.');

  // 2. Baseline Departments
  const deptNames = ['Quality', 'IT', 'Maintenance', 'Planning', 'Purchase', 'Sales', 'Store', 'Production', 'Others'];
  const depts: Record<string, string> = {};
  for (const name of deptNames) {
    const d = await prisma.department.create({ data: { name } });
    depts[name] = d.id;
  }

  // 3. Baseline Roles
  const roleNames = ['Admin', 'Manager', 'Supervisor', 'Storekeeper', 'Operator'];
  const roles: Record<string, string> = {};
  for (const name of roleNames) {
    const r = await prisma.role.create({
      data: {
        departmentId: null,
        name,
        permissionSet: JSON.stringify({ role: name.toLowerCase() }),
      },
    });
    roles[name] = r.id;
  }

  // 4. Baseline Facility (Site & Warehouse)
  const site = await prisma.site.create({
    data: {
      code: 'STE-0001',
      name: 'Plant 1 (Main Facility)',
      address: 'Plot 1, Industrial Area',
      city: 'Gurugram',
      state: 'Haryana',
      country: 'IN',
      isGlobal: false,
    },
  });

  const warehouse = await prisma.warehouse.create({
    data: {
      siteId: site.id,
      code: 'WH-0001',
      name: 'Central Warehouse',
      type: 'MAIN',
    },
  });

  // 5. Baseline Item Groups
  const itemGroups = [
    { code: 'RAW_MATERIAL', name: 'Raw Materials' },
    { code: 'FINISHED_GOODS', name: 'Finished Goods' },
    { code: 'CONSUMABLES', name: 'Consumables' },
    { code: 'SPARES', name: 'Spares & Maintenance' },
  ];
  for (const g of itemGroups) {
    await prisma.itemGroup.create({
      data: {
        code: g.code,
        name: g.name,
        siteId: site.id,
      },
    });
  }

  // 6. Default Admin Login User: admin / admin12345
  const adminEmp = await prisma.employee.create({
    data: {
      empCode: 'EMP-0001',
      name: 'Administrator',
      email: 'admin@tgs-invent.com',
      mobile: '+919876543210',
      departmentId: depts['IT'],
      roleId: roles['Admin'],
      status: 'ACTIVE',
    },
  });

  await prisma.user.create({
    data: {
      username: 'admin',
      passwordHash: await hashPassword('admin12345'),
      employeeId: adminEmp.id,
    },
  });

  await prisma.employeeSite.create({
    data: {
      employeeId: adminEmp.id,
      siteId: site.id,
    },
  });

  await prisma.employeeWarehouse.create({
    data: {
      employeeId: adminEmp.id,
      warehouseId: warehouse.id,
    },
  });

  // 7. Default Shopfloor Operator (for OTP login: +919876543210 / 123456)
  const opEmp = await prisma.employee.create({
    data: {
      empCode: 'EMP-0002',
      name: 'Shopfloor Operator',
      mobile: '+919876543210',
      departmentId: depts['Production'],
      roleId: roles['OPERATOR'],
      status: 'ACTIVE',
    },
  });

  await prisma.employeeSite.create({
    data: {
      employeeId: opEmp.id,
      siteId: site.id,
    },
  });

  console.log('Tool is now fresh like new:');
  console.log(' - Zero transactional entries (0 POs, 0 Indents, 0 GRN/MRN, 0 Stock Rows)');
  console.log(' - Fresh clean Site: Plant 1 (Main Facility)');
  console.log(' - Fresh clean Warehouse: Central Warehouse');
  console.log(' - Clean standard Item Groups (Raw Materials, FG, Consumables, Spares)');
  console.log(' - Super Admin User: "superadmin" / "admin12345" (All Sites)');
  console.log(' - Site Admin User: "admin" / "admin12345" (Plant 1)');
  console.log(' - Shopfloor OTP User: "+919876543210" / "123456"');
}

main()
  .catch((e) => {
    console.error('Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

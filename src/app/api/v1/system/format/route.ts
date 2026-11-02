import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireRole } from '@/lib/request-user';

export async function POST(request: NextRequest) {
  // This wipes the whole database. In production it is off unless explicitly
  // enabled, and when sign-in is enforced only an Admin may run it.
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_SYSTEM_FORMAT !== 'true') {
    return NextResponse.json(
      {
        error: {
          code: 'DISABLED',
          message: 'Database format is disabled in production. Set ALLOW_SYSTEM_FORMAT=true to enable it.',
        },
      },
      { status: 403 }
    );
  }
  const denied = requireRole(request, ['admin']);
  if (denied) return denied;

  try {
    await prisma.auditLog.deleteMany();
    // Maintenance module — delete children before parents
    await prisma.workOrderSpare.deleteMany();
    await prisma.pmSchedule.deleteMany();
    await prisma.pmTemplate.deleteMany();
    await prisma.downtimeEvent.deleteMany();
    await prisma.workOrder.deleteMany();
    // Vehicle item life module
    await prisma.maintenanceAlert.deleteMany();
    await prisma.itemRemovalEvent.deleteMany();
    await prisma.itemFailureEvent.deleteMany();
    await prisma.itemInstallation.deleteMany();
    await prisma.vehicleHourLog.deleteMany();
    await prisma.vehicle.deleteMany();
    // Purchase module
    await prisma.purchaseOrderReceiptSchedule.deleteMany();
    await prisma.purchaseOrderItem.deleteMany();
    await prisma.purchaseOrder.deleteMany();
    await prisma.purchaseIndent.deleteMany();
    await prisma.vendor.deleteMany();
    // Raw stock tables
    await prisma.$executeRawUnsafe('DELETE FROM stock_postings').catch(() => {});
    await prisma.$executeRawUnsafe('DELETE FROM stock_transfer_lines').catch(() => {});
    await prisma.$executeRawUnsafe('DELETE FROM stock_transfers').catch(() => {});
    await prisma.$executeRawUnsafe('DELETE FROM stock_reservations').catch(() => {});
    await prisma.$executeRawUnsafe('DELETE FROM stock_adjustments').catch(() => {});
    await prisma.$executeRawUnsafe('DELETE FROM stock_ledger').catch(() => {});

    // Items
    await prisma.item.deleteMany();
    await prisma.itemGroup.deleteMany();

    // Calendar & Shifts
    await prisma.plantHoliday.deleteMany();
    await prisma.dayShiftOverride.deleteMany();
    await prisma.employeeLeave.deleteMany();
    await prisma.employeeShiftRoster.deleteMany();
    await prisma.shiftWorkingDay.deleteMany();
    await prisma.shift.deleteMany();

    // Users / Employees / Facilities
    await prisma.employeeWarehouse.deleteMany();
    await prisma.employeeSite.deleteMany();
    await prisma.user.deleteMany();
    await prisma.employee.deleteMany();
    await prisma.warehouse.deleteMany();
    await prisma.site.deleteMany();
    await prisma.role.deleteMany();
    await prisma.department.deleteMany();

    // Re-seed baseline
    const deptNames = ['Quality', 'IT', 'Maintenance', 'Planning', 'Purchase', 'Sales', 'Store', 'Production', 'Others'];
    const depts: Record<string, string> = {};
    for (const name of deptNames) {
      const d = await prisma.department.create({ data: { name } });
      depts[name] = d.id;
    }

    const roleNames = ['Admin', 'Manager', 'Supervisor', 'Storekeeper', 'Operator'];
    const roles: Record<string, string> = {};
    for (const name of roleNames) {
      const r = await prisma.role.create({
        data: { departmentId: null, name, permissionSet: JSON.stringify({ role: name.toLowerCase() }) },
      });
      roles[name] = r.id;
    }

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
      data: { siteId: site.id, code: 'WH-0001', name: 'Central Warehouse', type: 'MAIN' },
    });

    for (const g of [
      { code: 'RAW_MATERIAL', name: 'Raw Materials' },
      { code: 'FINISHED_GOODS', name: 'Finished Goods' },
      { code: 'CONSUMABLES', name: 'Consumables' },
      { code: 'SPARES', name: 'Spares & Maintenance' },
    ]) {
      await prisma.itemGroup.create({ data: { code: g.code, name: g.name, siteId: site.id } });
    }

    const { hashPassword } = await import('@/lib/password');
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

    await prisma.employeeSite.create({ data: { employeeId: adminEmp.id, siteId: site.id } });
    await prisma.employeeWarehouse.create({ data: { employeeId: adminEmp.id, warehouseId: warehouse.id } });

    const opEmp = await prisma.employee.create({
      data: {
        empCode: 'EMP-0002',
        name: 'Shopfloor Operator',
        mobile: '+919876543210',
        departmentId: depts['Production'],
        roleId: roles['Operator'],
        status: 'ACTIVE',
      },
    });
    await prisma.employeeSite.create({ data: { employeeId: opEmp.id, siteId: site.id } });

    return NextResponse.json({
      success: true,
      message: 'All entries wiped clean. System restored fresh with default administrator (admin / admin12345).',
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

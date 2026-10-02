import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Wiping all previous entries from database...');

  // Delete in reverse dependency order
  await prisma.auditLog.deleteMany();
  await prisma.machineParameter.deleteMany();
  await prisma.machineProductionParam.deleteMany();
  await prisma.machineShiftAssignment.deleteMany();
  await prisma.machine.deleteMany();
  await prisma.employeeShiftRoster.deleteMany();
  await prisma.shiftWorkingDay.deleteMany();
  await prisma.shift.deleteMany();
  await prisma.employeeSite.deleteMany();
  await prisma.employeeWarehouse.deleteMany();
  await prisma.user.deleteMany();
  await prisma.employee.deleteMany();
  await prisma.role.deleteMany();
  await prisma.department.deleteMany();
  await prisma.warehouse.deleteMany();
  await prisma.site.deleteMany();

  // Create standard default departments and roles for clean user setup
  const deptNames = ['Quality', 'IT', 'Maintenance', 'Planning', 'Purchase', 'Sales', 'Others'];
  for (const name of deptNames) {
    await prisma.department.create({ data: { name } });
  }

  const roleNames = ['Operator', 'Supervisor', 'Manager', 'Admin'];
  for (const name of roleNames) {
    await prisma.role.create({
      data: {
        departmentId: null,
        name,
        permissionSet: JSON.stringify({ role: name.toLowerCase() }),
      },
    });
  }

  console.log('Database wiped clean! Ready for user entries.');
}

main()
  .catch((e) => {
    console.error('Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

/**
 * Set (or create) a login password.
 *
 *   npm run user:set-password -- <username> <password> [empCode]
 *
 * - If the user exists, their password is replaced.
 * - If not, pass the employee's empCode to create the login for that employee.
 */
import { PrismaClient } from '@prisma/client';
import { hashPassword } from '../src/lib/password';

const prisma = new PrismaClient();

async function main() {
  const [username, password, empCode] = process.argv.slice(2);

  if (!username || !password) {
    console.error('Usage: npm run user:set-password -- <username> <password> [empCode]');
    process.exit(1);
  }
  if (password.length < 8) {
    console.error('Password must be at least 8 characters.');
    process.exit(1);
  }

  const passwordHash = await hashPassword(password);
  const existing = await prisma.user.findFirst({ where: { username } });

  if (existing) {
    await prisma.user.update({ where: { id: existing.id }, data: { passwordHash } });
    console.log(`Password updated for "${username}".`);
    return;
  }

  if (!empCode) {
    console.error(`No user "${username}" exists. Pass the employee code as a third argument to create one.`);
    process.exit(1);
  }

  const employee = await prisma.employee.findFirst({ where: { empCode, isDeleted: false } });
  if (!employee) {
    console.error(`No employee with code "${empCode}".`);
    process.exit(1);
  }

  await prisma.user.create({ data: { username, passwordHash, employeeId: employee.id } });
  console.log(`Created user "${username}" for employee ${empCode}.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

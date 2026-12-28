/**
 * Set a password, or create the first Plant Administrator.
 *
 *   npm run user:set-password -- <username> <password> [empCode]
 *
 * - If the account exists, its password is replaced and it is enabled.
 * - If not, a Plant Administrator account is created for that employee
 *   ("admin" uses EMP-0001). Create everyone else on the Employees screen.
 */
import { PrismaClient } from '@prisma/client';
import { setAccountPassword } from '../src/lib/employee-provisioning-service';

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

  console.log(await setAccountPassword(prisma, { username, password, empCode }));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

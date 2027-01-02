/**
 * Make an existing login a Super Administrator.
 *
 *   npm run user:make-super-admin -- <username>
 *
 * Needed once, for the first one. Create the login first if there is none:
 *   npm run user:set-password -- admin <password>
 */
import { PrismaClient } from '@prisma/client';
import { makeSuperAdmin } from '../src/lib/employee-provisioning-service';

const prisma = new PrismaClient();

async function main() {
  const [username] = process.argv.slice(2);
  if (!username) {
    console.error('Usage: npm run user:make-super-admin -- <username>');
    process.exit(1);
  }
  console.log(await makeSuperAdmin(prisma, username));
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());

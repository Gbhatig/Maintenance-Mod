import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const sites = await prisma.site.findMany({
    include: { warehouses: true },
    where: { isDeleted: false },
    orderBy: { createdAt: 'asc' },
  });

  console.log(`Found ${sites.length} sites:`);
  for (const s of sites) {
    console.log(`Site: ${s.name} (${s.code}), Warehouses: ${s.warehouses.length}`);
    if (s.warehouses.length === 0) {
      const code = (s.code || 'STE-0000').replace('STE-', 'WH-') + '-01';
      const type = s.isGlobal ? 'MAIN' : 'OTHER';
      const name = s.isGlobal ? `${s.name} Central Depot` : `${s.name} Site Warehouse`;
      const created = await prisma.warehouse.create({
        data: {
          siteId: s.id,
          name,
          code,
          type,
        },
      });
      console.log(`Created warehouse: ${created.name} (${created.code}) for site ${s.name}`);
    }
  }

  // Also verify total warehouses now
  const allWhs = await prisma.warehouse.findMany({
    include: { site: true },
    where: { isDeleted: false },
  });
  console.log(`Total active warehouses across all sites: ${allWhs.length}`);
  allWhs.forEach((w: any) => console.log(` - [${w.code}] ${w.name} (Site: ${w.site?.name})`));
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());

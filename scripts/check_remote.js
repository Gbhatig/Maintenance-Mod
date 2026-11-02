const { PrismaClient } = require('@prisma/client');

const remotePrisma = new PrismaClient({
  datasources: {
    db: {
      url: 'mysql://root:Aps%402025@209.182.232.141:3306/maintenancemoddb?connection_limit=5&pool_timeout=10'
    }
  }
});

async function checkRemote() {
  console.log('Connecting to remote database 209.182.232.141:3306/maintenancemoddb...');
  const tables = [
    'sites', 'warehouses', 'vendors', 'purchase_orders', 'purchase_indents', 
    'items', 'item_groups', 'employees', 'inventory_transactions'
  ];

  for (const t of tables) {
    try {
      const [res] = await remotePrisma.$queryRawUnsafe(`SELECT COUNT(*) as count FROM \`${t}\``);
      console.log(`- ${t}: ${res.count}`);
    } catch (e) {
      console.log(`- ${t}: Error: ${e.message}`);
    }
  }

  try {
    const sites = await remotePrisma.$queryRawUnsafe(`SELECT id, code, name, created_at FROM sites ORDER BY created_at DESC LIMIT 10`);
    console.log('\nLatest Sites on Remote:');
    console.table(sites);
  } catch (e) {}

  try {
    const vendors = await remotePrisma.$queryRawUnsafe(`SELECT id, code, name, created_at FROM vendors ORDER BY created_at DESC LIMIT 10`);
    console.log('\nLatest Vendors on Remote:');
    console.table(vendors);
  } catch (e) {}

  try {
    const pos = await remotePrisma.$queryRawUnsafe(`SELECT id, po_number, created_at FROM purchase_orders ORDER BY created_at DESC LIMIT 10`);
    console.log('\nLatest POs on Remote:');
    console.table(pos);
  } catch (e) {}
}

checkRemote()
  .catch(console.error)
  .finally(() => remotePrisma.$disconnect());

const { PrismaClient } = require('@prisma/client');

const remotePrisma = new PrismaClient({
  datasources: {
    db: {
      url: 'mysql://root:Aps%402025@209.182.232.141:3306/maintenancemoddb?connection_limit=5&pool_timeout=15'
    }
  }
});

async function listAllTables() {
  const tables = await remotePrisma.$queryRawUnsafe(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'maintenancemoddb'
  `);
  
  console.log('All Remote Tables and Row Counts:');
  for (const t of tables) {
    const tableName = t.TABLE_NAME || t.table_name;
    const [res] = await remotePrisma.$queryRawUnsafe(`SELECT COUNT(*) as count FROM \`${tableName}\``);
    console.log(`- ${tableName}: ${Number(res.count)}`);
  }
}

listAllTables()
  .catch(console.error)
  .finally(() => remotePrisma.$disconnect());

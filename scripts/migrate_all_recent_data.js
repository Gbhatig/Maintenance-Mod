const { PrismaClient } = require('@prisma/client');
const fs = require('fs');
const path = require('path');

const remotePrisma = new PrismaClient({
  datasources: {
    db: {
      url: 'mysql://root:Aps%402025@209.182.232.141:3306/maintenancemoddb?connection_limit=5&pool_timeout=15'
    }
  }
});

const localPrisma = new PrismaClient({
  datasources: {
    db: {
      url: 'mysql://root:837399@127.0.0.1:3306/maintenancemoddb'
    }
  }
});

function formatDate(val) {
  if (val === null || val === undefined) return null;
  let d;
  if (val instanceof Date) {
    d = val;
  } else if (typeof val === 'number') {
    d = new Date(val);
  } else if (typeof val === 'string') {
    d = new Date(val);
  }
  if (!d || isNaN(d.getTime())) return null;

  const pad = (n, s = 2) => String(n).padStart(s, '0');
  const yyyy = d.getUTCFullYear();
  const mm = pad(d.getUTCMonth() + 1);
  const dd = pad(d.getUTCDate());
  const hh = pad(d.getUTCHours());
  const mi = pad(d.getUTCMinutes());
  const ss = pad(d.getUTCSeconds());
  const ms = pad(d.getUTCMilliseconds(), 3);
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}:${ss}.${ms}`;
}

function escapeSqlValue(val, colType) {
  if (val === null || val === undefined) return 'NULL';
  
  const type = (colType || '').toLowerCase();
  
  if (type.includes('datetime') || type.includes('timestamp')) {
    const formatted = formatDate(val);
    return formatted ? `'${formatted}'` : 'NULL';
  }

  if (type.includes('tinyint') || type.includes('boolean')) {
    return (val === true || val === 1 || val === '1') ? '1' : '0';
  }

  if (type.includes('int') || type.includes('decimal') || type.includes('float') || type.includes('double')) {
    if (typeof val === 'number') return String(val);
    const num = Number(val);
    return isNaN(num) ? 'NULL' : String(num);
  }

  if (typeof val === 'object') {
    const str = JSON.stringify(val);
    return `'${str.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  }

  const str = String(val);
  return `'${str.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

async function run() {
  console.log('=== Step 1: Discovering Remote Tables ===');
  const tablesResult = await remotePrisma.$queryRawUnsafe(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'maintenancemoddb'
  `);
  const tableNames = tablesResult.map(t => t.TABLE_NAME || t.table_name);

  console.log(`Found ${tableNames.length} tables on remote database.`);

  console.log('\n=== Step 2: Fetching All Data from Remote Database ===');
  const fullRemoteData = {};
  for (const t of tableNames) {
    try {
      const rows = await remotePrisma.$queryRawUnsafe(`SELECT * FROM \`${t}\``);
      fullRemoteData[t] = rows;
      console.log(`  Fetched ${t}: ${rows.length} rows`);
    } catch (e) {
      console.error(`  Error fetching ${t}:`, e.message);
      fullRemoteData[t] = [];
    }
  }

  const backupJsonPath = path.resolve(__dirname, '../data/remote_full_backup_20261008.json');
  fs.writeFileSync(backupJsonPath, JSON.stringify(fullRemoteData, null, 2));
  console.log(`Saved remote backup to ${backupJsonPath}`);

  console.log('\n=== Step 3: Fetching Local MariaDB Schema Metadata ===');
  const cols = await localPrisma.$queryRawUnsafe(`
    SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE 
    FROM information_schema.columns 
    WHERE TABLE_SCHEMA = 'maintenancemoddb'
  `);
  
  const tableColMeta = {};
  for (const c of cols) {
    const tName = c.TABLE_NAME || c.table_name;
    const cName = c.COLUMN_NAME || c.column_name;
    const dType = c.DATA_TYPE || c.data_type;
    tableColMeta[tName] = tableColMeta[tName] || {};
    tableColMeta[tName][cName] = dType;
  }

  console.log('\n=== Step 4: Disabling Foreign Keys & Truncating Local Tables ===');
  await localPrisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0;');
  for (const t of tableNames) {
    if (tableColMeta[t]) {
      await localPrisma.$executeRawUnsafe(`TRUNCATE TABLE \`${t}\`;`);
    }
  }

  console.log('\n=== Step 5: Inserting Remote Data into Local MariaDB ===');
  const summary = [];
  for (const t of tableNames) {
    const rows = fullRemoteData[t];
    const targetMeta = tableColMeta[t];

    if (!targetMeta) {
      console.log(`Skipping ${t}: table does not exist locally.`);
      continue;
    }

    if (!rows || rows.length === 0) {
      summary.push({ table: t, remoteCount: 0, localCount: 0, status: 'EMPTY' });
      continue;
    }

    const sample = rows[0];
    const validCols = Object.keys(sample).filter(k => k in targetMeta);

    const chunkSize = 100;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const valuesList = chunk.map(row => {
        const rowVals = validCols.map(c => escapeSqlValue(row[c], targetMeta[c]));
        return `(${rowVals.join(', ')})`;
      });

      const colList = validCols.map(c => `\`${c}\``).join(', ');
      const sql = `INSERT INTO \`${t}\` (${colList}) VALUES ${valuesList.join(',\n')};`;
      await localPrisma.$executeRawUnsafe(sql);
    }

    const [res] = await localPrisma.$queryRawUnsafe(`SELECT COUNT(*) as count FROM \`${t}\``);
    const lCount = Number(res.count);
    summary.push({
      table: t,
      remoteCount: rows.length,
      localCount: lCount,
      status: rows.length === lCount ? 'OK' : 'MISMATCH'
    });
  }

  console.log('\n=== Step 6: Re-enabling Foreign Key Checks ===');
  await localPrisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1;');

  console.log('\n=== Transfer Summary ===');
  console.table(summary);
  console.log('\nDATA INSERTION COMPLETE!');
}

run()
  .catch(console.error)
  .finally(async () => {
    await remotePrisma.$disconnect();
    await localPrisma.$disconnect();
  });

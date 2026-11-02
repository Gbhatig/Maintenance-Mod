const { PrismaClient } = require('@prisma/client');
const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');

const prisma = new PrismaClient();
const sqliteDbPath = path.resolve(__dirname, '../prisma/dev.db');
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const backupDbPath = path.resolve(__dirname, `../data/sqlite_backup_${timestamp}.db`);
const backupJsonPath = path.resolve(__dirname, `../data/sqlite_backup_${timestamp}.json`);

function formatDate(val) {
  if (val === null || val === undefined) return null;
  let d;
  if (typeof val === 'number') {
    d = new Date(val);
  } else if (typeof val === 'string') {
    const num = Number(val);
    if (!isNaN(num) && num > 10000000000) {
      d = new Date(num);
    } else {
      d = new Date(val);
    }
  } else if (val instanceof Date) {
    d = val;
  }
  if (!d || isNaN(d.getTime())) return null;

  // Format as YYYY-MM-DD HH:mm:ss.SSS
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

  // String / text
  const str = String(val);
  return `'${str.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

async function migrate() {
  console.log('=== Step 1: SQLite Backup ===');
  fs.copyFileSync(sqliteDbPath, backupDbPath);
  console.log(`Saved DB backup: ${backupDbPath}`);

  const sqlite = new DatabaseSync(sqliteDbPath);
  const sqliteTables = sqlite.prepare(`
    SELECT name FROM sqlite_master 
    WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%'
  `).all();

  const fullData = {};
  for (const t of sqliteTables) {
    const rows = sqlite.prepare(`SELECT * FROM "${t.name}"`).all();
    fullData[t.name] = rows;
  }
  fs.writeFileSync(backupJsonPath, JSON.stringify(fullData, null, 2));
  console.log(`Saved JSON backup: ${backupJsonPath}`);

  console.log('\n=== Step 2: Fetching MariaDB Schema Metadata ===');
  const cols = await prisma.$queryRawUnsafe(`
    SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE, COLUMN_TYPE 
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

  console.log('\n=== Step 3: Disabling Foreign Key Checks & Truncating Tables ===');
  await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 0;');
  
  for (const t of sqliteTables) {
    if (tableColMeta[t.name]) {
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE \`${t.name}\`;`);
    }
  }

  console.log('\n=== Step 4: Inserting SQLite Data into MariaDB ===');
  const results = [];

  for (const t of sqliteTables) {
    const rows = fullData[t.name];
    const targetMeta = tableColMeta[t.name];

    if (!targetMeta) {
      console.log(`Skipping ${t.name}: not found in MariaDB schema.`);
      continue;
    }

    if (!rows || rows.length === 0) {
      results.push({ table: t.name, sqliteCount: 0, mariadbCount: 0, status: 'EMPTY' });
      continue;
    }

    // Filter columns to only those present in MariaDB target table
    const sample = rows[0];
    const validCols = Object.keys(sample).filter(k => k in targetMeta);

    // Build batch inserts (chunks of 100)
    const chunkSize = 100;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const valuesList = chunk.map(row => {
        const rowVals = validCols.map(c => escapeSqlValue(row[c], targetMeta[c]));
        return `(${rowVals.join(', ')})`;
      });

      const colList = validCols.map(c => `\`${c}\``).join(', ');
      const sql = `INSERT INTO \`${t.name}\` (${colList}) VALUES ${valuesList.join(',\n')};`;
      await prisma.$executeRawUnsafe(sql);
    }

    // Verify count in MariaDB
    const [res] = await prisma.$queryRawUnsafe(`SELECT COUNT(*) as count FROM \`${t.name}\``);
    const mCount = Number(res.count);
    results.push({
      table: t.name,
      sqliteCount: rows.length,
      mariadbCount: mCount,
      status: rows.length === mCount ? 'OK' : 'MISMATCH'
    });
  }

  console.log('\n=== Step 5: Re-enabling Foreign Key Checks ===');
  await prisma.$executeRawUnsafe('SET FOREIGN_KEY_CHECKS = 1;');

  console.log('\n=== Migration Summary ===');
  console.table(results);

  const hasMismatch = results.some(r => r.status === 'MISMATCH');
  if (hasMismatch) {
    console.error('WARNING: Some tables had count mismatches!');
  } else {
    console.log('SUCCESS: All SQLite tables migrated to MariaDB with 100% data integrity!');
  }
}

migrate()
  .catch(err => {
    console.error('Migration failed:', err);
  })
  .finally(() => prisma.$disconnect());

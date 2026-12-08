import './helpers/alias';
import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { prisma } from './helpers/prisma-mock';
import {
  buildAdjustedVendorCsv,
  buildVendorTemplateCsv,
  validateVendorCsv,
  validateVendorMatrix,
} from '../src/lib/vendor-csv';
import { parseVendorSpreadsheetBytes } from '../src/lib/vendor-excel';
import { POST as bulkImportVendors } from '../src/app/api/v1/vendors/bulk-import/route';

const post = (url: string, body: unknown) =>
  new NextRequest(`http://localhost${url}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

/** Build a valid minimal .xlsx (ZIP STORED) Uint8Array in pure JS for real read-excel-file tests. */
function buildMinimalXlsxBytes(sheets: Array<{ name: string; rows: string[][] }>): Uint8Array {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Uint8Array) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const xmlEsc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const colRef = (idx: number) => {
    let n = idx + 1;
    let out = '';
    while (n > 0) {
      const rem = (n - 1) % 26;
      out = String.fromCharCode(65 + rem) + out;
      n = Math.floor((n - 1) / 26);
    }
    return out;
  };

  const entries: Array<{ name: string; data: Uint8Array }> = [];
  const enc = new TextEncoder();

  const sheetOverrides = sheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  entries.push({
    name: '[Content_Types].xml',
    data: enc.encode(
      `<?xml version="1.0" encoding="UTF-8"?>` +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
        `<Default Extension="xml" ContentType="application/xml"/>` +
        `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.workbook+xml"/>` +
        sheetOverrides +
        `</Types>`
    ),
  });

  entries.push({
    name: '_rels/.rels',
    data: enc.encode(
      `<?xml version="1.0" encoding="UTF-8"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
        `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
        `</Relationships>`
    ),
  });

  const wbSheets = sheets
    .map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`)
    .join('');
  entries.push({
    name: 'xl/workbook.xml',
    data: enc.encode(
      `<?xml version="1.0" encoding="UTF-8"?>` +
        `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
        `<sheets>${wbSheets}</sheets>` +
        `</workbook>`
    ),
  });

  const wbRels = sheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('');
  entries.push({
    name: 'xl/_rels/workbook.xml.rels',
    data: enc.encode(
      `<?xml version="1.0" encoding="UTF-8"?>` +
        `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${wbRels}</Relationships>`
    ),
  });

  sheets.forEach((s, i) => {
    const rowsXml = s.rows
      .map((row, rIdx) => {
        const cells = row
          .map(
            (val, cIdx) =>
              `<c r="${colRef(cIdx)}${rIdx + 1}" t="inlineStr"><is><t>${xmlEsc(val)}</t></is></c>`
          )
          .join('');
        return `<row r="${rIdx + 1}">${cells}</row>`;
      })
      .join('');
    entries.push({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      data: enc.encode(
        `<?xml version="1.0" encoding="UTF-8"?>` +
          `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rowsXml}</sheetData></worksheet>`
      ),
    });
  });

  // Pack ZIP with STORED method (0)
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const dataBuf = Buffer.from(entry.data);
    const crc = crc32(dataBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    localParts.push(localHeader, nameBuf, dataBuf);
    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return new Uint8Array(Buffer.concat([...localParts, centralBuf, eocd]));
}

let sitesStore: Map<string, any>;
let vendorsStore: Map<string, any>;
let origSite: any;
let origVendor: any;
let origTx: any;

beforeEach(() => {
  sitesStore = new Map([
    ['s1', { id: 's1', code: 'PLT-01', name: 'Pune Plant', isDeleted: false }],
    ['s2', { id: 's2', code: 'PLT-02', name: 'Ahmedabad Plant', isDeleted: false }],
  ]);
  vendorsStore = new Map();

  const p: any = prisma;
  origSite = p.site;
  origVendor = p.vendor;
  origTx = p.$transaction;

  p.site = {
    findMany: async ({ where }: any = {}) =>
      [...sitesStore.values()].filter((s) => (where?.isDeleted === false ? !s.isDeleted : true)),
  };

  p.vendor = {
    count: async () => vendorsStore.size,
    findMany: async () => [...vendorsStore.values()],
    findUnique: async ({ where }: any) => {
      if (where.id) return vendorsStore.get(where.id) || null;
      if (where.code) {
        return [...vendorsStore.values()].find((v) => v.code === where.code) || null;
      }
      return null;
    },
    create: async ({ data }: any) => {
      const rec = { id: `v-${vendorsStore.size + 1}`, ...data };
      vendorsStore.set(rec.id, rec);
      return rec;
    },
    update: async ({ where, data }: any) => {
      const existing = vendorsStore.get(where.id);
      const updated = { ...existing, ...data };
      vendorsStore.set(where.id, updated);
      return updated;
    },
  };

  p.$transaction = async (fn: (tx: any) => Promise<any>) => fn(p);
});

afterEach(() => {
  const p: any = prisma;
  p.site = origSite;
  p.vendor = origVendor;
  p.$transaction = origTx;
});

test('sample vendor template CSV passes Vendor Form format validation cleanly', () => {
  const csv = buildVendorTemplateCsv();
  const res = validateVendorCsv(csv);
  assert.equal(res.isFormatValid, true);
  assert.equal(res.validRowCount, 2);
  assert.equal(res.invalidRowCount, 0);
  assert.equal(res.rows[0].normalized.name, 'Tata Steel BSL Ltd');
  assert.equal(res.rows[1].normalized.pan, 'AAACB1234F');
});

test('validateVendorCsv auto-adjusts Excel quirks (BOM, semicolon delimiter, banner rows, state abbr, GSTIN->State/PAN, terms, currency, status, extra cols)', () => {
  const messyExcelCsv = [
    '\uFEFFApproved Supplier Directory - FY 2026;;;;;;',
    ';;;;;;',
    'Sr No;Supplier;Vendor ID;GST No.;Place of Supply;Credit Period;Curr;Is Active;Remarks',
    '1;"Apex Precision, Pvt Ltd";vnd 01;27 aabct3518q 1zv;MH;net 30;Rs.;Yes;Preferred',
    '2;Bharat Castings;VND/02;24AAACB1234F1Z5;;45 days;₹;1;N/A',
    '3;Chennai Alloys;N/A;N/A;TN;COD;USD;No;Backup',
  ].join('\n');

  const res = validateVendorCsv(messyExcelCsv);
  assert.equal(res.isFormatValid, true, JSON.stringify(res.rows.map((r) => r.errors)));
  assert.equal(res.validRowCount, 3);
  assert.ok(res.totalAdjustmentsCount > 0);
  assert.deepEqual(res.unknownColumns, ['Sr No', 'Remarks']);

  // Row 1 adjustments
  assert.equal(res.rows[0].normalized.name, 'Apex Precision, Pvt Ltd');
  assert.equal(res.rows[0].normalized.code, 'VND-01');
  assert.equal(res.rows[0].normalized.gstin, '27AABCT3518Q1ZV');
  assert.equal(res.rows[0].normalized.pan, 'AABCT3518Q');
  assert.equal(res.rows[0].normalized.state, 'Maharashtra');
  assert.equal(res.rows[0].normalized.payment_terms, 'Net 30 Days');
  assert.equal(res.rows[0].normalized.currency, 'INR');
  assert.equal(res.rows[0].normalized.status, 'ACTIVE');

  // Row 2 derived state from GSTIN & cleaned code
  assert.equal(res.rows[1].normalized.code, 'VND-02');
  assert.equal(res.rows[1].normalized.state, 'Gujarat');
  assert.equal(res.rows[1].normalized.payment_terms, 'Net 45 Days');

  // Row 3 cleared N/A placeholders & normalized TN/COD/No
  assert.equal(res.rows[2].normalized.code, '');
  assert.equal(res.rows[2].normalized.gstin, '');
  assert.equal(res.rows[2].normalized.state, 'Tamil Nadu');
  assert.equal(res.rows[2].normalized.payment_terms, 'Immediate / COD');
  assert.equal(res.rows[2].normalized.status, 'INACTIVE');

  // Adjusted CSV export fits Vendor Form cleanly
  const exported = buildAdjustedVendorCsv(res.rows);
  const rechecked = validateVendorCsv(exported);
  assert.equal(rechecked.isFormatValid, true);
  assert.equal(rechecked.unknownColumns.length, 0);
});

test('validateVendorMatrix supports manual column mapping overrides and row cell overrides', () => {
  const matrix = [
    ['Party Title', 'Location', 'Pay'],
    ['Precision Fasteners', 'Atlantis', 'Net 30'],
  ];

  // Unmapped "Party Title" & "Location" fail initially
  const initial = validateVendorMatrix(matrix);
  assert.equal(initial.isFormatValid, false);

  // Remap "Party Title" -> name, "Location" -> state, "Pay" -> payment_terms, and adjust invalid state inline
  const adjusted = validateVendorMatrix(matrix, {
    columnMappingOverrides: { 0: 'name', 1: 'state', 2: 'payment_terms' },
    rowFieldOverrides: { 1: { state: 'Karnataka' } },
  });
  assert.equal(adjusted.isFormatValid, true);
  assert.equal(adjusted.rows[0].normalized.name, 'Precision Fasteners');
  assert.equal(adjusted.rows[0].normalized.state, 'Karnataka');
  assert.equal(adjusted.rows[0].normalized.payment_terms, 'Net 30 Days');
});

test('parseVendorSpreadsheetBytes reads real multi-sheet .xlsx workbooks and HTML-table .xls exports, while rejecting binary OLE2 .xls', async () => {
  const xlsxBytes = buildMinimalXlsxBytes([
    { name: 'Notes', rows: [['Generated for ERP upload']] },
    {
      name: 'Vendors',
      rows: [
        ['Vendor Master Sheet', '', ''],
        ['Company Name', 'GST Number', 'Terms'],
        ['Kalyani Steel Ltd', '27AAACK1234B1Z9', 'Net 60'],
      ],
    },
  ]);

  const parsedXlsx = await parseVendorSpreadsheetBytes(xlsxBytes, 'vendors.xlsx');
  assert.equal(parsedXlsx.error, null);
  assert.equal(parsedXlsx.fileType, 'xlsx');
  assert.equal(parsedXlsx.recommendedSheetIndex, 1);

  const xlsxValidation = validateVendorMatrix(
    parsedXlsx.sheets[parsedXlsx.recommendedSheetIndex].rows,
    { initialAdjustments: parsedXlsx.adjustments }
  );
  assert.equal(xlsxValidation.isFormatValid, true);
  assert.equal(xlsxValidation.rows[0].normalized.name, 'Kalyani Steel Ltd');
  assert.equal(xlsxValidation.rows[0].normalized.state, 'Maharashtra');
  assert.equal(xlsxValidation.rows[0].normalized.pan, 'AAACK1234B');
  assert.equal(xlsxValidation.rows[0].normalized.payment_terms, 'Net 60 Days');

  // HTML-table .xls export
  const htmlXls = new TextEncoder().encode(
    '<html><body><table><tr><th>Supplier Name</th><th>State</th></tr><tr><td>Delta Gears</td><td>GJ</td></tr></table></body></html>'
  );
  const parsedHtml = await parseVendorSpreadsheetBytes(htmlXls, 'export.xls');
  assert.equal(parsedHtml.error, null);
  assert.equal(parsedHtml.fileType, 'xls-html');
  const htmlVal = validateVendorMatrix(parsedHtml.sheets[0].rows);
  assert.equal(htmlVal.isFormatValid, true);
  assert.equal(htmlVal.rows[0].normalized.state, 'Gujarat');

  // Legacy OLE2 binary .xls header
  const ole2 = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1]);
  const parsedOle2 = await parseVendorSpreadsheetBytes(ole2, 'legacy.xls');
  assert.match(parsedOle2.error || '', /Legacy binary Excel 97-2003/);
});

test('validateVendorCsv still rejects missing required columns and invalid field formats that cannot be auto-adjusted', () => {
  const missingReq = validateVendorCsv('Notes,Remarks\nSome text,More text');
  assert.equal(missingReq.isFormatValid, false);
  assert.deepEqual(
    missingReq.missingRequiredColumns.map((c) => c.field),
    ['name', 'state']
  );

  const badRowsCsv = [
    'Legal Business / Company Name,Vendor Code,GSTIN,PAN,Registered State,Email Address,Standard Payment Terms,Status',
    'Vendor One,VND-01,24AABCT3518Q1ZV,ZZZZZ9999Z,Maharashtra,bad-email,Net 90 Days,ACTIVE',
    'Vendor Two,VND-01,,,Atlantis,ok@example.com,Net 30 Days,PENDING',
  ].join('\n');

  const res = validateVendorCsv(badRowsCsv);
  assert.equal(res.isFormatValid, false);
  assert.equal(res.invalidRowCount, 2);

  const r1Errors = res.rows[0].errors.join(' | ');
  assert.match(r1Errors, /GSTIN state prefix "24" does not match Registered State "Maharashtra"/);
  assert.match(r1Errors, /PAN "ZZZZZ9999Z" does not match the PAN embedded in GSTIN/);
  assert.match(r1Errors, /Email "bad-email" is not a valid email address/);
  assert.match(r1Errors, /Payment Terms "Net 90 Days" does not match Vendor Form options/);

  const r2Errors = res.rows[1].errors.join(' | ');
  assert.match(r2Errors, /Duplicate Vendor Code "VND-01"/);
  assert.match(r2Errors, /Registered State "Atlantis" does not match/);
  assert.match(r2Errors, /Status "PENDING" must be ACTIVE or INACTIVE/);
});

test('POST /api/v1/vendors/bulk-import validates, adjusts, creates/updates from CSV and base64 .xlsx', async () => {
  const badRes = await bulkImportVendors(
    post('/api/v1/vendors/bulk-import', {
      site_id: 's1',
      csvText: 'Legal Company Name,Registered State,GSTIN\nBad GST Co,Maharashtra,INVALID',
    })
  );
  assert.equal(badRes.status, 400);
  const badBody = await badRes.json();
  assert.equal(badBody.error.code, 'FORMAT_VALIDATION_ERROR');
  assert.equal(vendorsStore.size, 0);

  // Import directly from base64 .xlsx with abbreviated values
  const xlsxBytes = buildMinimalXlsxBytes([
    {
      name: 'Vendors',
      rows: [
        ['Vendor Name', 'Code', 'GSTIN', 'Payment Terms'],
        ['Tata Steel BSL Ltd', 'VND-0101', '27AABCT3518Q1ZV', 'Net 30'],
        ['Gujarat Alloy Works', '', '24AAACB1234F1Z5', '45 days'],
      ],
    },
  ]);
  const fileBase64 = Buffer.from(xlsxBytes).toString('base64');

  const okRes = await bulkImportVendors(
    post('/api/v1/vendors/bulk-import', {
      site_id: 's1',
      fileBase64,
      fileName: 'vendors.xlsx',
    })
  );
  assert.equal(okRes.status, 201);
  const okBody = await okRes.json();
  assert.equal(okBody.importedCount, 2);
  assert.equal(okBody.createdCount, 2);
  assert.equal(vendorsStore.size, 2);

  // Re-importing VND-0101 updates existing vendor
  const updRes = await bulkImportVendors(
    post('/api/v1/vendors/bulk-import', {
      site_id: 's1',
      csvText:
        'Legal Business / Company Name,Vendor Code,GSTIN,Registered State,Payment Terms\nTata Steel BSL Updated,VND-0101,27AABCT3518Q1ZV,MH,60',
    })
  );
  assert.equal(updRes.status, 201);
  const updBody = await updRes.json();
  assert.equal(updBody.createdCount, 0);
  assert.equal(updBody.updatedCount, 1);
  assert.equal(vendorsStore.size, 2);
});

test('real supplier Excel CSV quirks (AREA city/state inference, display-name multi-emails, 13-char GSTIN repair, trailing fitment footer) adjust cleanly', () => {
  const realWorldCsv = [
    ',VENDORS DETAILS .,,,,,,',
    'SL NO,SUPPLIER NAME,CONTACT NO,EMAIL ID,AREA,MATERIALS DETAILS,GST NO,REMARK',
    '7,ASCENT ENGINEERS,8757646943,"ascent.engg.dhn@gmail.com,",DHANBAD,DOOSAN TOWER LIGHT PARTS,20BFKPM5336R1Z0,',
    '21,MP AUTO ELECTRICALS,9661148688,,DHANBAD,SELF ALTENATOR REPAIR,ADPPP2618D2ZU,',
    '27,SANY HEAVY INDUSTRY INDIA PVT LTD.,8017300398,"Aniruddha Hande <aniruddha.hande@sany.in>,Soumyajit Majumder <Soumyajit.Majumder@sany.in>",DHANBAD,SANY DUMFER,20AAGCS7754L1Z2,',
    '44,AVERY WEIGH TRONIX,7677673827,averysales@awtx-itw.com;tbmullick@awtx-itw.com,HYRIYANA,WEGH BIGE SPARE PARTS,,',
    '84,SONI MOTOR PARTS,9204668098/ 9204500000,sonimotorparts@gmail.com,"CENTRAL SITE, WEST BOKARO 20-825314",LMV SPARES,20AEBPV2486E1ZP,REGULAR',
    ',,',
    ',FITMENT DATE,2026-06-27',
    ',TOTAL RUNNING HMR,728.10',
  ].join('\n');

  const res = validateVendorCsv(realWorldCsv);
  assert.equal(res.isFormatValid, true, JSON.stringify(res.rows.map((r) => r.errors)));
  assert.equal(res.validRowCount, 5);
  assert.equal(res.rows[0].normalized.email, 'ascent.engg.dhn@gmail.com');
  assert.equal(res.rows[1].normalized.gstin, '20ADPPP2618D2ZU');
  assert.equal(res.rows[1].normalized.pan, 'ADPPP2618D');
  assert.equal(res.rows[1].normalized.state, 'Jharkhand');
  assert.equal(res.rows[2].normalized.contact_person, 'Aniruddha Hande');
  assert.equal(res.rows[2].normalized.email, 'aniruddha.hande@sany.in');
  assert.equal(res.rows[3].normalized.state, 'Haryana');
  assert.equal(res.rows[4].normalized.phone, '9204668098');
});

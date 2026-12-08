import readXlsxFile from 'read-excel-file/universal-single-thread';
import { matchHeaderToField, parseCsvRows, type VendorFormField } from './vendor-csv';

export interface ParsedSpreadsheetSheet {
  name: string;
  rows: string[][];
}

export interface ParsedSpreadsheetFile {
  fileType: 'xlsx' | 'xls-html' | 'xls-xml' | 'csv';
  sheets: ParsedSpreadsheetSheet[];
  recommendedSheetIndex: number;
  adjustments: string[];
  error: string | null;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/<br\s*\/?>/gi, ', ')
    .replace(/<[^>]+>/g, '')
    .trim();
}

function parseHtmlTableToMatrix(html: string): string[][] {
  const tableMatch = html.match(/<table[\s\S]*?<\/table>/i);
  const scope = tableMatch ? tableMatch[0] : html;
  const rows: string[][] = [];
  const trMatches = scope.match(/<tr[\s\S]*?<\/tr>/gi) || [];
  for (const tr of trMatches) {
    const cells: string[] = [];
    const cellMatches = tr.match(/<t[hd][^>]*>[\s\S]*?<\/t[hd]>/gi) || [];
    for (const cell of cellMatches) {
      const inner = cell.replace(/^<t[hd][^>]*>/i, '').replace(/<\/t[hd]>$/i, '');
      cells.push(decodeHtmlEntities(inner));
    }
    if (cells.some((c) => c.length > 0)) {
      rows.push(cells);
    }
  }
  return rows;
}

function parseSpreadsheetXmlToSheets(xml: string): ParsedSpreadsheetSheet[] {
  const sheets: ParsedSpreadsheetSheet[] = [];
  const wsRegex = /<Worksheet[^>]*ss:Name="([^"]*)"[^>]*>([\s\S]*?)<\/Worksheet>/gi;
  let wsMatch: RegExpExecArray | null;
  let idx = 1;

  while ((wsMatch = wsRegex.exec(xml)) !== null) {
    const sheetName = decodeHtmlEntities(wsMatch[1] || `Sheet${idx}`);
    const body = wsMatch[2];
    const rows: string[][] = [];
    const rowMatches = body.match(/<Row[^>]*>[\s\S]*?<\/Row>/gi) || [];
    for (const rowXml of rowMatches) {
      const cells: string[] = [];
      const cellMatches = rowXml.match(/<Cell[\s\S]*?<\/Cell>|<Cell[^>]*\/>/gi) || [];
      for (const cellXml of cellMatches) {
        const indexAttr = cellXml.match(/ss:Index="(\d+)"/i);
        if (indexAttr) {
          const targetIdx = Math.max(0, Number(indexAttr[1]) - 1);
          while (cells.length < targetIdx) cells.push('');
        }
        const dataMatch = cellXml.match(/<Data[^>]*>([\s\S]*?)<\/Data>/i);
        cells.push(dataMatch ? decodeHtmlEntities(dataMatch[1]) : '');
      }
      if (cells.some((c) => c.length > 0)) {
        rows.push(cells);
      }
    }
    if (rows.length > 0) {
      sheets.push({ name: sheetName, rows });
    }
    idx++;
  }

  return sheets;
}

function cellValueToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    return val.toISOString().split('T')[0];
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) return '';
    // Avoid scientific notation for integer phone/code cells when possible
    if (Number.isInteger(val)) return val.toFixed(0);
    return String(val);
  }
  if (typeof val === 'boolean') {
    return val ? 'TRUE' : 'FALSE';
  }
  return String(val).trim();
}

function pickRecommendedSheetIndex(sheets: ParsedSpreadsheetSheet[]): number {
  let bestIdx = 0;
  let bestScore = -1;

  sheets.forEach((sheet, idx) => {
    const matchedFields = new Set<VendorFormField>();
    const scanRows = sheet.rows.slice(0, 15);
    for (const row of scanRows) {
      for (const cell of row) {
        const spec = matchHeaderToField(cell);
        if (spec) matchedFields.add(spec.field);
      }
    }
    const score = matchedFields.size * 10 + (sheet.rows.length > 1 ? 1 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });

  return bestIdx;
}

/**
 * Parse an uploaded Excel (.xlsx / HTML-XML .xls) or CSV/TSV file into one or more
 * 2D string matrices ready for Vendor Form auto-adjustment and validation.
 */
export async function parseVendorSpreadsheetBytes(
  bytes: ArrayBuffer | Uint8Array,
  fileName: string
): Promise<ParsedSpreadsheetFile> {
  const uint8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (uint8.byteLength === 0) {
    return {
      fileType: 'csv',
      sheets: [],
      recommendedSheetIndex: 0,
      adjustments: [],
      error: 'The uploaded file is empty.',
    };
  }

  const lowerName = fileName.toLowerCase();
  const isZip = uint8.length >= 4 && uint8[0] === 0x50 && uint8[1] === 0x4b && uint8[2] === 0x03 && uint8[3] === 0x04;
  const isOle2 =
    uint8.length >= 4 && uint8[0] === 0xd0 && uint8[1] === 0xcf && uint8[2] === 0x11 && uint8[3] === 0xe0;

  if (isOle2) {
    return {
      fileType: 'csv',
      sheets: [],
      recommendedSheetIndex: 0,
      adjustments: [],
      error:
        'Legacy binary Excel 97-2003 (.xls) files cannot be parsed directly in-browser. Please open in Excel and Save As .xlsx or .csv.',
    };
  }

  if (isZip || lowerName.endsWith('.xlsx')) {
    try {
      const workbookSheets = await readXlsxFile(uint8);
      const sheets: ParsedSpreadsheetSheet[] = workbookSheets
        .map((sheet) => ({
          name: sheet.sheet || 'Sheet1',
          rows: sheet.data.map((row) => row.map(cellValueToString)),
        }))
        .filter((s) => s.rows.some((r) => r.some((c) => c.length > 0)));

      if (sheets.length === 0) {
        return {
          fileType: 'xlsx',
          sheets: [],
          recommendedSheetIndex: 0,
          adjustments: [],
          error: 'The Excel (.xlsx) workbook contains no non-empty sheets.',
        };
      }

      const recommendedSheetIndex = pickRecommendedSheetIndex(sheets);
      const adjustments = [
        `Parsed Excel workbook "${fileName}" (${sheets.length} sheet${sheets.length === 1 ? '' : 's'}) and mapped columns to Vendor Form format.`,
      ];

      return {
        fileType: 'xlsx',
        sheets,
        recommendedSheetIndex,
        adjustments,
        error: null,
      };
    } catch (err: any) {
      return {
        fileType: 'xlsx',
        sheets: [],
        recommendedSheetIndex: 0,
        adjustments: [],
        error: `Could not read Excel (.xlsx) workbook: ${err?.message || 'invalid workbook structure'}.`,
      };
    }
  }

  // Decode text for CSV / TSV / HTML-.xls / XML-.xls
  const text = new TextDecoder('utf-8').decode(uint8);
  const trimmedStart = text.replace(/^\uFEFF/, '').trimStart().toLowerCase();

  if (trimmedStart.startsWith('<html') || trimmedStart.startsWith('<!doctype') || trimmedStart.includes('<table')) {
    const rows = parseHtmlTableToMatrix(text);
    if (rows.length < 2) {
      return {
        fileType: 'xls-html',
        sheets: [],
        recommendedSheetIndex: 0,
        adjustments: [],
        error: 'HTML-formatted Excel sheet has no header + data rows.',
      };
    }
    return {
      fileType: 'xls-html',
      sheets: [{ name: 'Sheet1', rows }],
      recommendedSheetIndex: 0,
      adjustments: [`Converted HTML-table Excel export "${fileName}" into Vendor Form rows.`],
      error: null,
    };
  }

  if (trimmedStart.startsWith('<?xml') && text.includes('<Workbook')) {
    const sheets = parseSpreadsheetXmlToSheets(text);
    if (sheets.length === 0) {
      return {
        fileType: 'xls-xml',
        sheets: [],
        recommendedSheetIndex: 0,
        adjustments: [],
        error: 'XML Spreadsheet contains no readable worksheet rows.',
      };
    }
    return {
      fileType: 'xls-xml',
      sheets,
      recommendedSheetIndex: pickRecommendedSheetIndex(sheets),
      adjustments: [`Converted XML Spreadsheet "${fileName}" into Vendor Form rows.`],
      error: null,
    };
  }

  const parsedCsv = parseCsvRows(text);
  if (parsedCsv.error) {
    return {
      fileType: 'csv',
      sheets: [],
      recommendedSheetIndex: 0,
      adjustments: parsedCsv.adjustments,
      error: parsedCsv.error,
    };
  }

  return {
    fileType: 'csv',
    sheets: [{ name: 'CSV', rows: parsedCsv.rows }],
    recommendedSheetIndex: 0,
    adjustments: parsedCsv.adjustments,
    error: null,
  };
}

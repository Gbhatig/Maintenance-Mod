import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/request-user';
import { prisma } from '@/lib/prisma';
import {
  validateVendorCsv,
  validateVendorMatrix,
  validateVendorPayloadRows,
  type VendorCsvValidationResult,
} from '@/lib/vendor-csv';
import { parseVendorSpreadsheetBytes } from '@/lib/vendor-excel';

function summarizeValidationError(validation: VendorCsvValidationResult): string {
  if (validation.fileError) return validation.fileError;
  const parts: string[] = [];
  if (validation.missingRequiredColumns.length > 0) {
    parts.push(
      `Missing required columns: ${validation.missingRequiredColumns.map((c) => c.label).join(', ')}`
    );
  }
  if (validation.duplicateColumns.length > 0) {
    parts.push(
      `Duplicate mapped columns: ${validation.duplicateColumns.map((d) => d.headers.join(' / ')).join('; ')}`
    );
  }
  if (validation.invalidRowCount > 0) {
    parts.push(`${validation.invalidRowCount} row(s) do not fit the Vendor Form format`);
  }
  return parts.join('. ') || 'Uploaded vendor data does not fit the Vendor Form format.';
}

export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;
    const body = await request.json();
    const { csvText, vendors, site_id, fileBase64, fileName } = body || {};

    let validation: VendorCsvValidationResult;
    if (typeof fileBase64 === 'string' && fileBase64.length > 0) {
      const buf = Buffer.from(fileBase64, 'base64');
      const parsed = await parseVendorSpreadsheetBytes(buf, typeof fileName === 'string' ? fileName : 'vendors.xlsx');
      if (parsed.error) {
        return NextResponse.json(
          { error: { code: 'FORMAT_VALIDATION_ERROR', message: parsed.error } },
          { status: 400 }
        );
      }
      const sheet = parsed.sheets[parsed.recommendedSheetIndex] || parsed.sheets[0];
      validation = validateVendorMatrix(sheet.rows, { initialAdjustments: parsed.adjustments });
    } else if (typeof csvText === 'string') {
      validation = validateVendorCsv(csvText);
    } else if (Array.isArray(vendors)) {
      validation = validateVendorPayloadRows(vendors);
    } else {
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_INPUT',
            message: 'Provide csvText, fileBase64, or an array of vendors to import.',
          },
        },
        { status: 400 }
      );
    }

    if (!validation.isFormatValid) {
      return NextResponse.json(
        {
          error: {
            code: 'FORMAT_VALIDATION_ERROR',
            message: summarizeValidationError(validation),
            details: validation,
          },
        },
        { status: 400 }
      );
    }

    // Resolve Site IDs
    const allSites = await prisma.site.findMany({
      where: { isDeleted: false },
      select: { id: true, code: true, name: true },
    });

    const siteById = new Map<string, string>();
    const siteByCode = new Map<string, string>();
    const siteByName = new Map<string, string>();
    for (const s of allSites) {
      siteById.set(s.id, s.id);
      siteByCode.set(s.code.toLowerCase().trim(), s.id);
      siteByName.set(s.name.toLowerCase().trim(), s.id);
    }

    const resolveSiteId = (rawSite?: string | null): string | null => {
      if (!rawSite || rawSite === 'ALL') return null;
      const trimmed = rawSite.trim();
      return (
        siteById.get(trimmed) ||
        siteByCode.get(trimmed.toLowerCase()) ||
        siteByName.get(trimmed.toLowerCase()) ||
        null
      );
    };

    const defaultSiteId = resolveSiteId(typeof site_id === 'string' ? site_id : null);
    const resolvedRows: Array<{
      rowNumber: number;
      siteId: string;
      data: (typeof validation.rows)[number]['normalized'];
    }> = [];

    for (const row of validation.rows) {
      const rowSiteRaw = row.normalized.site;
      const rowSiteId = rowSiteRaw ? resolveSiteId(rowSiteRaw) : defaultSiteId;
      if (!rowSiteId) {
        return NextResponse.json(
          {
            error: {
              code: 'VALIDATION_ERROR',
              message: rowSiteRaw
                ? `Row ${row.rowNumber}: Site "${rowSiteRaw}" was not found.`
                : `Row ${row.rowNumber}: Site selection is required for vendor import.`,
            },
          },
          { status: 400 }
        );
      }
      resolvedRows.push({
        rowNumber: row.rowNumber,
        siteId: rowSiteId,
        data: row.normalized,
      });
    }

    const result = await prisma.$transaction(
      async (tx) => {
        const existingVendors = await tx.vendor.findMany({
          select: { id: true, code: true },
        });
        const codeToId = new Map<string, string>(
          existingVendors.map((v) => [v.code, v.id])
        );
        let existingCount = existingVendors.length;
        let createdCount = 0;
        let updatedCount = 0;
        const saved: any[] = [];
        const usedCodes = new Set<string>();

        for (const item of resolvedRows) {
          const d = item.data;
          let vendorCode = d.code;

          if (!vendorCode) {
            do {
              existingCount += 1;
              vendorCode = `VND-${String(existingCount).padStart(4, '0')}`;
            } while (usedCodes.has(vendorCode) || codeToId.has(vendorCode));
          }
          usedCodes.add(vendorCode);

          const existingId = codeToId.get(vendorCode);
          const payload = {
            code: vendorCode,
            name: d.name,
            siteId: item.siteId,
            contactPerson: d.contact_person || null,
            email: d.email || null,
            phone: d.phone || null,
            gstin: d.gstin || null,
            pan: d.pan || null,
            address: d.address || null,
            city: d.city || null,
            state: d.state,
            paymentTerms: d.payment_terms || 'Net 30 Days',
            currency: d.currency || 'INR',
            status: d.status || 'ACTIVE',
            isDeleted: false,
          };

          if (existingId) {
            const updated = await tx.vendor.update({
              where: { id: existingId },
              data: payload,
            });
            updatedCount += 1;
            saved.push(updated);
          } else {
            const created = await tx.vendor.create({
              data: payload,
            });
            codeToId.set(vendorCode, created.id);
            createdCount += 1;
            saved.push(created);
          }
        }

        return { createdCount, updatedCount, saved };
      },
      { maxWait: 5000, timeout: 30000 }
    );

    return NextResponse.json(
      {
        success: true,
        importedCount: result.saved.length,
        createdCount: result.createdCount,
        updatedCount: result.updatedCount,
        data: result.saved,
      },
      { status: 201 }
    );
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message || 'Bulk import failed' } },
      { status: 500 }
    );
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

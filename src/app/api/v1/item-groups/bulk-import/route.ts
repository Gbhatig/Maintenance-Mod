import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/request-user';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;
    const body = await request.json();
    const { groups } = body;

    if (!Array.isArray(groups) || groups.length === 0) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'Array of item groups is required.' } },
        { status: 400 }
      );
    }

    // Cache existing sites for lookup
    const allSites = await prisma.site.findMany({ where: { isDeleted: false } });
    const siteMapById = new Map<string, string>();
    const siteMapByName = new Map<string, string>();
    const siteMapByCode = new Map<string, string>();

    allSites.forEach((s) => {
      siteMapById.set(s.id, s.id);
      siteMapByName.set(s.name.toLowerCase().trim(), s.id);
      siteMapByCode.set(s.code.toLowerCase().trim(), s.id);
    });

    let importedCount = 0;
    const errors: Array<{ index: number; code?: string; message: string }> = [];

    for (let i = 0; i < groups.length; i++) {
      const raw = groups[i];
      try {
        const name = (raw.name || raw['Group Name'] || raw['group_name'] || '').toString().trim();
        const rawCode = (raw.code || raw['Group Code'] || raw['group_code'] || '').toString().trim();

        if (!name) {
          errors.push({ index: i + 1, message: 'Group Name is required.' });
          continue;
        }

        let code = rawCode.toUpperCase();
        if (!code) {
          const count = await prisma.itemGroup.count();
          code = 'GRP-' + String(count + importedCount + 1).padStart(4, '0');
        }

        // Site resolution
        const rawSite = (raw.site_id || raw.siteId || raw['Site'] || raw['Site Code / ID'] || raw['Site Code'] || raw.site || '').toString().trim();
        let siteId: string | null = null;

        if (rawSite) {
          if (siteMapById.has(rawSite)) {
            siteId = rawSite;
          } else if (siteMapByCode.has(rawSite.toLowerCase())) {
            siteId = siteMapByCode.get(rawSite.toLowerCase())!;
          } else if (siteMapByName.has(rawSite.toLowerCase())) {
            siteId = siteMapByName.get(rawSite.toLowerCase())!;
          }
        }

        const itemType = (raw.item_type || raw['Item Type'] || raw.itemType || '').toString().trim() || null;
        const unit = (raw.unit || raw['Unit'] || '').toString().trim() || null;
        const description = (raw.description || raw['Description'] || '').toString().trim() || null;
        const profile = (raw.profile || raw['Profile'] || '').toString().trim() || null;
        const tolerance = raw.tolerance !== undefined && raw.tolerance !== '' ? parseFloat(raw.tolerance) : null;

        // Upsert by code
        const existing = await prisma.itemGroup.findUnique({
          where: { code },
        });

        if (existing) {
          await prisma.itemGroup.update({
            where: { id: existing.id },
            data: {
              name,
              description: description || existing.description,
              itemType: itemType || existing.itemType,
              unit: unit || existing.unit,
              siteId: siteId || existing.siteId,
              profile: profile || existing.profile,
              tolerance: tolerance !== null && !isNaN(tolerance) ? tolerance : existing.tolerance,
              isDeleted: false,
            },
          });
        } else {
          await prisma.itemGroup.create({
            data: {
              code,
              name,
              description,
              itemType,
              unit,
              siteId,
              profile,
              tolerance: tolerance !== null && !isNaN(tolerance) ? tolerance : 0,
            },
          });
        }

        importedCount++;
      } catch (err: any) {
        errors.push({
          index: i + 1,
          code: raw.code || raw['Group Code'] || 'UNKNOWN',
          message: err.message || 'Error importing group',
        });
      }
    }

    return NextResponse.json({
      success: true,
      importedCount,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

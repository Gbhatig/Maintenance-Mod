import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/request-user';
import { prisma } from '@/lib/prisma';

export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;
    const body = await request.json();
    const { items } = body;

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: { code: 'INVALID_INPUT', message: 'Array of items is required.' } },
        { status: 400 }
      );
    }

    // Cache existing item groups
    const allGroups = await prisma.itemGroup.findMany({ where: { isDeleted: false } });
    const groupMapByName = new Map<string, string>();
    const groupMapById = new Map<string, string>();
    for (const g of allGroups) {
      groupMapByName.set(g.name.toLowerCase().trim(), g.id);
      groupMapById.set(g.id, g.id);
    }

    // Default fallback group if none exists or provided
    let defaultGroupId: string | null = null;
    if (allGroups.length > 0) {
      defaultGroupId = allGroups[0].id;
    } else {
      const createdDefault = await prisma.itemGroup.create({
        data: {
          code: 'GEN',
          name: 'General',
          description: 'Default General Item Group',
        },
      });
      defaultGroupId = createdDefault.id;
      groupMapByName.set('general', createdDefault.id);
      groupMapById.set(createdDefault.id, createdDefault.id);
    }

    let successCount = 0;
    const errors: Array<{ index: number; code?: string; message: string }> = [];

    for (let i = 0; i < items.length; i++) {
      const raw = items[i];
      try {
        const name = (raw.name || raw['Item Name'] || '').toString().trim();
        if (!name) {
          errors.push({ index: i + 1, message: 'Item Name is missing' });
          continue;
        }

        const rawCode = (raw.item_code || raw.itemCode || raw['Item Code'] || '').toString().trim();
        let itemCode = rawCode.toUpperCase();
        if (!itemCode) {
          const count = await prisma.item.count();
          itemCode = `ITM-${String(count + successCount + 1).padStart(4, '0')}`;
        }

        // Group resolution
        const rawGroup = (raw.item_group_id || raw.item_group || raw['Item Group'] || '').toString().trim();
        let itemGroupId = defaultGroupId;
        if (rawGroup) {
          if (groupMapById.has(rawGroup)) {
            itemGroupId = rawGroup;
          } else if (groupMapByName.has(rawGroup.toLowerCase())) {
            itemGroupId = groupMapByName.get(rawGroup.toLowerCase())!;
          } else {
            // Auto-create new group
            const cleanCode = rawGroup.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase() || `GRP${Date.now().toString().slice(-4)}`;
            const newGroup = await prisma.itemGroup.create({
              data: {
                code: cleanCode,
                name: rawGroup,
                description: `Imported group for ${rawGroup}`,
              },
            });
            groupMapByName.set(rawGroup.toLowerCase(), newGroup.id);
            groupMapById.set(newGroup.id, newGroup.id);
            itemGroupId = newGroup.id;
          }
        }

        // Parse attributes
        let attributes = '{}';
        if (raw.attributes) {
          if (typeof raw.attributes === 'object') {
            attributes = JSON.stringify(raw.attributes);
          } else if (typeof raw.attributes === 'string') {
            try {
              JSON.parse(raw.attributes);
              attributes = raw.attributes;
            } catch {
              attributes = JSON.stringify({ note: raw.attributes });
            }
          }
        }

        const shortName = (raw.short_name || raw.shortName || raw['Short Name'] || '').toString().trim() || null;
        const description = (raw.description || raw['Description'] || '').toString().trim() || null;
        const unit = (raw.unit || raw.unitOfMeasure || raw['Units'] || raw['Unit'] || 'Pcs').toString().trim();
        const altUom = (raw.alt_uom || raw.altUom || raw['Alt UOM'] || raw['Alt UOM (Purchase)'] || '').toString().trim() || null;
        const itemType = (raw.item_type || raw.itemType || raw['Item Type'] || 'RAW_MATERIAL').toString().trim();
        const inwardTolerance = parseFloat(raw.inward_tolerance || raw.inwardTolerance || raw['Inward Tolerance'] || '0') || 0;
        const hsnSacCode = (raw.hsn_sac_code || raw.hsnSacCode || raw['HSN/SAC Code'] || raw['HSN'] || '').toString().trim() || null;
        const gstRate = parseFloat(raw.gst_rate || raw.gstRate || raw['GST Rate'] || '18') || 18;
        const linkedPartners = (raw.linked_partners || raw.linkedPartners || raw['Linked Partners'] || '').toString().trim() || null;
        const subcontracted = Boolean(
          raw.subcontracted === true ||
          raw.subcontracted === 'true' ||
          raw['Subcontracted'] === 'true' ||
          raw['Subcontracted'] === 'Yes' ||
          raw['Subcontracted'] === 'yes'
        );

        // Check if itemCode already exists
        const existing = await prisma.item.findFirst({
          where: { itemCode, isDeleted: false },
        });

        if (existing) {
          // Update existing item
          await prisma.item.update({
            where: { id: existing.id },
            data: {
              name,
              shortName,
              description,
              itemGroupId,
              attributes,
              unit,
              altUom,
              itemType,
              inwardTolerance,
              hsnSacCode,
              gstRate,
              linkedPartners,
              subcontracted,
              updatedBy: 'CSV Import',
            },
          });
        } else {
          // Create new item
          await prisma.item.create({
            data: {
              itemCode,
              name,
              shortName,
              description,
              itemGroupId,
              attributes,
              unit,
              altUom,
              itemType,
              inwardTolerance,
              hsnSacCode,
              gstRate,
              linkedPartners,
              subcontracted,
              createdBy: 'CSV Import',
              updatedBy: 'CSV Import',
            },
          });
        }

        successCount++;
      } catch (err: any) {
        errors.push({ index: i + 1, message: err.message || 'Failed to save item' });
      }
    }

    return NextResponse.json({
      success: true,
      importedCount: successCount,
      totalCount: items.length,
      errors,
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

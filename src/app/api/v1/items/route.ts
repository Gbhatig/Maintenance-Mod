import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1', 10);
    const pageSize = parseInt(searchParams.get('page_size') || '50', 10);
    const sortBy = searchParams.get('sort_by') || 'name';
    const sortDir = searchParams.get('sort_dir') === 'desc' ? 'desc' : 'asc';

    const siteId = searchParams.get('site_id');
    const itemGroupId = searchParams.get('item_group_id');
    const q = searchParams.get('q');
    const qDetails = searchParams.get('q_details');
    const qGroup = searchParams.get('q_group');
    const qType = searchParams.get('q_type');
    const qUnit = searchParams.get('q_unit');
    const subcontracted = searchParams.get('subcontracted');

    const andConditions: any[] = [{ isDeleted: false }];

    if (siteId && siteId !== 'ALL') {
      andConditions.push({ siteId });
    }

    if (itemGroupId && itemGroupId !== 'ALL') {
      andConditions.push({ itemGroupId });
    }

    if (subcontracted !== null && subcontracted !== undefined && subcontracted !== '') {
      andConditions.push({ subcontracted: subcontracted === 'true' });
    }

    if (q) {
      andConditions.push({
        OR: [
          { itemCode: { contains: q } },
          { name: { contains: q } },
          { shortName: { contains: q } },
          { description: { contains: q } },
          { hsnSacCode: { contains: q } },
        ],
      });
    }

    if (qDetails) {
      andConditions.push({
        OR: [
          { itemCode: { contains: qDetails } },
          { name: { contains: qDetails } },
          { shortName: { contains: qDetails } },
        ],
      });
    }

    if (qGroup) {
      andConditions.push({
        itemGroup: {
          OR: [
            { name: { contains: qGroup } },
            { code: { contains: qGroup } },
          ],
        },
      });
    }

    if (qType) {
      andConditions.push({ itemType: { contains: qType } });
    }

    if (qUnit) {
      andConditions.push({ unit: { contains: qUnit } });
    }

    const where = { AND: andConditions };

    // Allowed sorting fields
    let orderBy: any = { [sortBy]: sortDir };
    if (sortBy === 'item_details' || sortBy === 'name') {
      orderBy = { name: sortDir };
    } else if (sortBy === 'item_code') {
      orderBy = { itemCode: sortDir };
    } else if (sortBy === 'short_name') {
      orderBy = { shortName: sortDir };
    } else if (sortBy === 'item_group') {
      orderBy = { itemGroup: { name: sortDir } };
    } else if (sortBy === 'unit' || sortBy === 'units') {
      orderBy = { unit: sortDir };
    } else if (sortBy === 'alt_uom') {
      orderBy = { altUom: sortDir };
    } else if (sortBy === 'hsn_sac_code') {
      orderBy = { hsnSacCode: sortDir };
    } else if (sortBy === 'gst_rate') {
      orderBy = { gstRate: sortDir };
    } else if (sortBy === 'inward_tolerance') {
      orderBy = { inwardTolerance: sortDir };
    } else if (sortBy === 'subcontracted') {
      orderBy = { subcontracted: sortDir };
    } else if (sortBy === 'created_at' || sortBy === 'created') {
      orderBy = { createdAt: sortDir };
    } else if (sortBy === 'updated_at' || sortBy === 'updated') {
      orderBy = { updatedAt: sortDir };
    }

    const total = await prisma.item.count({ where });
    const items = await prisma.item.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy,
      include: {
        itemGroup: true,
        site: true,
        liveInventories: {
          select: {
            currentStock: true,
            stage: true,
            warehouse: {
              select: {
                siteId: true,
              },
            },
          },
        },
      },
    });

    const data = items.map((item) => {
      // Calculate current stock (RM or total on-hand)
      const totalStock = (item.liveInventories || []).reduce(
        (sum, inv) => sum + (inv.currentStock || 0),
        0
      );
      const siteStock = siteId && siteId !== 'ALL'
        ? (item.liveInventories || [])
            .filter((inv) => inv.warehouse?.siteId === siteId)
            .reduce((sum, inv) => sum + (inv.currentStock || 0), 0)
        : totalStock;

      return {
        id: item.id,
        item_code: item.itemCode,
        name: item.name,
        short_name: item.shortName,
        description: item.description,
        item_group_id: item.itemGroupId,
        item_group: item.itemGroup,
        site_id: item.siteId,
        site: item.site,
        attributes: item.attributes ? (typeof item.attributes === 'string' ? JSON.parse(item.attributes) : item.attributes) : {},
        unit: item.unit,
        alt_uom: item.altUom,
        uom_conversion: item.uomConversion,
        uom_relation: item.uomRelation,
        item_type: item.itemType,
        purchase_category: item.purchaseCategory,
        sale_category: item.saleCategory,
        inward_tolerance: item.inwardTolerance,
        hsn_sac_code: item.hsnSacCode,
        gst_rate: item.gstRate,
        linked_partners: item.linkedPartners,
        subcontracted: item.subcontracted,
        current_stock: siteStock,
        total_stock: totalStock,
        created_by: item.createdBy || 'Saurav Khari',
        updated_by: item.updatedBy || 'Saurav Khari',
        created_at: item.createdAt,
        updated_at: item.updatedAt,
      };
    });

    return NextResponse.json({
      data,
      meta: {
        page,
        page_size: pageSize,
        total,
        total_pages: Math.ceil(total / pageSize) || 1,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      item_code,
      name,
      short_name,
      description,
      item_group_id,
      site_id,
      attributes = {},
      unit,
      alt_uom,
      uom_conversion = 1,
      uom_relation,
      item_type,
      purchase_category,
      sale_category,
      inward_tolerance = 0,
      hsn_sac_code,
      gst_rate = 18,
      linked_partners,
      subcontracted = false,
      created_by = 'Saurav Khari',
      updated_by = 'Saurav Khari',
    } = body;

    const fieldsErr: Record<string, string> = {};
    if (!name || !name.trim()) fieldsErr.name = 'Item Name is required';
    if (!item_group_id) fieldsErr.item_group_id = 'Item Group is required';
    if (!unit || !unit.trim()) fieldsErr.unit = 'Unit is required';
    if (!item_type || !item_type.trim()) fieldsErr.item_type = 'Item Type is required';
    if (!site_id) fieldsErr.site_id = 'Site is required';

    if (item_group_id) {
      const parentGroup = await prisma.itemGroup.findUnique({ where: { id: item_group_id } });
      if (parentGroup?.attributes) {
        try {
          const parsed = typeof parentGroup.attributes === 'string' ? JSON.parse(parentGroup.attributes) : parentGroup.attributes;
          if (Array.isArray(parsed)) {
            for (const a of parsed) {
              if (a.required && (!attributes || !attributes[a.name] || !String(attributes[a.name]).trim())) {
                fieldsErr[`group_attr_${a.name}`] = `${a.name} is required by ${parentGroup.name}`;
              }
            }
          }
        } catch {}
      }
    }

    if (Object.keys(fieldsErr).length > 0) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'One or more required fields are missing or invalid.',
            fields: fieldsErr,
          },
        },
        { status: 400 }
      );
    }

    const count = await prisma.item.count();
    const code =
      item_code && item_code.trim()
        ? item_code.trim().toUpperCase()
        : `ITM-${String(count + 1).padStart(4, '0')}`;

    // Duplicate check
    const existing = await prisma.item.findFirst({
      where: { itemCode: code, isDeleted: false },
    });

    if (existing) {
      return NextResponse.json(
        {
          error: {
            code: 'DUPLICATE',
            message: `An item with code "${code}" already exists.`,
          },
        },
        { status: 409 }
      );
    }

    const convVal = uom_conversion !== undefined && uom_conversion !== null ? parseFloat(uom_conversion) : 1;
    const relVal = uom_relation?.trim() || (alt_uom?.trim() ? `1 ${alt_uom.trim()} = ${convVal} ${unit}` : null);

    const item = await prisma.item.create({
      data: {
        itemCode: code,
        name: name.trim(),
        shortName: short_name?.trim() || null,
        description: description?.trim() || null,
        itemGroupId: item_group_id,
        siteId: site_id || null,
        attributes: typeof attributes === 'string' ? attributes : JSON.stringify(attributes),
        unit,
        altUom: alt_uom?.trim() || null,
        uomConversion: convVal,
        uomRelation: relVal,
        itemType: item_type,
        purchaseCategory: purchase_category?.trim() || null,
        saleCategory: sale_category?.trim() || null,
        inwardTolerance: inward_tolerance !== undefined && inward_tolerance !== null ? parseFloat(inward_tolerance) : 0,
        hsnSacCode: hsn_sac_code?.trim() || null,
        gstRate: gst_rate !== undefined && gst_rate !== null ? parseFloat(gst_rate) : 18,
        linkedPartners: linked_partners?.trim() || null,
        subcontracted: Boolean(subcontracted),
        createdBy: created_by || 'Saurav Khari',
        updatedBy: updated_by || 'Saurav Khari',
      },
      include: {
        itemGroup: true,
        site: true,
      },
    });

    return NextResponse.json(item, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

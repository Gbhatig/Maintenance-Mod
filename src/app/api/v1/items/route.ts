import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1', 10);
    const pageSize = parseInt(searchParams.get('page_size') || '25', 10);
    const sortBy = searchParams.get('sort_by') || 'name';
    const sortDir = searchParams.get('sort_dir') === 'desc' ? 'desc' : 'asc';

    const siteId = searchParams.get('site_id');
    const itemGroupId = searchParams.get('item_group_id');
    const q = searchParams.get('q');
    const qDetails = searchParams.get('q_details');
    const qGroup = searchParams.get('q_group');
    const qType = searchParams.get('q_type');
    const qUnit = searchParams.get('q_unit');

    const where: any = { isDeleted: false };
    if (siteId) {
      where.OR = [{ siteId }, { siteId: null }];
    }
    if (itemGroupId) {
      where.itemGroupId = itemGroupId;
    }
    if (q) {
      where.OR = [
        { itemCode: { contains: q } },
        { name: { contains: q } },
        { description: { contains: q } },
      ];
    }
    if (qDetails) {
      where.OR = [
        { itemCode: { contains: qDetails } },
        { name: { contains: qDetails } },
      ];
    }
    if (qGroup) {
      where.itemGroup = { name: { contains: qGroup } };
    }
    if (qType) {
      where.itemType = { contains: qType };
    }
    if (qUnit) {
      where.unit = { contains: qUnit };
    }

    const total = await prisma.item.count({ where });
    const items = await prisma.item.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { [sortBy]: sortDir },
      include: {
        itemGroup: true,
        site: true,
      },
    });

    const data = items.map((item) => ({
      id: item.id,
      item_code: item.itemCode,
      name: item.name,
      description: item.description,
      item_group_id: item.itemGroupId,
      item_group: item.itemGroup,
      site_id: item.siteId,
      site: item.site,
      attributes: item.attributes ? JSON.parse(item.attributes) : {},
      unit: item.unit,
      item_type: item.itemType,
      purchase_category: item.purchaseCategory,
      sale_category: item.saleCategory,
      created_at: item.createdAt,
      updated_at: item.updatedAt,
    }));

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
      description,
      item_group_id,
      site_id,
      attributes = {},
      unit = 'Pcs',
      item_type = 'RAW_MATERIAL',
      purchase_category,
      sale_category,
    } = body;

    const fieldsErr: Record<string, string> = {};
    if (!name || !name.trim()) fieldsErr.name = 'Item Name is required';
    if (!item_group_id) fieldsErr.item_group_id = 'Item Group is required';
    if (!unit) fieldsErr.unit = 'Unit is required';

    if (Object.keys(fieldsErr).length > 0) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'One or more fields are invalid.',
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
            message: 'An item with this item code already exists.',
          },
        },
        { status: 409 }
      );
    }

    const item = await prisma.item.create({
      data: {
        itemCode: code,
        name: name.trim(),
        description: description?.trim() || null,
        itemGroupId: item_group_id,
        siteId: site_id || null,
        attributes: typeof attributes === 'string' ? attributes : JSON.stringify(attributes),
        unit,
        itemType: item_type,
        purchaseCategory: purchase_category?.trim() || null,
        saleCategory: sale_category?.trim() || null,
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

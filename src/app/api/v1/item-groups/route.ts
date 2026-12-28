import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');

    const itemWhere: any = { isDeleted: false };
    const groupWhere: any = { isDeleted: false };

    if (siteId && siteId !== 'ALL') {
      itemWhere.siteId = siteId;
      groupWhere.siteId = siteId;
    }

    const itemGroups = await prisma.itemGroup.findMany({
      where: groupWhere,
      include: {
        _count: {
          select: { items: { where: itemWhere } },
        },
        site: {
          select: { id: true, name: true, code: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    const data = itemGroups.map((g) => ({
      id: g.id,
      code: g.code,
      name: g.name,
      description: g.description,
      profile: g.profile,
      item_type: g.itemType,
      unit: g.unit,
      site_id: g.siteId,
      site: g.site,
      mandatory_expiry: g.mandatoryExpiry,
      set_nomenclature: g.setNomenclature,
      set_swappable: g.setSwappable,
      attributes: (() => {
        try {
          return JSON.parse(g.attributes || '[]');
        } catch {
          return [];
        }
      })(),
      purchase_category: g.purchaseCategory,
      sale_category: g.saleCategory,
      tolerance: g.tolerance,
      items_count: g._count.items,
      created_at: g.createdAt,
    }));

    return NextResponse.json({ data });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const {
      name,
      code,
      description,
      profile,
      item_type,
      unit,
      site_id,
      mandatory_expiry,
      set_nomenclature,
      set_swappable,
      attributes,
      purchase_category,
      sale_category,
      tolerance,
    } = body;

    const fieldsErr: Record<string, string> = {};
    if (!name || !name.trim()) fieldsErr.name = 'Item Group Name is required';
    if (!code || !code.trim()) fieldsErr.code = 'Group Code is required';
    if (!site_id) fieldsErr.site_id = 'Site is required';

    if (Object.keys(fieldsErr).length > 0) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'One or more required fields are missing.',
            fields: fieldsErr,
          },
        },
        { status: 400 }
      );
    }

    const groupCode =
      code && code.trim()
        ? code.trim().toUpperCase()
        : `GRP-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    // Check duplicate code
    const existing = await prisma.itemGroup.findFirst({
      where: { code: groupCode, isDeleted: false },
    });

    if (existing) {
      return NextResponse.json(
        {
          error: {
            code: 'DUPLICATE',
            message: 'An item group with this code already exists.',
          },
        },
        { status: 409 }
      );
    }

    const group = await prisma.itemGroup.create({
      data: {
        code: groupCode,
        name: name.trim(),
        description: description?.trim() || null,
        profile: profile?.trim() || null,
        itemType: item_type || null,
        unit: unit?.trim() || null,
        siteId: site_id || null,
        mandatoryExpiry: Boolean(mandatory_expiry),
        setNomenclature: Boolean(set_nomenclature),
        setSwappable: Boolean(set_swappable),
        attributes: attributes ? JSON.stringify(attributes) : '[]',
        purchaseCategory: purchase_category?.trim() || null,
        saleCategory: sale_category?.trim() || null,
        tolerance: tolerance ? Number(tolerance) : 0,
      },
    });

    return NextResponse.json(group, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}


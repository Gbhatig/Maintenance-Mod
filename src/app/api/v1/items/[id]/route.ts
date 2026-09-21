import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const item = await prisma.item.findUnique({
      where: { id },
      include: { itemGroup: true, site: true },
    });

    if (!item || item.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Item not found' } },
        { status: 404 }
      );
    }

    return NextResponse.json({
      data: {
        ...item,
        attributes: item.attributes ? JSON.parse(item.attributes) : {},
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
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

    const updated = await prisma.item.update({
      where: { id },
      data: {
        itemCode: item_code ? item_code.trim().toUpperCase() : undefined,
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

    return NextResponse.json(updated);
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    await prisma.item.update({
      where: { id },
      data: { isDeleted: true },
    });

    return new NextResponse(null, { status: 204 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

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
        short_name: item.shortName,
        alt_uom: item.altUom,
        uom_conversion: item.uomConversion,
        uom_relation: item.uomRelation,
        hsn_sac_code: item.hsnSacCode,
        gst_rate: item.gstRate,
        inward_tolerance: item.inwardTolerance,
        linked_partners: item.linkedPartners,
        subcontracted: item.subcontracted,
        created_by: item.createdBy || 'Saurav Khari',
        updated_by: item.updatedBy || 'Saurav Khari',
        attributes: item.attributes ? (typeof item.attributes === 'string' ? JSON.parse(item.attributes) : item.attributes) : {},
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
      short_name,
      description,
      item_group_id,
      site_id,
      attributes = {},
      unit = 'Pcs',
      alt_uom,
      uom_conversion,
      uom_relation,
      item_type = 'RAW_MATERIAL',
      purchase_category,
      sale_category,
      inward_tolerance,
      hsn_sac_code,
      gst_rate,
      linked_partners,
      subcontracted,
      updated_by = 'Saurav Khari',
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

    const convVal = uom_conversion !== undefined && uom_conversion !== null ? parseFloat(uom_conversion) : undefined;
    const relVal = uom_relation !== undefined ? (uom_relation?.trim() || null) : (alt_uom?.trim() && convVal !== undefined ? `1 ${alt_uom.trim()} = ${convVal} ${unit}` : undefined);

    const updated = await prisma.item.update({
      where: { id },
      data: {
        itemCode: item_code ? item_code.trim().toUpperCase() : undefined,
        name: name.trim(),
        shortName: short_name?.trim() || null,
        description: description?.trim() || null,
        itemGroupId: item_group_id,
        siteId: site_id || null,
        attributes: typeof attributes === 'string' ? attributes : JSON.stringify(attributes),
        unit,
        altUom: alt_uom !== undefined ? (alt_uom?.trim() || null) : undefined,
        uomConversion: convVal,
        uomRelation: relVal,
        itemType: item_type,
        purchaseCategory: purchase_category?.trim() || null,
        saleCategory: sale_category?.trim() || null,
        inwardTolerance: inward_tolerance !== undefined && inward_tolerance !== null ? parseFloat(inward_tolerance) : 0,
        hsnSacCode: hsn_sac_code?.trim() || null,
        gstRate: gst_rate !== undefined && gst_rate !== null ? parseFloat(gst_rate) : 18,
        linkedPartners: linked_partners?.trim() || null,
        subcontracted: subcontracted !== undefined ? Boolean(subcontracted) : undefined,
        updatedBy: updated_by || 'Saurav Khari',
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

import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { actorName } from '@/lib/request-user';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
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
        expected_life_hours: item.expectedLifeHours,
        warning_threshold_pct: item.warningThresholdPct,
        early_failure_threshold_pct: item.earlyFailureThresholdPct,
        max_calendar_days: item.maxCalendarDays,
        created_by: item.createdBy || 'Admin',
        updated_by: item.updatedBy || 'Admin',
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
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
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
      expected_life_hours,
      warning_threshold_pct,
      early_failure_threshold_pct,
      max_calendar_days,
      updated_by,
    } = body;
    const actor = actorName(request, updated_by);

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
        expectedLifeHours: expected_life_hours !== undefined ? (expected_life_hours !== null && expected_life_hours !== '' ? parseFloat(expected_life_hours) : null) : undefined,
        warningThresholdPct: warning_threshold_pct !== undefined ? (warning_threshold_pct !== null && warning_threshold_pct !== '' ? parseFloat(warning_threshold_pct) : 80) : undefined,
        earlyFailureThresholdPct: early_failure_threshold_pct !== undefined ? (early_failure_threshold_pct !== null && early_failure_threshold_pct !== '' ? parseFloat(early_failure_threshold_pct) : 80) : undefined,
        maxCalendarDays: max_calendar_days !== undefined ? (max_calendar_days !== null && max_calendar_days !== '' ? parseInt(max_calendar_days) : null) : undefined,
        updatedBy: actor,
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
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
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

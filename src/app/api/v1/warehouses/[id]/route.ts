import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { formatWarehouse } from '@/lib/warehouse-helpers';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const w = await prisma.warehouse.findUnique({
      where: { id },
      include: { site: true },
    });

    if (!w || w.isDeleted) {
      return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Warehouse not found' } }, { status: 404 });
    }

    return NextResponse.json(formatWarehouse(w));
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
      name,
      code,
      type,
      org_role,
      is_stock_holding,
      linked_partners,
      mrn_to_issue,
      rack_tracking,
      costing_calculation,
      bundle_tracking,
      enable_rack_selection_inward,
      pre_approval_params,
      item_tags,
      machine_tags,
      common_prefix,
      nomenclature,
    } = body;

    const dataToUpdate: any = {};
    if (name !== undefined) dataToUpdate.name = name.trim();
    if (code !== undefined) dataToUpdate.code = code ? code.trim() : null;
    if (type !== undefined) dataToUpdate.type = type.trim();
    if (org_role !== undefined) {
      const normalizedOrgRole = ['HQ', 'CENTRAL', 'SUB_WAREHOUSE'].includes(org_role)
        ? org_role
        : 'SUB_WAREHOUSE';
      dataToUpdate.orgRole = normalizedOrgRole;
      dataToUpdate.isStockHolding =
        normalizedOrgRole === 'HQ'
          ? false
          : is_stock_holding !== undefined
            ? Boolean(is_stock_holding)
            : true;
    } else if (is_stock_holding !== undefined) {
      dataToUpdate.isStockHolding = Boolean(is_stock_holding);
    }
    if (linked_partners !== undefined) {
      dataToUpdate.linkedPartners = typeof linked_partners === 'object' ? JSON.stringify(linked_partners) : linked_partners || null;
    }
    if (mrn_to_issue !== undefined) dataToUpdate.mrnToIssue = Boolean(mrn_to_issue);
    if (rack_tracking !== undefined) dataToUpdate.rackTracking = Boolean(rack_tracking);
    if (costing_calculation !== undefined) dataToUpdate.costingCalculation = Boolean(costing_calculation);
    if (bundle_tracking !== undefined) dataToUpdate.bundleTracking = Boolean(bundle_tracking);
    if (enable_rack_selection_inward !== undefined) dataToUpdate.enableRackSelectionInward = Boolean(enable_rack_selection_inward);
    if (pre_approval_params !== undefined) {
      dataToUpdate.preApprovalParams = typeof pre_approval_params === 'object' ? JSON.stringify(pre_approval_params) : pre_approval_params || null;
    }
    if (item_tags !== undefined) {
      dataToUpdate.itemTags = typeof item_tags === 'object' ? JSON.stringify(item_tags) : item_tags || null;
    }
    if (machine_tags !== undefined) {
      dataToUpdate.machineTags = typeof machine_tags === 'object' ? JSON.stringify(machine_tags) : machine_tags || null;
    }
    if (common_prefix !== undefined) dataToUpdate.commonPrefix = common_prefix ? common_prefix.trim() : null;
    if (nomenclature !== undefined) {
      dataToUpdate.nomenclature = typeof nomenclature === 'object' ? JSON.stringify(nomenclature) : nomenclature || null;
    }

    const updated = await prisma.warehouse.update({
      where: { id },
      data: dataToUpdate,
      include: { site: true },
    });

    return NextResponse.json(formatWarehouse(updated));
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

    const warehouse = await prisma.warehouse.findUnique({
      where: { id },
      include: {
        liveInventories: {
          where: { currentStock: { gt: 0 } },
          select: { id: true, currentStock: true },
        },
      },
    });

    if (!warehouse || warehouse.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Warehouse not found' } },
        { status: 404 }
      );
    }

    if (warehouse.liveInventories && warehouse.liveInventories.length > 0) {
      const totalActiveUnits = warehouse.liveInventories.reduce((acc, cur) => acc + cur.currentStock, 0);
      return NextResponse.json(
        {
          error: {
            code: 'PRECONDITION_FAILED',
            message: `Cannot deactivate warehouse "${warehouse.name}". It contains ${totalActiveUnits} active units across ${warehouse.liveInventories.length} item line(s). Please transfer or liquidate all inventory before deactivation.`,
          },
        },
        { status: 400 }
      );
    }

    await prisma.warehouse.update({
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

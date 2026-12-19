import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/request-user';
import { prisma } from '@/lib/prisma';
import { formatWarehouse } from '@/lib/warehouse-helpers';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const w = await prisma.warehouse.findUnique({
      where: { id },
      include: { site: true },
    });

    if (!w || w.isDeleted) {
      return NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Warehouse not found' } }, { status: 404 });
    }

    return NextResponse.json(formatWarehouse(w));
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;
    const { id } = params;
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
      booked_quantity,
      reorder_level_threshold,
      maximum_capacity,
    } = body;

    const dataToUpdate: any = {};
    if (name !== undefined) dataToUpdate.name = name.trim();
    if (code !== undefined) dataToUpdate.code = code ? code.trim() : null;
    if (type !== undefined) dataToUpdate.type = type.trim();
    if (org_role !== undefined) {
      // The role always follows the warehouse's site type (see POST /warehouses); the sent value is ignored.
      const current = await prisma.warehouse.findUnique({ where: { id: params.id }, include: { site: true } });
      const expectedRole = (current?.site as any)?.siteType === 'CENTRAL' ? 'CENTRAL' : 'SUB_WAREHOUSE';
      const normalizedOrgRole = expectedRole;
      dataToUpdate.orgRole = normalizedOrgRole;
      dataToUpdate.isStockHolding = is_stock_holding !== undefined ? Boolean(is_stock_holding) : true;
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
    if (item_tags !== undefined || booked_quantity !== undefined || reorder_level_threshold !== undefined || maximum_capacity !== undefined) {
      const baseTags = typeof item_tags === 'object' && item_tags !== null ? { ...item_tags } : { approvedAcr: [], unapprovedAcr: [] };
      baseTags.stockDefaults = {
        ...(baseTags.stockDefaults || {}),
        ...(booked_quantity !== undefined ? { booked_quantity } : {}),
        ...(reorder_level_threshold !== undefined ? { reorder_level_threshold } : {}),
        ...(maximum_capacity !== undefined ? { maximum_capacity } : {}),
      };
      dataToUpdate.itemTags = JSON.stringify(baseTags);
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
    return apiErrorResponse(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;
    const { id } = params;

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
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

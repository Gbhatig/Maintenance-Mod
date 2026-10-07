import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { formatWarehouse } from '@/lib/warehouse-helpers';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');

    const where: any = { isDeleted: false };
    if (siteId && siteId !== 'ALL') where.siteId = siteId;

    const warehouses = await prisma.warehouse.findMany({
      where,
      include: { site: true },
      orderBy: { name: 'asc' },
    });

    const data = warehouses.map(formatWarehouse);

    return NextResponse.json({ data });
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
      site_id,
      name,
      code,
      type,
      linked_partners,
      mrn_to_issue = false,
      rack_tracking = false,
      costing_calculation = false,
      bundle_tracking = false,
      enable_rack_selection_inward = false,
      pre_approval_params,
      item_tags,
      machine_tags,
      common_prefix,
      nomenclature,
    } = body;

    if (!site_id || !name || !name.trim() || !code || !code.trim() || !type || !type.trim()) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'site_id, name, code, and type are required' } },
        { status: 400 }
      );
    }

    const warehouse = await prisma.warehouse.create({
      data: {
        siteId: site_id,
        name: name.trim(),
        code: code ? code.trim() : null,
        type,
        linkedPartners: typeof linked_partners === 'object' ? JSON.stringify(linked_partners) : linked_partners || null,
        mrnToIssue: Boolean(mrn_to_issue),
        rackTracking: Boolean(rack_tracking),
        costingCalculation: Boolean(costing_calculation),
        bundleTracking: Boolean(bundle_tracking),
        enableRackSelectionInward: Boolean(enable_rack_selection_inward),
        preApprovalParams: typeof pre_approval_params === 'object' ? JSON.stringify(pre_approval_params) : pre_approval_params || null,
        itemTags: typeof item_tags === 'object' ? JSON.stringify(item_tags) : item_tags || null,
        machineTags: typeof machine_tags === 'object' ? JSON.stringify(machine_tags) : machine_tags || null,
        commonPrefix: common_prefix ? common_prefix.trim() : null,
        nomenclature: typeof nomenclature === 'object' ? JSON.stringify(nomenclature) : nomenclature || null,
      },
      include: { site: true },
    });

    return NextResponse.json(formatWarehouse(warehouse), { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

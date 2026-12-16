import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/request-user';
import { prisma } from '@/lib/prisma';
import { formatWarehouse } from '@/lib/warehouse-helpers';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');

    const where: any = { isDeleted: false };
    if (siteId && siteId !== 'ALL') {
      const siteRows: Array<{ site_type: string }> = await prisma.$queryRaw`
        SELECT site_type FROM sites WHERE id = ${siteId} LIMIT 1
      `;
      if (siteRows[0]?.site_type === 'HQ') {
        const centralWhRows: Array<{ id: string }> = await prisma.$queryRaw`
          SELECT w.id
          FROM warehouses w
          LEFT JOIN sites s ON s.id = w.site_id
          WHERE w.is_deleted = false AND (w.org_role = 'CENTRAL' OR s.site_type = 'CENTRAL')
        `;
        where.id = { in: centralWhRows.length > 0 ? centralWhRows.map((r) => r.id) : ['__NONE__'] };
      } else {
        where.siteId = siteId;
      }
    }

    const warehouses = await prisma.warehouse.findMany({
      where,
      include: { site: true },
      orderBy: { name: 'asc' },
    });

    const data = warehouses.map(formatWarehouse);

    return NextResponse.json({ data });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;
    const body = await request.json();
    const {
      site_id,
      name,
      code,
      type,
      org_role,
      is_stock_holding = true,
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

    const parentSiteRows: Array<{ id: string; site_type: string }> = await prisma.$queryRaw`
      SELECT id, site_type FROM sites WHERE id = ${site_id} LIMIT 1
    `;
    const parentSite = parentSiteRows[0];
    if (parentSite?.site_type === 'HQ') {
      return NextResponse.json(
        {
          error: {
            code: 'HQ_NO_WAREHOUSE',
            message: 'HQ is a non-stock-holding headquarters and cannot have a physical warehouse.',
          },
        },
        { status: 403 }
      );
    }

    const defaultOrgRole = parentSite?.site_type === 'CENTRAL' ? 'CENTRAL' : 'SUB_WAREHOUSE';
    // A warehouse's role follows its site: only a CENTRAL site holds the Central Warehouse,
    // and HQ holds no warehouse. A client-sent org_role cannot promote a sub-site warehouse.
    void org_role; // ignored on purpose: the role is derived from the site type
    const normalizedOrgRole = defaultOrgRole;
    const effectiveStockHolding = Boolean(is_stock_holding);

    const warehouse = await prisma.warehouse.create({
      data: {
        siteId: site_id,
        name: name.trim(),
        code: code ? code.trim() : null,
        type,
        orgRole: normalizedOrgRole,
        isStockHolding: effectiveStockHolding,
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
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

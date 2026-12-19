import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCallerSites } from '@/lib/caller-sites';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');
    const callerSites = await getCallerSites(request, prisma);

    let scopedSiteIds: string[] | null = null;
    if (callerSites.kind === 'user') {
      const allowedIds = callerSites.sites.map((s) => s.id);
      if (siteId && siteId !== 'ALL' && allowedIds.includes(siteId)) {
        scopedSiteIds = [siteId];
      } else {
        scopedSiteIds = allowedIds.length > 0 ? allowedIds : ['__no_assigned_site__'];
      }
    } else if (siteId && siteId !== 'ALL') {
      scopedSiteIds = [siteId];
    }

    const isSiteScoped = scopedSiteIds !== null;
    const siteFilter = scopedSiteIds ? { in: scopedSiteIds } : undefined;

    const poWhere: any = { isDeleted: false, ...(siteFilter ? { siteId: siteFilter } : {}) };
    const empWhere: any = { isDeleted: false, ...(siteFilter ? { sites: { some: { siteId: siteFilter } } } : {}) };
    const machineWhere: any = { isDeleted: false, ...(siteFilter ? { siteId: siteFilter } : {}) };
    const itemWhere: any = { isDeleted: false, ...(siteFilter ? { siteId: siteFilter } : {}) };
    const vendorWhere: any = { isDeleted: false, ...(siteFilter ? { siteId: siteFilter } : {}) };
    const invWhere: any = siteFilter ? { warehouse: { siteId: siteFilter } } : {};
    const txWhere: any = siteFilter ? { OR: [{ destWarehouse: { siteId: siteFilter } }, { srcWarehouse: { siteId: siteFilter } }] } : {};
    const indentWhere: any = { isDeleted: false, ...(siteFilter ? { siteId: siteFilter } : {}) };

    // ── KPI counts ──────────────────────────────────────────────
    const [
      totalSites,
      totalEmployees,
      totalMachines,
      totalItems,
      totalVendors,
      totalInventoryRecords,
    ] = await Promise.all([
      scopedSiteIds ? scopedSiteIds.filter((id) => id !== '__no_assigned_site__').length : prisma.site.count({ where: { isDeleted: false } }),
      prisma.employee.count({ where: empWhere }),
      prisma.machine.count({ where: machineWhere }),
      prisma.item.count({ where: itemWhere }),
      prisma.vendor.count({ where: vendorWhere }),
      prisma.liveInventory.count({ where: invWhere }),
    ]);

    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    // Run independent aggregations & lookups in parallel
    const [
      poStatusRaw,
      recentPOs,
      txDirRaw,
      txStatusRaw,
      invByWarehouse,
      invByStageRaw,
      vendorByStateRaw,
      machineBySiteRaw,
      empByDeptRaw,
      empByStatusRaw,
      indentStatusRaw,
      recentActivity,
    ] = await Promise.all([
      prisma.purchaseOrder.groupBy({ by: ['status'], _count: { _all: true }, where: poWhere }),
      prisma.purchaseOrder.findMany({
        where: { ...poWhere, issueDate: { gte: sixMonthsAgo } },
        select: { issueDate: true, poTotal: true },
        orderBy: { issueDate: 'asc' },
      }),
      prisma.inventoryTransaction.groupBy({
        by: ['direction'],
        _count: { _all: true },
        where: isSiteScoped ? txWhere : undefined,
      }),
      prisma.inventoryTransaction.groupBy({
        by: ['status'],
        _count: { _all: true },
        where: isSiteScoped ? txWhere : undefined,
      }),
      prisma.liveInventory.groupBy({
        by: ['warehouseId'],
        _count: { _all: true },
        _sum: { currentStock: true },
        where: invWhere,
      }),
      prisma.liveInventory.groupBy({
        by: ['stage'],
        _count: { _all: true },
        _sum: { currentStock: true },
        where: invWhere,
      }),
      prisma.vendor.groupBy({ by: ['state'], _count: { _all: true }, where: vendorWhere }),
      prisma.machine.groupBy({ by: ['siteId'], _count: { _all: true }, where: machineWhere }),
      prisma.employee.groupBy({ by: ['departmentId'], _count: { _all: true }, where: empWhere }),
      prisma.employee.groupBy({ by: ['status'], _count: { _all: true }, where: empWhere }),
      prisma.purchaseIndent.groupBy({ by: ['status'], _count: { _all: true }, where: indentWhere }),
      prisma.purchaseOrder.findMany({
        take: 6,
        orderBy: { createdAt: 'desc' },
        where: poWhere,
        select: {
          poNumber: true, status: true, poTotal: true, createdAt: true,
          vendor: { select: { name: true } },
        },
      }),
    ]);

    const whIds = invByWarehouse.map((r) => r.warehouseId);
    const siteIds = machineBySiteRaw.map((r) => r.siteId);
    const deptIds = empByDeptRaw.map((r) => r.departmentId);

    const [warehouses, machineSites, departments] = await Promise.all([
      whIds.length > 0 ? prisma.warehouse.findMany({ where: { id: { in: whIds } }, select: { id: true, name: true } }) : [],
      siteIds.length > 0 ? prisma.site.findMany({ where: { id: { in: siteIds } }, select: { id: true, name: true } }) : [],
      deptIds.length > 0 ? prisma.department.findMany({ where: { id: { in: deptIds } }, select: { id: true, name: true } }) : [],
    ]);

    const poStatus = poStatusRaw.map((r) => ({ name: r.status, value: r._count._all }));

    const monthMap: Record<string, { orders: number; value: number }> = {};
    recentPOs.forEach((po) => {
      const key = po.issueDate.toLocaleString('en-IN', { month: 'short', year: '2-digit' });
      if (!monthMap[key]) monthMap[key] = { orders: 0, value: 0 };
      monthMap[key].orders += 1;
      monthMap[key].value += Number(po.poTotal ?? 0);
    });
    const poTrend = Object.entries(monthMap).map(([month, d]) => ({
      month, orders: d.orders, value: Math.round(d.value / 1000),
    }));

    const txTypes = txDirRaw.map((r) => ({ name: r.direction, count: r._count._all }));
    const txStatus = txStatusRaw.map((r) => ({ name: r.status, count: r._count._all }));

    const whMap: Record<string, string> = {};
    warehouses.forEach((w) => { whMap[w.id] = w.name; });
    const inventoryBySite = invByWarehouse.map((r) => ({
      site: whMap[r.warehouseId] ?? 'Unknown',
      items: r._count._all,
      qty: Math.round(Number(r._sum.currentStock ?? 0)),
    }));

    const inventoryByStage = invByStageRaw.map((r) => ({
      stage: r.stage, items: r._count._all,
      qty: Math.round(Number(r._sum.currentStock ?? 0)),
    }));

    const vendorByState = vendorByStateRaw
      .filter((r) => r.state)
      .map((r) => ({ state: r.state ?? 'Unknown', count: r._count._all }))
      .slice(0, 8);

    const siteNameMap: Record<string, string> = {};
    machineSites.forEach((s) => { siteNameMap[s.id] = s.name; });
    const machineStatus = machineBySiteRaw.map((r) => ({
      name: siteNameMap[r.siteId] ?? 'Unknown', value: r._count._all,
    }));

    const deptMap: Record<string, string> = {};
    departments.forEach((d) => { deptMap[d.id] = d.name; });
    const empByDept = empByDeptRaw
      .map((r) => ({ dept: (deptMap[r.departmentId] ?? 'Unknown').slice(0, 16), count: r._count._all }))
      .slice(0, 8);

    const empStatus = empByStatusRaw.map((r) => ({ name: r.status, value: r._count._all }));
    const indentStatus = indentStatusRaw.map((r) => ({ name: r.status, value: r._count._all }));

    return NextResponse.json({
      kpis: { totalSites, totalEmployees, totalMachines, totalItems, totalVendors, totalInventoryRecords },
      poStatus, poTrend, txTypes, txStatus,
      inventoryBySite, inventoryByStage,
      vendorByState, machineStatus,
      empByDept, empStatus,
      indentStatus, recentActivity,
    });
  } catch (err) {
    console.error('Dashboard API error:', err);
    return NextResponse.json({ error: 'Failed to load dashboard data', detail: String(err) }, { status: 500 });
  }
}

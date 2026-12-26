import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const vendorId = searchParams.get('vendor_id');
    const siteId = searchParams.get('site_id');
    const yearParam = searchParams.get('year');
    const targetYear = yearParam ? parseInt(yearParam, 10) : new Date().getFullYear();

    const startOfYear = new Date(targetYear, 0, 1);
    const endOfYear = new Date(targetYear, 11, 31, 23, 59, 59);

    const poWhere: any = {
      isDeleted: false,
      issueDate: { gte: startOfYear, lte: endOfYear },
      status: { notIn: ['CANCELLED', 'DRAFT'] },
    };

    if (vendorId && vendorId !== 'ALL') {
      poWhere.vendorId = vendorId;
    }
    if (siteId && siteId !== 'ALL') {
      poWhere.siteId = siteId;
    }

    const pos = await prisma.purchaseOrder.findMany({
      where: poWhere,
      include: {
        vendor: { select: { id: true, name: true, code: true, gstin: true, paymentTerms: true } },
        site: { select: { id: true, name: true, code: true } },
      },
      orderBy: { issueDate: 'asc' },
    });

    // Month breakdown (Jan - Dec)
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyAggregates: Record<number, {
      monthIndex: number;
      monthName: string;
      poCount: number;
      baseValue: number;
      taxValue: number;
      totalBilled: number;
      vendors: Set<string>;
    }> = {};

    for (let m = 0; m < 12; m++) {
      monthlyAggregates[m] = {
        monthIndex: m + 1,
        monthName: `${monthNames[m]} ${targetYear}`,
        poCount: 0,
        baseValue: 0,
        taxValue: 0,
        totalBilled: 0,
        vendors: new Set(),
      };
    }

    const vendorMap: Record<string, {
      vendorId: string;
      vendorName: string;
      vendorCode: string;
      gstin: string;
      totalInvoices: number;
      totalBaseAmount: number;
      totalTaxAmount: number;
      netBillingAmount: number;
    }> = {};

    let grandBaseTotal = 0;
    let grandTaxTotal = 0;
    let grandBilledTotal = 0;

    for (const po of pos) {
      const monthIdx = new Date(po.issueDate).getMonth();
      const baseVal = Number(po.itemValue) || 0;
      const taxVal = Number(po.taxValue) || 0;
      const totalVal = Number(po.poTotal) || (baseVal + taxVal);

      grandBaseTotal += baseVal;
      grandTaxTotal += taxVal;
      grandBilledTotal += totalVal;

      if (monthlyAggregates[monthIdx]) {
        monthlyAggregates[monthIdx].poCount += 1;
        monthlyAggregates[monthIdx].baseValue += baseVal;
        monthlyAggregates[monthIdx].taxValue += taxVal;
        monthlyAggregates[monthIdx].totalBilled += totalVal;
        monthlyAggregates[monthIdx].vendors.add(po.vendor.name);
      }

      const vId = po.vendor.id;
      if (!vendorMap[vId]) {
        vendorMap[vId] = {
          vendorId: po.vendor.id,
          vendorName: po.vendor.name,
          vendorCode: po.vendor.code,
          gstin: po.vendor.gstin || 'N/A',
          totalInvoices: 0,
          totalBaseAmount: 0,
          totalTaxAmount: 0,
          netBillingAmount: 0,
        };
      }
      vendorMap[vId].totalInvoices += 1;
      vendorMap[vId].totalBaseAmount += baseVal;
      vendorMap[vId].totalTaxAmount += taxVal;
      vendorMap[vId].netBillingAmount += totalVal;
    }

    const formattedMonths = Object.values(monthlyAggregates).map((m) => ({
      monthIndex: m.monthIndex,
      monthName: m.monthName,
      poCount: m.poCount,
      vendorCount: m.vendors.size,
      baseValue: Math.round(m.baseValue * 100) / 100,
      taxValue: Math.round(m.taxValue * 100) / 100,
      totalBilled: Math.round(m.totalBilled * 100) / 100,
    }));

    const formattedVendors = Object.values(vendorMap).map((v) => ({
      ...v,
      totalBaseAmount: Math.round(v.totalBaseAmount * 100) / 100,
      totalTaxAmount: Math.round(v.totalTaxAmount * 100) / 100,
      netBillingAmount: Math.round(v.netBillingAmount * 100) / 100,
    })).sort((a, b) => b.netBillingAmount - a.netBillingAmount);

    return NextResponse.json({
      summary: {
        year: targetYear,
        totalInvoices: pos.length,
        totalVendors: formattedVendors.length,
        grandBaseTotal: Math.round(grandBaseTotal * 100) / 100,
        grandTaxTotal: Math.round(grandTaxTotal * 100) / 100,
        grandBilledTotal: Math.round(grandBilledTotal * 100) / 100,
      },
      monthlyBreakdown: formattedMonths,
      vendorBreakdown: formattedVendors,
    });
  } catch (error: any) {
    console.error('Error in GET /api/v1/reports/monthly-bills:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

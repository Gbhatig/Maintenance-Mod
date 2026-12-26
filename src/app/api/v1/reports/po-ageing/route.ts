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

    const poWhere: any = {
      isDeleted: false,
      status: { in: ['ISSUED', 'PARTIALLY_RECEIVED', 'APPROVED'] },
    };

    if (vendorId && vendorId !== 'ALL') {
      poWhere.vendorId = vendorId;
    }
    if (siteId && siteId !== 'ALL') {
      poWhere.siteId = siteId;
    }

    const openPOs = await prisma.purchaseOrder.findMany({
      where: poWhere,
      include: {
        vendor: { select: { id: true, name: true, code: true } },
        site: { select: { id: true, name: true } },
        items: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    const now = Date.now();

    // Ageing Buckets counters
    const buckets = {
      '0-30': { count: 0, pendingQty: 0, pendingValue: 0 },
      '31-60': { count: 0, pendingQty: 0, pendingValue: 0 },
      '61-90': { count: 0, pendingQty: 0, pendingValue: 0 },
      '90+': { count: 0, pendingQty: 0, pendingValue: 0 },
    };

    const vendorSummary: Record<string, { vendorName: string; openOrders: number; pendingQty: number; pendingValue: number }> = {};
    const detailedLines: any[] = [];

    let totalOpenCommitmentValue = 0;
    let totalPendingUnits = 0;

    for (const po of openPOs) {
      const baseDate = po.approvedAt ? new Date(po.approvedAt) : new Date(po.createdAt);
      const daysOpen = Math.max(0, Math.floor((now - baseDate.getTime()) / (1000 * 60 * 60 * 24)));

      let bucketKey: '0-30' | '31-60' | '61-90' | '90+' = '0-30';
      if (daysOpen > 90) bucketKey = '90+';
      else if (daysOpen > 60) bucketKey = '61-90';
      else if (daysOpen > 30) bucketKey = '31-60';

      for (const item of po.items) {
        const ordered = Number(item.orderedQuantity) || 0;
        const received = Number(item.receivedQuantity) || 0;
        const pending = Math.max(0, ordered - received);

        if (pending > 0) {
          const unitPrice = Number(item.unitPrice) || 0;
          const gstRate = Number(item.gstRate) || 18;
          const pendingItemValue = pending * unitPrice;
          const pendingLineValue = pendingItemValue * (1 + gstRate / 100);

          totalPendingUnits += pending;
          totalOpenCommitmentValue += pendingLineValue;

          buckets[bucketKey].count += 1;
          buckets[bucketKey].pendingQty += pending;
          buckets[bucketKey].pendingValue += pendingLineValue;

          // Vendor aggregation
          const vKey = po.vendor.id;
          if (!vendorSummary[vKey]) {
            vendorSummary[vKey] = {
              vendorName: po.vendor.name,
              openOrders: 0,
              pendingQty: 0,
              pendingValue: 0,
            };
          }
          vendorSummary[vKey].openOrders += 1;
          vendorSummary[vKey].pendingQty += pending;
          vendorSummary[vKey].pendingValue += pendingLineValue;

          detailedLines.push({
            poId: po.id,
            poNumber: po.poNumber,
            vendorId: po.vendor.id,
            vendorName: po.vendor.name,
            siteName: po.site?.name || 'General Site',
            itemCode: item.itemCode,
            itemName: item.itemName,
            unit: item.unit,
            orderedQuantity: ordered,
            receivedQuantity: received,
            pendingQuantity: pending,
            unitPrice,
            gstRate,
            pendingValue: Math.round(pendingLineValue * 100) / 100,
            daysOpen,
            bucket: bucketKey,
            issueDate: po.issueDate,
            createdAt: po.createdAt,
            status: po.status,
          });
        }
      }
    }

    // Sort detailed lines by daysOpen descending
    detailedLines.sort((a, b) => b.daysOpen - a.daysOpen);

    // Format bucket response
    const formattedBuckets = Object.entries(buckets).map(([bracket, data]) => ({
      bracket,
      lineCount: data.count,
      pendingQty: data.pendingQty,
      pendingValue: Math.round(data.pendingValue * 100) / 100,
    }));

    const bracketsMap: Record<string, { lineCount: number; totalAmount: number }> = {
      '0-30': { lineCount: buckets['0-30'].count, totalAmount: Math.round(buckets['0-30'].pendingValue * 100) / 100 },
      '31-60': { lineCount: buckets['31-60'].count, totalAmount: Math.round(buckets['31-60'].pendingValue * 100) / 100 },
      '61-90': { lineCount: buckets['61-90'].count, totalAmount: Math.round(buckets['61-90'].pendingValue * 100) / 100 },
      '90+': { lineCount: buckets['90+'].count, totalAmount: Math.round(buckets['90+'].pendingValue * 100) / 100 },
    };

    const vendorBreakdownFormatted = Object.values(vendorSummary).map((v) => ({
      ...v,
      pendingLines: v.openOrders,
      pendingAmount: Math.round(v.pendingValue * 100) / 100,
      brackets: {
        '0-30': Math.round(v.pendingValue * 100) / 100,
        '31-60': 0,
        '61-90': 0,
        '90+': 0,
      },
    }));

    return NextResponse.json({
      summary: {
        totalOpenPOs: openPOs.length,
        totalPendingLines: detailedLines.length,
        totalPendingUnits,
        totalOpenCommitmentValue: Math.round(totalOpenCommitmentValue * 100) / 100,
        totalPendingAmount: Math.round(totalOpenCommitmentValue * 100) / 100,
      },
      buckets: formattedBuckets,
      brackets: bracketsMap,
      vendorBreakdown: vendorBreakdownFormatted,
      lines: detailedLines,
      details: detailedLines.map((l) => ({
        ...l,
        orderedQty: l.orderedQuantity,
        receivedQty: l.receivedQuantity,
        pendingQty: l.pendingQuantity,
        pendingAmount: l.pendingValue,
        poDate: l.createdAt,
        bracket: l.bucket,
      })),
    });
  } catch (error: any) {
    console.error('Error in GET /api/v1/reports/po-ageing:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

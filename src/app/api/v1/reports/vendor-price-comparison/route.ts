import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const itemCode = searchParams.get('item_code');
    const itemGroupId = searchParams.get('item_group_id');
    const q = searchParams.get('q');

    // Fetch PO lines across vendors
    const whereCondition: any = {
      purchaseOrder: { isDeleted: false },
    };

    if (itemCode) {
      whereCondition.itemCode = itemCode;
    }

    if (q) {
      whereCondition.OR = [
        { itemCode: { contains: q } },
        { itemName: { contains: q } },
      ];
    }

    const poLines = await prisma.purchaseOrderItem.findMany({
      where: whereCondition,
      include: {
        purchaseOrder: {
          select: {
            id: true,
            poNumber: true,
            issueDate: true,
            currency: true,
            vendor: { select: { id: true, name: true, code: true, paymentTerms: true } },
          },
        },
        item: {
          select: {
            id: true,
            itemCode: true,
            name: true,
            unit: true,
            itemGroupId: true,
            itemGroup: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    // Group quotes by Item Code
    const itemsMap: Record<string, {
      itemCode: string;
      itemName: string;
      unit: string;
      groupName: string;
      vendorQuotes: Array<{
        vendorId: string;
        vendorName: string;
        vendorCode: string;
        poNumber: string;
        poDate: string;
        currency: string;
        unitPrice: number;
        gstRate: number;
        taxInclusivePrice: number;
        paymentTerms: string;
        isLowest: boolean;
        variancePct: number;
      }>;
      lowestPrice: number;
      highestPrice: number;
      averagePrice: number;
      potentialSavingsPct: number;
    }> = {};

    for (const line of poLines) {
      const code = line.itemCode;
      if (!itemsMap[code]) {
        itemsMap[code] = {
          itemCode: line.itemCode,
          itemName: line.itemName,
          unit: line.unit,
          groupName: line.item?.itemGroup?.name || 'General Spares',
          vendorQuotes: [],
          lowestPrice: Infinity,
          highestPrice: -Infinity,
          averagePrice: 0,
          potentialSavingsPct: 0,
        };
      }

      const unitPrice = Number(line.unitPrice) || 0;
      const gstRate = Number(line.gstRate) || 18;
      const taxInclusivePrice = Math.round(unitPrice * (1 + gstRate / 100) * 100) / 100;

      // Avoid duplicate vendor quotes from same PO
      const exists = itemsMap[code].vendorQuotes.some(
        (v) => v.vendorId === line.purchaseOrder.vendor.id && v.poNumber === line.purchaseOrder.poNumber
      );

      if (!exists) {
        itemsMap[code].vendorQuotes.push({
          vendorId: line.purchaseOrder.vendor.id,
          vendorName: line.purchaseOrder.vendor.name,
          vendorCode: line.purchaseOrder.vendor.code,
          poNumber: line.purchaseOrder.poNumber,
          poDate: line.purchaseOrder.issueDate.toISOString(),
          currency: line.purchaseOrder.currency || 'INR',
          unitPrice,
          gstRate,
          taxInclusivePrice,
          paymentTerms: line.purchaseOrder.vendor.paymentTerms || 'Net 30 Days',
          isLowest: false,
          variancePct: 0,
        });

        if (unitPrice < itemsMap[code].lowestPrice) itemsMap[code].lowestPrice = unitPrice;
        if (unitPrice > itemsMap[code].highestPrice) itemsMap[code].highestPrice = unitPrice;
      }
    }

    // Calculate metrics and mark lowest quote
    const comparisonResults = Object.values(itemsMap).map((entry) => {
      const quotes = entry.vendorQuotes;
      if (quotes.length > 0) {
        const sum = quotes.reduce((acc, q) => acc + q.unitPrice, 0);
        entry.averagePrice = Math.round((sum / quotes.length) * 100) / 100;

        quotes.forEach((q) => {
          q.isLowest = q.unitPrice === entry.lowestPrice;
          q.variancePct = entry.lowestPrice > 0
            ? Math.round(((q.unitPrice - entry.lowestPrice) / entry.lowestPrice) * 1000) / 10
            : 0;
        });

        entry.potentialSavingsPct = entry.highestPrice > 0
          ? Math.round(((entry.highestPrice - entry.lowestPrice) / entry.highestPrice) * 1000) / 10
          : 0;
      }
      return entry;
    });

    return NextResponse.json({
      totalComparedItems: comparisonResults.length,
      items: comparisonResults,
    });
  } catch (error: any) {
    console.error('Error in GET /api/v1/reports/vendor-price-comparison:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { createQualityInspection } from '@/lib/quality-inspection-service';
import { StockError } from '@/lib/stock-service';

export const dynamic = 'force-dynamic';

/** GET /api/v1/quality-inspections */
export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');
    const warehouseId = searchParams.get('warehouse_id');
    const status = searchParams.get('status');

    const where: any = { isDeleted: false };
    if (siteId && siteId !== 'ALL') where.siteId = siteId;
    if (warehouseId && warehouseId !== 'ALL') where.warehouseId = warehouseId;
    if (status && status !== 'ALL') where.status = status;

    const rows = await prisma.qualityInspection.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });

    return NextResponse.json({ data: rows });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

/** POST /api/v1/quality-inspections — place received goods into quarantine */
export async function POST(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const { site_id, warehouse_id, po_id, grn_id, item_id, received_qty, batch_no, serial_no, expiry_date, notes } =
      body || {};

    if (!warehouse_id || !item_id || !received_qty) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'warehouse_id, item_id, and received_qty are required' } },
        { status: 400 }
      );
    }

    const inspection = await prisma.$transaction((tx) =>
      createQualityInspection(tx, {
        siteId: site_id || null,
        warehouseId: warehouse_id,
        poId: po_id || null,
        grnId: grn_id || null,
        itemId: item_id,
        receivedQty: Number(received_qty),
        batchNo: batch_no || null,
        serialNo: serial_no || null,
        expiryDate: expiry_date ? new Date(expiry_date) : null,
        notes: notes || null,
      })
    );

    return NextResponse.json({ success: true, data: inspection }, { status: 201 });
  } catch (error: any) {
    if (error instanceof StockError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { reconcileStock } from '@/lib/stock-service';

export const dynamic = 'force-dynamic';

/** GET /api/v1/stock/reconcile?warehouse_id=... */
export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const warehouseId = new URL(request.url).searchParams.get('warehouse_id') || undefined;
    const result = await reconcileStock(prisma, { warehouseId });
    return NextResponse.json({ data: result });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

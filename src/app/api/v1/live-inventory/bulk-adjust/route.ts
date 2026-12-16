import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { lockInventoryRow, recordLedger, round4, retryOnConflict } from '@/lib/stock-service';
import { actorName, requireRole } from '@/lib/request-user';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/live-inventory/bulk-adjust
 * Body: { warehouse_id, stage, rows: [{ item_code, current_stock }], reason? }
 */
export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['admin', 'manager', 'storekeeper']);
    if (denied) return denied;

    const body = await request.json();
    const { warehouse_id, stage = 'RM', rows = [], reason } = body || {};

    if (!warehouse_id || !stage || !Array.isArray(rows) || rows.length === 0) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'warehouse_id, stage, and non-empty rows are required' } },
        { status: 400 }
      );
    }

    const wh = await prisma.warehouse.findUnique({
      where: { id: warehouse_id },
      select: { id: true, orgRole: true, isStockHolding: true },
    });
    if (!wh) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Target warehouse not found' } },
        { status: 404 }
      );
    }
    if (wh.orgRole === 'HQ' || wh.isStockHolding === false) {
      return NextResponse.json(
        { error: { code: 'FORBIDDEN_WAREHOUSE', message: 'HQ cannot hold or adjust physical stock' } },
        { status: 403 }
      );
    }

    const allItems = await prisma.item.findMany({
      where: { isDeleted: false },
      select: { id: true, itemCode: true },
    });
    const codeMap = new Map(allItems.map((i) => [i.itemCode.trim().toLowerCase(), i.id]));

    const validUpdates: Array<{ itemId: string; itemCode: string; qty: number }> = [];
    const skipped: Array<{ item_code: string; reason: string }> = [];

    for (const r of rows) {
      const code = String(r.item_code || '').trim();
      const qty = Number(r.current_stock);
      if (!code) continue;
      const itemId = codeMap.get(code.toLowerCase());
      if (!itemId) {
        skipped.push({ item_code: code, reason: 'Item code not found in catalog' });
        continue;
      }
      if (!Number.isFinite(qty) || qty < 0) {
        skipped.push({ item_code: code, reason: 'Invalid or negative stock quantity' });
        continue;
      }
      validUpdates.push({ itemId, itemCode: code, qty: round4(qty) });
    }

    if (validUpdates.length === 0) {
      return NextResponse.json(
        { error: { code: 'NO_VALID_ROWS', message: 'No valid matching items found in CSV', details: skipped } },
        { status: 400 }
      );
    }

    const actor = actorName(request);
    const updatedCount = await retryOnConflict(() => prisma.$transaction(async (tx) => {
      let count = 0;
      for (const u of validUpdates) {
        const key = { itemId: u.itemId, warehouseId: warehouse_id, stage };
        await lockInventoryRow(tx, key);
        const before = await tx.liveInventory.findUnique({
          where: { itemId_warehouseId_stage: key },
        });
        const saved = await tx.liveInventory.upsert({
          where: { itemId_warehouseId_stage: key },
          update: {
            currentStock: u.qty,
            onHand: u.qty,
          },
          create: {
            itemId: u.itemId,
            warehouseId: warehouse_id,
            stage,
            currentStock: u.qty,
            onHand: u.qty,
            booked: 0,
            subconQty: 0,
          },
        });
        const delta = round4(saved.currentStock - (before?.currentStock ?? 0));
        if (delta !== 0) {
          await recordLedger(tx, {
            ...key,
            movementType: 'MANUAL_EDIT',
            qtyChange: delta,
            balanceAfter: saved.currentStock,
            refType: 'LIVE_INVENTORY',
            refId: saved.id,
            reason: reason || 'Bulk CSV adjustment via Live Inventory',
            actor,
          });
        }
        count++;
      }
      return count;
    }));

    return NextResponse.json({
      success: true,
      updatedCount,
      skipped,
      message: `Updated stock for ${updatedCount} item(s)${skipped.length ? ` (${skipped.length} skipped)` : ''}.`,
    });
  } catch (error: any) {
    console.error('Error in POST /api/v1/live-inventory/bulk-adjust:', error);
    return apiErrorResponse(error);
  }
}

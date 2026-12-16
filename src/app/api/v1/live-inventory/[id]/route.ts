import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { recordLedger, round4, retryOnConflict } from '@/lib/stock-service';
import { actorName, requireRole } from '@/lib/request-user';

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['admin', 'manager', 'storekeeper']);
    if (denied) return denied;

    const { id } = params;
    const body = await request.json();
    const {
      current_stock,
      booked,
      on_hand,
      subcon_qty,
      reorder_level,
      max_level,
      stage,
      reason,
    } = body;

    const data: any = {};
    if (current_stock !== undefined) data.currentStock = Number(current_stock);
    if (booked !== undefined) data.booked = Number(booked);
    if (on_hand !== undefined) data.onHand = Number(on_hand);
    if (subcon_qty !== undefined) data.subconQty = Number(subcon_qty);
    if (reorder_level !== undefined) data.reorderLevel = Number(reorder_level);
    if (max_level !== undefined) data.maxLevel = Number(max_level);
    if (stage !== undefined) data.stage = stage;

    // Same update as before, plus a ledger row when the stock quantity changes.
    const updated = await retryOnConflict(() => prisma.$transaction(async (tx) => {
      const before = await tx.liveInventory.findUnique({ where: { id } });
      if (!before) {
        throw Object.assign(new Error('Inventory record not found'), { code: 'P2025' });
      }

      const saved = await tx.liveInventory.update({
        where: { id },
        data,
        include: {
          item: true,
          warehouse: true,
        },
      });

      const delta = round4(saved.currentStock - before.currentStock);
      if (delta !== 0) {
        await recordLedger(tx, {
          itemId: saved.itemId,
          warehouseId: saved.warehouseId,
          stage: saved.stage,
          movementType: 'MANUAL_EDIT',
          qtyChange: delta,
          balanceAfter: saved.currentStock,
          refType: 'LIVE_INVENTORY',
          refId: saved.id,
          reason: reason || 'Manual edit via Live Inventory',
          actor: actorName(request),
        });
      }
      return saved;
    }));

    return NextResponse.json({ data: updated, success: true });
  } catch (error: any) {
    console.error('Error in PUT /api/v1/live-inventory/[id]:', error);
    return apiErrorResponse(error);
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['admin', 'manager']);
    if (denied) return denied;

    const { id } = params;
    await retryOnConflict(() => prisma.$transaction(async (tx) => {
      const existing = await tx.liveInventory.findUnique({ where: { id } });
      if (existing && existing.currentStock !== 0) {
        await recordLedger(tx, {
          itemId: existing.itemId,
          warehouseId: existing.warehouseId,
          stage: existing.stage,
          movementType: 'MANUAL_EDIT',
          qtyChange: round4(-existing.currentStock),
          balanceAfter: 0,
          refType: 'LIVE_INVENTORY',
          refId: existing.id,
          reason: 'Inventory record removed',
          actor: actorName(request),
        });
      }
      await tx.liveInventory.delete({ where: { id } });
    }));
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error in DELETE /api/v1/live-inventory/[id]:', error);
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

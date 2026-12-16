import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { honorReservations, postMovement, round4, stageForItemType, retryOnConflict } from '@/lib/stock-service';
import { actorName, assertRoutePermission, requireRole, resolvePermissionContext } from '@/lib/request-user';
import { errorResponse, HttpError } from '@/lib/route-helpers';

/**
 * POST /api/v1/cutting-plans/[id]/consume
 * Body: { warehouse_id, consumed?, waste?, reusable_offcut? }
 *
 * Takes the stock used by an OPEN or APPROVED cutting plan out of the warehouse and
 * puts any reusable offcut back as stock of the same item. The plan becomes CONSUMED.
 *   consumed         total material taken from stock (defaults to the plan's consumed, else stock_needed)
 *   reusable_offcut  part of that returned to stock (defaults to the plan's value)
 *   waste            scrap, recorded on the plan only (it is part of consumed, not extra)
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper', 'Operator']);
    if (denied) return denied;

    const { id } = params;
    const body = await request.json().catch(() => ({}));
    const { warehouse_id } = body;

    if (!warehouse_id) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'warehouse_id is required (where the stock is cut from)');
    }

    const result = await retryOnConflict(() => prisma.$transaction(async (tx) => {
      const plan = await tx.cuttingPlan.findUnique({ where: { id }, include: { stockItem: true } });
      if (!plan) throw new HttpError(404, 'NOT_FOUND', 'Cutting plan not found');
      if (plan.status !== 'OPEN' && plan.status !== 'APPROVED') {
        throw new HttpError(409, 'INVALID_STATE', `Only an OPEN or APPROVED plan can be consumed (this one is ${plan.status})`);
      }

      const consumed = round4(body.consumed !== undefined ? Number(body.consumed) : plan.consumed > 0 ? plan.consumed : plan.stockNeeded);
      const offcut = round4(body.reusable_offcut !== undefined ? Number(body.reusable_offcut) : plan.reusableOffcut);
      const waste = round4(body.waste !== undefined ? Number(body.waste) : plan.waste);

      if (!Number.isFinite(consumed) || consumed <= 0) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'consumed must be above 0');
      }
      if (!Number.isFinite(offcut) || offcut < 0 || offcut > consumed) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'reusable_offcut must be between 0 and consumed');
      }
      if (!Number.isFinite(waste) || waste < 0 || waste > consumed) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'waste must be between 0 and consumed');
      }

      const warehouse = await tx.warehouse.findFirst({ where: { id: warehouse_id, isDeleted: false } });
      if (!warehouse) throw new HttpError(404, 'NOT_FOUND', 'Warehouse not found');

      await assertRoutePermission(request, tx, {
        siteId: warehouse.siteId,
        moduleKey: 'CUTTING_PLANS',
        capability: 'canExecuteCuttingPlan',
      });
      const stockPermCtx = resolvePermissionContext(request, {
        siteId: warehouse.siteId,
        moduleKey: 'INVENTORY_LIVE',
        capability: 'canPostStockMovement',
      });

      const claim = await tx.cuttingPlan.updateMany({
        where: { id, status: { in: ['OPEN', 'APPROVED'] } },
        data: { status: 'CONSUMED', consumed, waste, reusableOffcut: offcut },
      });
      if (claim.count !== 1) {
        throw new HttpError(409, 'INVALID_STATE', 'Cutting plan was consumed or changed by someone else');
      }

      const stage = stageForItemType(plan.stockItem.itemType);
      const actor = actorName(request);

      await postMovement(tx, {
        itemId: plan.stockItemId,
        warehouseId: warehouse_id,
        stage,
        qtyChange: -consumed,
        movementType: 'CUTTING_CONSUME',
        refType: 'CUTTING_PLAN',
        refId: plan.id,
        refNo: plan.planNo,
        reason: plan.salesOrder ? `Cutting for ${plan.salesOrder}` : 'Cutting plan consumed',
        actor,
        respectReservations: honorReservations() ? {} : undefined,
        permissionContext: stockPermCtx,
      });

      if (offcut > 0) {
        await postMovement(tx, {
          itemId: plan.stockItemId,
          warehouseId: warehouse_id,
          stage,
          qtyChange: offcut,
          movementType: 'CUTTING_OFFCUT',
          refType: 'CUTTING_PLAN',
          refId: plan.id,
          refNo: plan.planNo,
          reason: 'Reusable offcut returned to stock',
          actor,
          permissionContext: stockPermCtx,
        });
      }

      return tx.cuttingPlan.findUniqueOrThrow({ where: { id }, include: { stockItem: true } });
    }, { timeout: 15000, maxWait: 10000 }));

    return NextResponse.json({
      success: true,
      data: result,
      message: `Cutting plan ${result.planNo} consumed and stock updated`,
    });
  } catch (error: any) {
    return errorResponse(error, 'POST /api/v1/cutting-plans/[id]/consume');
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

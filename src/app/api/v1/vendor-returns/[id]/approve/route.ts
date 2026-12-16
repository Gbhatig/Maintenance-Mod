import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { honorReservations, postMovement, stageForItemType, retryOnConflict } from '@/lib/stock-service';
import { actorName, assertRoutePermission, requireRole, resolvePermissionContext } from '@/lib/request-user';
import { errorResponse, HttpError } from '@/lib/route-helpers';

const VALID_STAGES = ['RM', 'WIP', 'FG', 'REJECTED'];

/**
 * POST /api/v1/vendor-returns/[id]/approve
 * Body: { warehouse_id, stage? }
 * Approves a DRAFT return note and takes the returned quantity out of stock in
 * the given warehouse (stage defaults from the item type; use "REJECTED" for goods
 * that failed inspection). All in one transaction.
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper']);
    if (denied) return denied;

    const { id } = params;
    const body = await request.json().catch(() => ({}));
    const { warehouse_id, stage: requestedStage, approved_by } = body;

    if (!warehouse_id) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'warehouse_id is required (the warehouse the goods leave from)');
    }
    if (requestedStage !== undefined && !VALID_STAGES.includes(requestedStage)) {
      throw new HttpError(400, 'VALIDATION_ERROR', `stage must be one of ${VALID_STAGES.join(', ')}`);
    }

    const result = await retryOnConflict(() => prisma.$transaction(async (tx) => {
      const note = await tx.vendorReturn.findUnique({ where: { id }, include: { item: true } });
      if (!note) throw new HttpError(404, 'NOT_FOUND', 'Return note not found');
      if (note.status !== 'DRAFT') {
        throw new HttpError(409, 'INVALID_STATE', `Return note is already ${note.status}`);
      }
      if (!note.itemId || !(note.qty > 0)) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Return note needs an item and a quantity above 0');
      }

      const warehouse = await tx.warehouse.findFirst({ where: { id: warehouse_id, isDeleted: false } });
      if (!warehouse) throw new HttpError(404, 'NOT_FOUND', 'Warehouse not found');

      await assertRoutePermission(request, tx, {
        siteId: warehouse.siteId,
        moduleKey: 'CUTTING_PLANS',
        capability: 'canProcessVendorReturn',
      });
      const stockPermCtx = resolvePermissionContext(request, {
        siteId: warehouse.siteId,
        moduleKey: 'INVENTORY_LIVE',
        capability: 'canPostStockMovement',
      });

      const actor = actorName(request, approved_by);

      // Claim the approval so two clicks cannot both take the stock out.
      const claim = await tx.vendorReturn.updateMany({
        where: { id, status: 'DRAFT' },
        data: { status: 'APPROVED', approvedBy: actor },
      });
      if (claim.count !== 1) {
        throw new HttpError(409, 'INVALID_STATE', 'Return note was approved or changed by someone else');
      }

      const stage = requestedStage || stageForItemType(note.item?.itemType);
      await postMovement(tx, {
        itemId: note.itemId,
        warehouseId: warehouse_id,
        stage,
        qtyChange: -note.qty,
        movementType: 'VENDOR_RETURN',
        refType: 'VENDOR_RETURN',
        refId: note.id,
        refNo: note.returnNoteNo,
        reason: `Returned to ${note.vendorName}`,
        actor,
        respectReservations: honorReservations() ? {} : undefined,
        permissionContext: stockPermCtx,
      });

      return tx.vendorReturn.findUniqueOrThrow({ where: { id }, include: { item: true } });
    }, { timeout: 15000, maxWait: 10000 }));

    return NextResponse.json({
      success: true,
      data: result,
      message: `Return note ${result.returnNoteNo} approved and stock updated`,
    });
  } catch (error: any) {
    return errorResponse(error, 'POST /api/v1/vendor-returns/[id]/approve');
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

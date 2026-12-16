import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { claimPosting, honorReservations, postMovement, round4, retryOnConflict } from '@/lib/stock-service';
import { actorName, assertRoutePermission, requireRole, resolvePermissionContext } from '@/lib/request-user';
import { errorResponse, HttpError } from '@/lib/route-helpers';

const VALID_STAGES = ['RM', 'WIP', 'FG', 'REJECTED'];

/**
 * POST /api/v1/material-conversions/[id]/post
 * Body: { to_stage, from_stage? = 'RM', warehouse_id?, output_item_id?, output_qty? }
 *
 * Moves the recorded quantity through a process: it leaves `from_stage` and arrives
 * in `to_stage` of the same warehouse. The warehouse defaults to the machine's
 * warehouse. If the process makes a different item (for example a cut piece from
 * a bar), pass output_item_id and output_qty; otherwise the same item and quantity arrive.
 * A conversion can be posted once.
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper', 'Operator']);
    if (denied) return denied;

    const { id } = params;
    const body = await request.json().catch(() => ({}));
    const { to_stage, from_stage = 'RM', warehouse_id, output_item_id } = body;

    if (!to_stage || !VALID_STAGES.includes(to_stage)) {
      throw new HttpError(400, 'VALIDATION_ERROR', `to_stage is required and must be one of ${VALID_STAGES.join(', ')}`);
    }
    if (!VALID_STAGES.includes(from_stage)) {
      throw new HttpError(400, 'VALIDATION_ERROR', `from_stage must be one of ${VALID_STAGES.join(', ')}`);
    }

    const result = await retryOnConflict(() => prisma.$transaction(async (tx) => {
      const conversion = await tx.materialConversion.findUnique({
        where: { id },
        include: { machine: true },
      });
      if (!conversion) throw new HttpError(404, 'NOT_FOUND', 'Material conversion not found');
      if (!(conversion.qty > 0)) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Conversion quantity must be above 0');
      }

      const warehouseId = warehouse_id || conversion.machine?.warehouseId;
      if (!warehouseId) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'warehouse_id is required (this conversion has no machine warehouse to default to)');
      }
      const warehouse = await tx.warehouse.findFirst({ where: { id: warehouseId, isDeleted: false } });
      if (!warehouse) throw new HttpError(404, 'NOT_FOUND', 'Warehouse not found');

      await assertRoutePermission(request, tx, {
        siteId: warehouse.siteId,
        moduleKey: 'CUTTING_PLANS',
        capability: 'canRunMaterialConversion',
      });
      const stockPermCtx = resolvePermissionContext(request, {
        siteId: warehouse.siteId,
        moduleKey: 'INVENTORY_LIVE',
        capability: 'canPostStockMovement',
      });

      const outputItemId = output_item_id || conversion.itemId;
      const outputQty = body.output_qty !== undefined ? Number(body.output_qty) : conversion.qty;
      if (!Number.isFinite(outputQty) || outputQty <= 0) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'output_qty must be above 0');
      }
      if (outputItemId === conversion.itemId && from_stage === to_stage && round4(outputQty) === round4(conversion.qty)) {
        throw new HttpError(400, 'VALIDATION_ERROR', 'Nothing to convert: the item, stage and quantity are the same');
      }
      if (outputItemId !== conversion.itemId) {
        const outputItem = await tx.item.findFirst({ where: { id: outputItemId, isDeleted: false } });
        if (!outputItem) throw new HttpError(404, 'NOT_FOUND', 'Output item not found');
      }

      await claimPosting(tx, 'MATERIAL_CONVERSION', id);

      const actor = actorName(request);
      const reason = `${conversion.process}: ${from_stage} -> ${to_stage}`;

      await postMovement(tx, {
        itemId: conversion.itemId,
        warehouseId,
        stage: from_stage,
        qtyChange: -conversion.qty,
        movementType: 'CONVERSION_OUT',
        refType: 'MATERIAL_CONVERSION',
        refId: id,
        refNo: conversion.process,
        reason,
        actor,
        respectReservations: honorReservations() ? {} : undefined,
        permissionContext: stockPermCtx,
      });
      await postMovement(tx, {
        itemId: outputItemId,
        warehouseId,
        stage: to_stage,
        qtyChange: outputQty,
        movementType: 'CONVERSION_IN',
        refType: 'MATERIAL_CONVERSION',
        refId: id,
        refNo: conversion.process,
        reason,
        actor,
        permissionContext: stockPermCtx,
      });

      return { conversion, warehouseId, outputItemId, outputQty };
    }, { timeout: 15000, maxWait: 10000 }));

    return NextResponse.json({
      success: true,
      data: {
        id: result.conversion.id,
        process: result.conversion.process,
        warehouse_id: result.warehouseId,
        from_stage,
        to_stage,
        input_item_id: result.conversion.itemId,
        input_qty: result.conversion.qty,
        output_item_id: result.outputItemId,
        output_qty: result.outputQty,
      },
    });
  } catch (error: any) {
    return errorResponse(error, 'POST /api/v1/material-conversions/[id]/post');
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

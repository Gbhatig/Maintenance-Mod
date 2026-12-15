import {
  claimPosting,
  documentNumber,
  postMovement,
  round4,
  stageForItemType,
  StockError,
  type Tx,
} from './stock-service';
import { emitNotification } from './notification-service';

export interface CreateInspectionInput {
  siteId?: string | null;
  warehouseId: string;
  poId?: string | null;
  grnId?: string | null;
  itemId: string;
  receivedQty: number;
  batchNo?: string | null;
  serialNo?: string | null;
  expiryDate?: Date | null;
  notes?: string | null;
}

/**
 * Place newly received goods into Quarantine (awaiting quality inspection) so
 * they are excluded from usable Available stock until inspected.
 */
export async function createQualityInspection(tx: Tx, input: CreateInspectionInput) {
  const received = round4(input.receivedQty);
  if (!Number.isFinite(received) || received <= 0) {
    throw new StockError('INVALID_QUANTITY', 'Received quantity must be greater than zero');
  }

  const whClient = (tx as any).warehouse;
  if (whClient?.findUnique) {
    const wh = await whClient.findUnique({
      where: { id: input.warehouseId },
      select: { id: true, orgRole: true, isStockHolding: true },
    });
    if (wh && (wh.orgRole === 'HQ' || wh.isStockHolding === false)) {
      throw new StockError('FORBIDDEN_WAREHOUSE', 'HQ cannot receive or inspect physical stock', 403);
    }
    if (wh && whClient.count) {
      const centralCount = await whClient.count({ where: { orgRole: 'CENTRAL', isDeleted: false } });
      if (centralCount > 0 && wh.orgRole !== 'CENTRAL') {
        throw new StockError(
          'CENTRAL_RECEIPT_ONLY',
          'All vendor receipts and quality inspections must be recorded at the Central Warehouse',
          403
        );
      }
    }
  }

  const item = await tx.item.findUnique({
    where: { id: input.itemId },
    select: { id: true, itemType: true, name: true },
  });
  if (!item) {
    throw new StockError('ITEM_NOT_FOUND', 'Item not found', 404);
  }

  const stage = stageForItemType(item.itemType);
  const where = {
    itemId_warehouseId_stage: {
      itemId: input.itemId,
      warehouseId: input.warehouseId,
      stage,
    },
  };

  await tx.liveInventory.upsert({
    where,
    update: { quarantineQty: { increment: received } },
    create: {
      itemId: input.itemId,
      warehouseId: input.warehouseId,
      stage,
      currentStock: 0,
      onHand: 0,
      booked: 0,
      quarantineQty: received,
      damagedQty: 0,
      subconQty: 0,
    },
  });

  const inspection = await tx.qualityInspection.create({
    data: {
      inspectionNo: documentNumber('QC'),
      siteId: input.siteId ?? null,
      warehouseId: input.warehouseId,
      poId: input.poId ?? null,
      grnId: input.grnId ?? null,
      itemId: input.itemId,
      receivedQty: received,
      quarantineQty: received,
      batchNo: input.batchNo ?? null,
      serialNo: input.serialNo ?? null,
      expiryDate: input.expiryDate ?? null,
      status: 'PENDING_INSPECTION',
      notes: input.notes ?? null,
    },
  });

  await emitNotification(tx, {
    siteId: input.siteId ?? null,
    type: 'GRN_INSPECTION_PENDING',
    severity: 'INFO',
    title: `Quality Inspection Pending: ${inspection.inspectionNo}`,
    message: `${received} units of ${item.name} placed in quarantine awaiting inspection.`,
    docType: 'QUALITY_INSPECTION',
    docId: inspection.id,
    targetRole: 'Central Storekeeper',
  });

  return inspection;
}

export interface CompleteInspectionInput {
  inspectionId: string;
  acceptedQty: number;
  rejectedQty?: number;
  damagedQty?: number;
  actor: string;
  notes?: string | null;
}

/**
 * Complete a pending Quality Inspection:
 * - acceptedQty + rejectedQty + damagedQty must equal quarantineQty.
 * - acceptedQty is released from quarantineQty into usable on-hand stock via postMovement().
 * - damagedQty moves from quarantineQty to damagedQty (excluded from usable stock).
 * - rejectedQty is removed from quarantineQty (excluded from usable stock).
 */
export async function completeQualityInspection(tx: Tx, input: CompleteInspectionInput) {
  const insp = await tx.qualityInspection.findUnique({ where: { id: input.inspectionId } });
  if (!insp) {
    throw new StockError('NOT_FOUND', 'Quality inspection record not found', 404);
  }
  if (insp.status === 'ACCEPTED' || insp.status === 'REJECTED') {
    throw new StockError('ALREADY_COMPLETED', 'Quality inspection has already been completed', 409);
  }

  const accepted = round4(input.acceptedQty || 0);
  const rejected = round4(input.rejectedQty || 0);
  const damaged = round4(input.damagedQty || 0);

  if (accepted < 0 || rejected < 0 || damaged < 0) {
    throw new StockError('INVALID_QUANTITY', 'Inspection quantities cannot be negative');
  }

  const totalDisposition = round4(accepted + rejected + damaged);
  if (Math.abs(totalDisposition - round4(insp.quarantineQty)) > 0.0001) {
    throw new StockError(
      'QUANTITY_MISMATCH',
      `Accepted (${accepted}) + Rejected (${rejected}) + Damaged (${damaged}) must equal quarantine quantity (${insp.quarantineQty})`
    );
  }

  await claimPosting(tx, 'QUALITY_INSPECTION', insp.id);

  const item = await tx.item.findUnique({
    where: { id: insp.itemId },
    select: { id: true, itemType: true, name: true },
  });
  const stage = stageForItemType(item?.itemType);

  await tx.liveInventory.updateMany({
    where: {
      itemId: insp.itemId,
      warehouseId: insp.warehouseId,
      stage,
      quarantineQty: { gte: totalDisposition },
    },
    data: {
      quarantineQty: { decrement: totalDisposition },
      damagedQty: { increment: damaged },
    },
  });

  if (accepted > 0) {
    await postMovement(tx, {
      itemId: insp.itemId,
      warehouseId: insp.warehouseId,
      stage,
      qtyChange: accepted,
      movementType: 'INSPECTION_RELEASE',
      refType: 'QUALITY_INSPECTION',
      refId: insp.id,
      refNo: insp.inspectionNo,
      actor: input.actor,
      reason: input.notes || `Released ${accepted} accepted units from QC`,
    });
  }

  const nextStatus =
    accepted === 0
      ? 'REJECTED'
      : rejected > 0 || damaged > 0
        ? 'PARTIALLY_ACCEPTED'
        : 'ACCEPTED';

  const updated = await tx.qualityInspection.update({
    where: { id: insp.id },
    data: {
      acceptedQty: accepted,
      rejectedQty: rejected,
      damagedQty: damaged,
      quarantineQty: 0,
      status: nextStatus,
      inspectedBy: input.actor,
      inspectedAt: new Date(),
      notes: input.notes ?? insp.notes,
    },
  });

  if (rejected > 0 || damaged > 0) {
    await emitNotification(tx, {
      siteId: insp.siteId ?? null,
      type: 'QC_REJECTION',
      severity: 'WARNING',
      title: `QC Discrepancy on ${insp.inspectionNo}`,
      message: `Accepted: ${accepted}, Rejected: ${rejected}, Damaged: ${damaged} for ${item?.name || insp.itemId}.`,
      docType: 'QUALITY_INSPECTION',
      docId: insp.id,
      targetRole: 'Central Manager',
    });
  }

  return updated;
}

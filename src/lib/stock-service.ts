/**
 * Stock service: the single place that changes live_inventory quantities and
 * records them in the stock ledger.
 *
 * Every function takes a Prisma transaction client (`tx`) so callers can run
 * several movements plus their own writes in ONE database transaction:
 *
 *   await prisma.$transaction(async (tx) => {
 *     await postMovement(tx, { ... });
 *   });
 *
 * This file deliberately imports nothing from '@/lib/prisma' so it can be
 * unit-tested with a fake `tx`.
 */
import type { Prisma } from '@prisma/client';
import { assertPermission } from './employee-provisioning-service';
import type { ErpModuleKey } from './iam-constants';

export type Tx = Prisma.TransactionClient;

export type MovementType =
  | 'GRN'
  | 'MRN'
  | 'TRANSFER_IN'
  | 'TRANSFER_OUT'
  | 'ADJUSTMENT'
  | 'MANUAL_EDIT'
  | 'VENDOR_RETURN'
  | 'CONVERSION_OUT'
  | 'CONVERSION_IN'
  | 'CUTTING_CONSUME'
  | 'CUTTING_OFFCUT';

export type RefType =
  | 'INVENTORY_TRANSACTION'
  | 'STOCK_TRANSFER'
  | 'STOCK_ADJUSTMENT'
  | 'LIVE_INVENTORY'
  | 'VENDOR_RETURN'
  | 'MATERIAL_CONVERSION'
  | 'CUTTING_PLAN';

/**
 * When STOCK_HONOR_RESERVATIONS=true, stock that is reserved (live_inventory.booked)
 * cannot be removed by anyone else, and outward dispatches that carry a sales order
 * consume the reservations made for that sales order. Off by default so existing
 * behaviour does not change until you opt in.
 */
export function honorReservations(): boolean {
  return process.env.STOCK_HONOR_RESERVATIONS === 'true';
}

/** Defaults the existing approve route used when it created a stock row. */
export const DEFAULT_REORDER_LEVEL = 50;
export const DEFAULT_MAX_LEVEL = 1000;

export class StockError extends Error {
  code: string;
  status: number;
  details?: Record<string, unknown>;

  constructor(code: string, message: string, status = 400, details?: Record<string, unknown>) {
    super(message);
    this.name = 'StockError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/** Same rule the approve route always used: manufactured goods are FG, everything else RM. */
export function stageForItemType(itemType?: string | null): string {
  return itemType === 'MANUFACTURED' ? 'FG' : 'RM';
}

/** Quantities are stored as Float today; keep 4 decimals so ledger rows stay clean. */
export function round4(n: number): number {
  return Math.round((Number(n) + Number.EPSILON) * 10000) / 10000;
}

export interface LedgerEntryInput {
  itemId: string;
  warehouseId: string;
  stage: string;
  movementType: MovementType;
  qtyChange: number; // signed
  balanceAfter: number;
  refType?: RefType | null;
  refId?: string | null;
  refNo?: string | null;
  reason?: string | null;
  actor?: string | null;
}

/** Write one ledger row. Use directly only when the caller already updated live_inventory itself. */
export async function recordLedger(tx: Tx, e: LedgerEntryInput) {
  return tx.stockLedger.create({
    data: {
      itemId: e.itemId,
      warehouseId: e.warehouseId,
      stage: e.stage,
      movementType: e.movementType,
      qtyChange: round4(e.qtyChange),
      balanceAfter: round4(e.balanceAfter),
      refType: e.refType ?? null,
      refId: e.refId ?? null,
      refNo: e.refNo ?? null,
      reason: e.reason ?? null,
      actor: e.actor ?? null,
    },
  });
}

export interface MovementInput {
  itemId: string;
  warehouseId: string;
  stage: string;
  /** Signed: positive adds stock, negative removes it. */
  qtyChange: number;
  movementType: MovementType;
  refType?: RefType | null;
  refId?: string | null;
  refNo?: string | null;
  reason?: string | null;
  actor?: string | null;
  /**
   * Only for removals. Also require that the stock is not reserved for someone
   * else: (current_stock - booked + coveredQty) must cover the quantity.
   * coveredQty is the part of the removal that is covered by the caller's own reservations.
   */
  respectReservations?: { coveredQty?: number };
  /** Optional IAM responsibility context; when present enforces canPostStockMovement. */
  permissionContext?: {
    employeeUserId: string;
    siteId: string;
    moduleKey?: ErpModuleKey;
  };
}

/**
 * Change stock for one item/warehouse/stage and write the ledger row.
 *
 * Removing stock is a single guarded UPDATE (`current_stock >= qty`), so two
 * concurrent requests cannot both succeed against the same stock. If the guard
 * fails the whole surrounding transaction should be rolled back by throwing.
 */
export async function postMovement(tx: Tx, m: MovementInput) {
  if (m.permissionContext) {
    await assertPermission(tx, {
      employeeUserId: m.permissionContext.employeeUserId,
      siteId: m.permissionContext.siteId,
      moduleKey: m.permissionContext.moduleKey || 'INVENTORY_LIVE',
      capability: 'canPostStockMovement',
    });
  }

  const qty = round4(m.qtyChange);
  if (!Number.isFinite(qty) || qty === 0) {
    throw new StockError('INVALID_QUANTITY', 'Quantity change must be a non-zero number');
  }

  const where = {
    itemId_warehouseId_stage: {
      itemId: m.itemId,
      warehouseId: m.warehouseId,
      stage: m.stage,
    },
  };

  let row;
  if (qty > 0) {
    row = await tx.liveInventory.upsert({
      where,
      update: {
        currentStock: { increment: qty },
        onHand: { increment: qty },
      },
      create: {
        itemId: m.itemId,
        warehouseId: m.warehouseId,
        stage: m.stage,
        currentStock: qty,
        onHand: qty,
        booked: 0,
        subconQty: 0,
        reorderLevel: DEFAULT_REORDER_LEVEL,
        maxLevel: DEFAULT_MAX_LEVEL,
      },
    });
  } else {
    const need = -qty;

    if (m.respectReservations) {
      // The reserved quantity lives in a different column, so the check is done
      // under a row lock; the guarded UPDATE below still protects current_stock.
      await lockInventoryRow(tx, m);
      const current = await tx.liveInventory.findUnique({ where });
      const stock = current?.currentStock ?? 0;
      const reserved = current?.booked ?? 0;
      const available = round4(Math.max(0, stock - reserved));
      const covered = round4(m.respectReservations.coveredQty ?? 0);
      if (available + covered < need) {
        throw new StockError(
          'INSUFFICIENT_STOCK',
          `Insufficient unreserved stock (Available: ${available}, Reserved: ${reserved}, Requested: ${need})`,
          400,
          { available, requested: need, reserved }
        );
      }
    }

    const result = await tx.liveInventory.updateMany({
      where: {
        itemId: m.itemId,
        warehouseId: m.warehouseId,
        stage: m.stage,
        currentStock: { gte: need },
      },
      data: {
        currentStock: { decrement: need },
        onHand: { decrement: need },
      },
    });

    if (result.count !== 1) {
      const current = await tx.liveInventory.findUnique({ where });
      const available = current?.currentStock ?? 0;
      throw new StockError(
        'INSUFFICIENT_STOCK',
        `Insufficient stock (Available: ${available}, Requested: ${need})`,
        400,
        { available, requested: need }
      );
    }

    row = await tx.liveInventory.findUnique({ where });
    if (!row) {
      throw new StockError('NOT_FOUND', 'Inventory record disappeared during update', 409);
    }

    // The old approve route clamped on_hand at 0; keep that instead of going negative.
    if (row.onHand < 0) {
      row = await tx.liveInventory.update({ where, data: { onHand: 0 } });
    }
  }

  const ledger = await recordLedger(tx, {
    itemId: m.itemId,
    warehouseId: m.warehouseId,
    stage: m.stage,
    movementType: m.movementType,
    qtyChange: qty,
    balanceAfter: row.currentStock,
    refType: m.refType,
    refId: m.refId,
    refNo: m.refNo,
    reason: m.reason,
    actor: m.actor,
  });

  return { inventory: row, ledger };
}

/**
 * Lock the live_inventory row (if any) for the rest of the transaction.
 * Needed when a caller reads the current balance and then writes based on it
 * (for example "set stock to 120"). MySQL only; the app uses MySQL.
 */
export async function lockInventoryRow(
  tx: Tx,
  key: { itemId: string; warehouseId: string; stage: string }
) {
  await tx.$queryRaw`
    SELECT id FROM live_inventory
    WHERE item_id = ${key.itemId} AND warehouse_id = ${key.warehouseId} AND stage = ${key.stage}
    FOR UPDATE
  `;
}

/** Human-readable document number, e.g. ADJ-20261015-K3F9. Pair with a unique column and retry. */
export function documentNumber(prefix: string, now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase().padEnd(4, '0');
  return `${prefix}-${y}${m}${d}-${rand}`;
}

/** Re-run `fn` when it fails on a unique-constraint clash (Prisma P2002), e.g. a duplicate document number. */
export async function retryOnUnique<T>(fn: () => Promise<T>, attempts = 4): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err: any) {
      if (err?.code === 'P2002') {
        lastError = err;
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

/**
 * Record that a document's stock effect has been posted. A second attempt for the
 * same document hits the unique key and is refused, even if two requests race.
 */
export async function claimPosting(tx: Tx, refType: string, refId: string) {
  try {
    await tx.stockPosting.create({ data: { refType, refId } });
  } catch (err: any) {
    if (err?.code === 'P2002') {
      throw new StockError('ALREADY_POSTED', 'Stock for this document has already been posted', 409);
    }
    throw err;
  }
}

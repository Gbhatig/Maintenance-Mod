/**
 * Stock reservations. A reservation sets stock aside; the outstanding reserved
 * quantity is mirrored into live_inventory.booked so "available" can be
 * calculated as current_stock - booked.
 *
 * All functions take a transaction client, like stock-service.ts.
 */
import { lockInventoryRow, round4, StockError, type Tx } from './stock-service';

export interface ReservationKey {
  itemId: string;
  warehouseId: string;
  stage: string;
}

/** Add to (or subtract from) booked, never letting it go below zero. */
async function changeBooked(tx: Tx, inventoryId: string, delta: number) {
  const row = await tx.liveInventory.update({
    where: { id: inventoryId },
    data: { booked: { increment: round4(delta) } },
  });
  if (row.booked < 0) {
    await tx.liveInventory.update({ where: { id: inventoryId }, data: { booked: 0 } });
  }
}

export async function reserveStock(
  tx: Tx,
  input: ReservationKey & {
    qty: number;
    reservationNo: string;
    reference?: string | null;
    reason?: string | null;
    actor?: string | null;
  }
) {
  const qty = round4(input.qty);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new StockError('INVALID_QUANTITY', 'Reserved quantity must be greater than 0');
  }

  const key = { itemId: input.itemId, warehouseId: input.warehouseId, stage: input.stage };
  await lockInventoryRow(tx, key);
  const row = await tx.liveInventory.findUnique({ where: { itemId_warehouseId_stage: key } });

  const stock = row?.currentStock ?? 0;
  const booked = row?.booked ?? 0;
  const available = round4(Math.max(0, stock - booked));
  if (!row || available < qty) {
    throw new StockError(
      'INSUFFICIENT_AVAILABLE',
      `Not enough unreserved stock to reserve (Available: ${available}, Requested: ${qty})`,
      400,
      { available, requested: qty }
    );
  }

  await changeBooked(tx, row.id, qty);

  return tx.stockReservation.create({
    data: {
      reservationNo: input.reservationNo,
      ...key,
      qty,
      qtyConsumed: 0,
      reference: input.reference ?? null,
      reason: input.reason ?? null,
      status: 'ACTIVE',
      actor: input.actor ?? null,
    },
  });
}

/** Give the remaining reserved quantity back to available stock. */
export async function releaseReservation(tx: Tx, id: string) {
  const claim = await tx.stockReservation.updateMany({
    where: { id, status: 'ACTIVE' },
    data: { status: 'RELEASED' },
  });
  if (claim.count !== 1) {
    const existing = await tx.stockReservation.findUnique({ where: { id } });
    if (!existing) throw new StockError('NOT_FOUND', 'Reservation not found', 404);
    throw new StockError('INVALID_STATE', `Reservation is already ${existing.status}`, 409);
  }

  const reservation = await tx.stockReservation.findUniqueOrThrow({ where: { id } });
  const outstanding = round4(Number(reservation.qty) - Number(reservation.qtyConsumed));
  const key = {
    itemId: reservation.itemId,
    warehouseId: reservation.warehouseId,
    stage: reservation.stage,
  };
  const row = await tx.liveInventory.findUnique({ where: { itemId_warehouseId_stage: key } });
  if (row && outstanding > 0) await changeBooked(tx, row.id, -outstanding);
  return reservation;
}

async function activeReservations(tx: Tx, key: ReservationKey, reference: string) {
  return tx.stockReservation.findMany({
    where: { ...key, reference, status: 'ACTIVE' },
    orderBy: { createdAt: 'asc' },
  });
}

/** How much of `upTo` is covered by active reservations made for this reference (e.g. a sales order). */
export async function outstandingReserved(
  tx: Tx,
  key: ReservationKey,
  reference: string,
  upTo: number
): Promise<number> {
  const rows = await activeReservations(tx, key, reference);
  let covered = 0;
  for (const r of rows) {
    covered += Number(r.qty) - Number(r.qtyConsumed);
    if (covered >= upTo) return round4(upTo);
  }
  return round4(covered);
}

/** Use up reservations made for this reference, oldest first. Returns the quantity consumed. */
export async function consumeReservations(
  tx: Tx,
  key: ReservationKey,
  reference: string,
  qty: number
): Promise<number> {
  const rows = await activeReservations(tx, key, reference);
  let remaining = round4(qty);
  let consumed = 0;

  for (const r of rows) {
    if (remaining <= 0) break;
    const outstanding = round4(Number(r.qty) - Number(r.qtyConsumed));
    const take = round4(Math.min(outstanding, remaining));
    if (take <= 0) continue;

    const newConsumed = round4(Number(r.qtyConsumed) + take);
    await tx.stockReservation.update({
      where: { id: r.id },
      data: {
        qtyConsumed: newConsumed,
        status: newConsumed >= Number(r.qty) ? 'CONSUMED' : 'ACTIVE',
      },
    });
    remaining = round4(remaining - take);
    consumed = round4(consumed + take);
  }

  if (consumed > 0) {
    const row = await tx.liveInventory.findUnique({ where: { itemId_warehouseId_stage: key } });
    if (row) await changeBooked(tx, row.id, -consumed);
  }
  return consumed;
}

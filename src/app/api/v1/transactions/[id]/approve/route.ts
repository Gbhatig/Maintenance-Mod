import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { honorReservations, postMovement, stageForItemType, StockError, retryOnConflict } from '@/lib/stock-service';
import { consumeReservations, outstandingReserved } from '@/lib/reservation-service';
import { actorName, requireRole, resolvePermissionContext } from '@/lib/request-user';
import { PermissionError } from '@/lib/employee-provisioning-service';
import { extractRequestGroupNo } from '@/lib/transaction-groups';
import { formatIqcRejectionSummary } from '@/lib/rejection-reasons';

/** Thrown inside the transaction to roll it back and answer with a specific HTTP response. */
class ApprovalError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown) {
    super('approval rejected');
    this.status = status;
    this.body = body;
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper']);
    if (denied) return denied;

    const { id } = params;
    const actor = actorName(request);

    // Stock change, ledger row and status change all happen in ONE transaction:
    // either everything is saved or nothing is.
    const { txn, updatedTxn } = await retryOnConflict(() => prisma.$transaction(async (tx) => {
      const found = await tx.inventoryTransaction.findUnique({
        where: { id },
        include: { item: true },
      });

      if (!found) {
        throw new ApprovalError(404, { error: { message: 'Transaction not found' } });
      }
      if (found.status === 'APPROVED') {
        throw new ApprovalError(400, { error: { message: 'Transaction is already approved' } });
      }
      if (found.status === 'IQC_PENDING') {
        throw new ApprovalError(400, {
          error: { message: 'IQC inspection must be completed before approving this transaction' },
        });
      }
      if (found.status === 'WITHDRAWN') {
        throw new ApprovalError(400, {
          error: { message: 'Transaction was withdrawn and cannot be approved' },
        });
      }

      // A site's receipt of a Central dispatch can only be accepted after Central has
      // approved the dispatch (that is when the stock actually leaves Central).
      // Otherwise the site would gain stock that Central never gave up.
      if (found.direction === 'INWARD' && found.mrnType === 'CENTRAL_TRANSFER' && found.salesOrder) {
        const dispatches = await tx.inventoryTransaction.findMany({
          where: {
            direction: 'OUTWARD',
            grnNo: found.salesOrder,
            ...(found.srcWarehouseId ? { srcWarehouseId: found.srcWarehouseId } : {}),
            ...(found.itemId ? { itemId: found.itemId } : {}),
          },
          select: { status: true, qty: true },
        });
        if (dispatches.length === 0 || dispatches.some((d) => d.status !== 'APPROVED')) {
          throw new ApprovalError(400, {
            error: {
              code: 'DISPATCH_NOT_APPROVED',
              message: `Central has not approved dispatch ${found.salesOrder} yet, so this receipt cannot be accepted.`,
            },
          });
        }

        // Never accept more in total than Central dispatched (defence in depth).
        const sent = dispatches.reduce((sum, d) => sum + Number(d.qty || 0), 0);
        const accepted = await tx.inventoryTransaction.findMany({
          where: {
            direction: 'INWARD',
            salesOrder: found.salesOrder,
            status: 'APPROVED',
            ...(found.srcWarehouseId ? { srcWarehouseId: found.srcWarehouseId } : {}),
            ...(found.itemId ? { itemId: found.itemId } : {}),
          },
          select: { qty: true },
        });
        const acceptedQty = accepted.reduce((sum, t) => sum + Number(t.qty || 0), 0);
        if (acceptedQty + Number(found.qty || 0) > sent + 1e-6) {
          throw new ApprovalError(400, {
            error: {
              code: 'RECEIPT_EXCEEDS_DISPATCH',
              message: `Dispatch ${found.salesOrder} sent ${sent}; ${acceptedQty} already received, so ${found.qty} more cannot be accepted.`,
            },
          });
        }
      }

      // Claim the approval. If two people approve at the same moment only one
      // update matches, so stock can never be moved twice.
      const claim = await tx.inventoryTransaction.updateMany({
        where: { id, status: { not: 'APPROVED' } },
        data: { status: 'APPROVED' },
      });
      if (claim.count !== 1) {
        throw new ApprovalError(400, { error: { message: 'Transaction is already approved' } });
      }

      const stage = stageForItemType(found.item?.itemType);
      const actor = actorName(request, found.inspectedBy);
      // Rights are checked where the stock moves: the source for an outward
      // dispatch/issue, the destination for an inward receipt.
      const whIdForPerm =
        found.direction === 'OUTWARD'
          ? found.srcWarehouseId || found.destWarehouseId
          : found.destWarehouseId || found.srcWarehouseId;
      const whForPerm = whIdForPerm
        ? await tx.warehouse.findUnique({ where: { id: whIdForPerm }, select: { siteId: true } })
        : null;
      const permissionContext = resolvePermissionContext(request, {
        siteId: whForPerm?.siteId || found.item?.siteId || '',
        moduleKey: 'INVENTORY_LIVE',
        capability: 'canPostStockMovement',
      });

      if (found.itemId) {
        const isInward = found.direction === 'INWARD' && found.destWarehouseId;
        const isOutward = found.direction === 'OUTWARD' && found.srcWarehouseId;

        let iqcRejectedQty = 0;
        let iqcRejectionReason: string | null = null;
        if (isInward && typeof (tx as any).$queryRaw === 'function') {
          try {
            const iqcRows: Array<{
              rejected_qty: number | bigint;
              rejections_json?: string | null;
              remarks?: string | null;
            }> = await (tx as any).$queryRaw`
              SELECT rejected_qty, rejections_json, remarks FROM iqc_inspections
              WHERE transaction_id = ${found.id}
              ORDER BY created_at DESC
              LIMIT 1
            `;
            iqcRejectedQty = Number(iqcRows?.[0]?.rejected_qty ?? 0);
            if (iqcRows?.[0]) {
              iqcRejectionReason = formatIqcRejectionSummary(
                iqcRows[0].rejections_json,
                iqcRows[0].remarks
              );
            }
          } catch {
            iqcRejectedQty = 0;
            iqcRejectionReason = null;
          }
        }

        if (isInward && !(found.qty > 0) && !(iqcRejectedQty > 0)) {
          throw new ApprovalError(400, {
            error: { message: 'Transaction quantity must be greater than 0' },
          });
        }
        if (isOutward && !(found.qty > 0)) {
          throw new ApprovalError(400, {
            error: { message: 'Transaction quantity must be greater than 0' },
          });
        }

        if (isInward) {
          if (found.qty > 0) {
            await postMovement(tx, {
              itemId: found.itemId,
              warehouseId: found.destWarehouseId as string,
              stage,
              qtyChange: found.qty,
              movementType: 'GRN',
              refType: 'INVENTORY_TRANSACTION',
              refId: found.id,
              refNo: found.grnNo,
              actor,
              permissionContext,
            });
          }
          if (iqcRejectedQty > 0) {
            await postMovement(tx, {
              itemId: found.itemId,
              warehouseId: found.destWarehouseId as string,
              stage: 'REJECTED',
              qtyChange: iqcRejectedQty,
              movementType: 'GRN',
              refType: 'INVENTORY_TRANSACTION',
              refId: found.id,
              refNo: found.grnNo,
              reason: iqcRejectionReason,
              actor,
              permissionContext,
            });
          }
        } else if (isOutward) {
          // Optional (STOCK_HONOR_RESERVATIONS=true): reserved stock is protected from other
          // dispatches, and a dispatch carrying a sales order uses up that order's reservations.
          const honor = honorReservations();
          const reservationKey = {
            itemId: found.itemId,
            warehouseId: found.srcWarehouseId as string,
            stage,
          };
          const covered =
            honor && found.salesOrder
              ? await outstandingReserved(tx, reservationKey, found.salesOrder, found.qty)
              : 0;

          try {
            await postMovement(tx, {
              itemId: found.itemId,
              warehouseId: found.srcWarehouseId as string,
              stage,
              qtyChange: -found.qty,
              movementType: 'MRN',
              refType: 'INVENTORY_TRANSACTION',
              refId: found.id,
              refNo: found.grnNo,
              actor,
              respectReservations: honor ? { coveredQty: covered } : undefined,
              permissionContext,
            });
            if (honor && found.salesOrder && covered > 0) {
              await consumeReservations(tx, reservationKey, found.salesOrder, covered);
            }
          } catch (err) {
            if (err instanceof StockError && err.code === 'INSUFFICIENT_STOCK') {
              const available = err.details?.available ?? 0;
              throw new ApprovalError(400, {
                error: {
                  code: 'INSUFFICIENT_STOCK',
                  message: `Cannot approve dispatch: Insufficient stock in source warehouse. (Available: ${available} ${found.item?.unit || 'units'}, Requested: ${found.qty})`,
                },
              });
            }
            throw err;
          }
        }
      }

      const updated = await tx.inventoryTransaction.findUniqueOrThrow({ where: { id } });
      return { txn: found, updatedTxn: updated };
    }, { timeout: 15000, maxWait: 10000 }));

    // Mark any site inward transfer notification for this transaction as read,
    // and if all lines of a Central transfer have been received, mark the linked requisition COMPLETED.
    if (txn.direction === 'INWARD' && (prisma as any).notificationLog?.updateMany) {
      try {
        await (prisma as any).notificationLog.updateMany({
          where: { docType: 'INVENTORY_TRANSACTION', docId: txn.id, isRead: false },
          data: { isRead: true },
        });
      } catch {
        // Soft fail so approval never fails on notification cleanup
      }
    }

    if (
      txn.direction === 'INWARD' &&
      txn.mrnType === 'CENTRAL_TRANSFER' &&
      txn.srcWarehouseId &&
      txn.destWarehouseId &&
      typeof (prisma as any).stockTransfer?.findMany === 'function'
    ) {
      try {
        const baseGroup = extractRequestGroupNo(txn.grnNo);
        const siblingPrefix = baseGroup ? `${baseGroup}` : txn.grnNo;
        const pendingSiblings = siblingPrefix
          ? await prisma.inventoryTransaction.count({
              where: {
                direction: 'INWARD',
                mrnType: 'CENTRAL_TRANSFER',
                srcWarehouseId: txn.srcWarehouseId,
                destWarehouseId: txn.destWarehouseId,
                grnNo: { startsWith: siblingPrefix },
                status: { not: 'APPROVED' },
              },
            })
          : 0;
        if (pendingSiblings === 0) {
          const openTransfers = await prisma.stockTransfer.findMany({
            where: {
              srcWarehouseId: txn.srcWarehouseId,
              destWarehouseId: txn.destWarehouseId,
              status: 'APPROVED',
            },
            include: { lines: true },
            orderBy: { createdAt: 'desc' },
          });
          const matchTransfer = openTransfers.find(
            (tr) => !txn.itemId || tr.lines.some((l) => l.itemId === txn.itemId)
          );
          if (matchTransfer) {
            await prisma.stockTransfer.update({
              where: { id: matchTransfer.id },
              data: { status: 'COMPLETED' },
            });
          }
        }
      } catch {
        // Soft fail so transaction approval never aborts on transfer status sync
      }
    }

    // If the transaction was received against a Purchase Order, refresh the PO status.
    // Done after the stock transaction commits and never fails the approval (as before).
    if (txn.direction === 'INWARD' && txn.poId) {
      try {
        const po = await prisma.purchaseOrder.findUnique({
          where: { id: txn.poId },
          include: { items: true },
        });

        if (po && !po.isDeleted) {
          // Received quantities were already added when the inward was created.
          // Approval must not inflate them to the ordered quantity; it only
          // re-evaluates the PO status from what has actually been received.
          const totalOrdered = po.items.reduce((acc, i) => acc + (i.orderedQuantity || 0), 0);
          const totalReceived = po.items.reduce((acc, i) => acc + (i.receivedQuantity || 0), 0);

          let newStatus = po.status;
          if (totalOrdered > 0 && totalReceived >= totalOrdered) {
            newStatus = 'RECEIVED';
          } else if (totalReceived > 0) {
            newStatus = 'PARTIALLY_RECEIVED';
          }

          if (newStatus !== po.status) {
            await prisma.purchaseOrder.update({
              where: { id: txn.poId },
              data: { status: newStatus, updatedBy: txn.inspectedBy || actor || 'System' },
            });
          }
        }
      } catch (poErr) {
        console.error(`Failed to update linked PO ${txn.poId} on transaction approval:`, poErr);
      }
    }

    return NextResponse.json({
      success: true,
      data: updatedTxn,
      message: `Transaction ${txn.grnNo} approved and Live Inventory stock updated successfully!`,
    });
  } catch (error: any) {
    if (error instanceof PermissionError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }
    if (error instanceof ApprovalError) {
      return NextResponse.json(error.body, { status: error.status });
    }
    console.error('Error approving transaction:', error);
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

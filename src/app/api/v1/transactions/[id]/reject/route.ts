import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { retryOnConflict } from '@/lib/stock-service';
import {
  actorName,
  assertRoutePermission,
  requireRole,
  resolvePermissionContext,
  getRequestUser,
} from '@/lib/request-user';
import { PermissionError } from '@/lib/employee-provisioning-service';
import { recordAuditLog } from '@/lib/audit-log';

/** Thrown inside the transaction to roll it back and answer with a specific HTTP response. */
class RejectError extends Error {
  status: number;
  body: unknown;
  constructor(status: number, body: unknown) {
    super('transaction rejection refused');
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
    let reason = '';
    try {
      const body = await request.json();
      if (typeof body?.reason === 'string') {
        reason = body.reason.trim();
      }
    } catch {
      // Optional JSON body
    }

    const { txn, updatedTxn, cancelledInwardIds, siteIdForPerm, actor } = await retryOnConflict(() =>
      prisma.$transaction(async (tx) => {
        const found = await tx.inventoryTransaction.findUnique({
          where: { id },
          include: { item: true },
        });

        if (!found) {
          throw new RejectError(404, { error: { message: 'Transaction not found' } });
        }
        if (found.status === 'APPROVED') {
          throw new RejectError(400, {
            error: { message: 'Transaction is already approved and cannot be rejected' },
          });
        }
        if (found.status === 'WITHDRAWN') {
          throw new RejectError(400, {
            error: { message: 'Transaction is already rejected / withdrawn' },
          });
        }

        const whIdForPerm =
          found.direction === 'OUTWARD'
            ? found.srcWarehouseId || found.destWarehouseId
            : found.destWarehouseId || found.srcWarehouseId;
        const whForPerm = whIdForPerm
          ? await tx.warehouse.findUnique({ where: { id: whIdForPerm }, select: { siteId: true } })
          : null;
        const resolvedSiteId = whForPerm?.siteId || found.item?.siteId || '';

        if (resolvedSiteId) {
          await assertRoutePermission(request, tx, {
            siteId: resolvedSiteId,
            moduleKey: 'INVENTORY_LIVE',
            capability: 'canPostStockMovement',
          });
        } else {
          resolvePermissionContext(request, {
            siteId: '',
            moduleKey: 'INVENTORY_LIVE',
            capability: 'canPostStockMovement',
          });
        }

        const claim = await tx.inventoryTransaction.updateMany({
          where: { id, status: found.status },
          data: { status: 'WITHDRAWN' },
        });
        if (claim.count !== 1) {
          throw new RejectError(400, {
            error: { message: 'Transaction cannot be rejected in its current status' },
          });
        }

        // If an unapproved Central->Site outward dispatch is rejected, cancel its paired pending site inward receipt(s).
        let pairedCancelledIds: string[] = [];
        if (found.direction === 'OUTWARD' && found.destWarehouseId && found.srcWarehouseId && found.grnNo) {
          const pairedInwards = await tx.inventoryTransaction.findMany({
            where: {
              direction: 'INWARD',
              mrnType: 'CENTRAL_TRANSFER',
              salesOrder: found.grnNo,
              srcWarehouseId: found.srcWarehouseId,
              destWarehouseId: found.destWarehouseId,
              ...(found.itemId ? { itemId: found.itemId } : {}),
              status: { in: ['PENDING', 'IQC_PENDING'] },
            },
            select: { id: true },
          });
          pairedCancelledIds = pairedInwards.map((r) => r.id);
          if (pairedCancelledIds.length > 0) {
            await tx.inventoryTransaction.updateMany({
              where: {
                id: { in: pairedCancelledIds },
                status: { in: ['PENDING', 'IQC_PENDING'] },
              },
              data: { status: 'WITHDRAWN' },
            });
          }
        }

        const updated = await tx.inventoryTransaction.findUniqueOrThrow({ where: { id } });
        const actingUser = actorName(request, found.inspectedBy);
        return {
          txn: found,
          updatedTxn: updated,
          cancelledInwardIds: pairedCancelledIds,
          siteIdForPerm: resolvedSiteId,
          actor: actingUser,
        };
      }, { timeout: 15000, maxWait: 10000 })
    );

    if ((prisma as any).notificationLog?.updateMany) {
      try {
        await (prisma as any).notificationLog.updateMany({
          where: {
            docType: 'INVENTORY_TRANSACTION',
            docId: { in: [txn.id, ...cancelledInwardIds] },
            isRead: false,
          },
          data: { isRead: true },
        });
      } catch {
        // Soft fail on notification cleanup
      }
    }

    // audit_log.actor_id must be a users.id (it was given the person's name, so the
    // entry was silently refused by the foreign key). Without a signed-in user, skip it.
    const signedInUser = getRequestUser(request);
    if (signedInUser?.id) await recordAuditLog(prisma, {
      entityName: 'INVENTORY_TRANSACTION',
      entityId: txn.id,
      action: 'TRANSACTION_REJECTED',
      actorId: signedInUser.id,
      diff: {
        actorName: actor,
        grnNo: txn.grnNo,
        direction: txn.direction,
        siteId: siteIdForPerm || null,
        previousStatus: txn.status,
        status: 'WITHDRAWN',
        reason: reason || null,
        cancelledInwardIds,
      },
    });

    return NextResponse.json({
      success: true,
      data: updatedTxn,
      message: `MRN ${txn.grnNo || txn.id} rejected and marked as Withdrawn.`,
    });
  } catch (error: any) {
    if (error instanceof PermissionError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }
    if (error instanceof RejectError) {
      return NextResponse.json(error.body, { status: error.status });
    }
    console.error('Error rejecting transaction:', error);
    return apiErrorResponse(error);
  }
}

export const dynamic = 'force-dynamic';

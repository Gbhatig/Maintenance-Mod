import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { actorName, requireRole } from '@/lib/request-user';
import { emitNotification } from '@/lib/notification-service';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/stock/transfers/[id]/cancel
 * Cancels an open (PENDING or PARTIALLY_APPROVED) Material Transfer & Requisition.
 * If some items were already fulfilled, status becomes CLOSED; otherwise CANCELLED.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper']);
    if (denied) return denied;

    const { id } = params;
    const body = await request.json().catch(() => ({}));
    const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
    const actor = actorName(request);

    const transfer = await prisma.stockTransfer.findUnique({
      where: { id },
      include: { lines: true },
    });

    if (!transfer) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Material requisition not found' } },
        { status: 404 }
      );
    }

    if (!['PENDING', 'PARTIALLY_APPROVED'].includes(transfer.status)) {
      return NextResponse.json(
        {
          error: {
            code: 'INVALID_STATUS',
            message: `Cannot cancel requisition in status ${transfer.status}`,
          },
        },
        { status: 400 }
      );
    }

    let hasFulfilled = transfer.lines.some((l) => Number((l as any).fulfilledQty ?? 0) > 0);
    if (!hasFulfilled && typeof (prisma as any).$queryRawUnsafe === 'function') {
      try {
        const rawRows: Array<{ fulfilled_qty: any }> = await (prisma as any).$queryRawUnsafe(
          `SELECT fulfilled_qty FROM stock_transfer_lines WHERE transfer_id = ?`,
          id
        );
        hasFulfilled = rawRows.some((r) => Number(r.fulfilled_qty ?? 0) > 0);
      } catch {
        // Fallback to Prisma field
      }
    }
    const nextStatus = hasFulfilled ? 'CLOSED' : 'CANCELLED';
    const cancelNote = reason
      ? `${transfer.notes ? `${transfer.notes} | ` : ''}Cancelled by ${actor}: ${reason}`
      : transfer.notes;

    const updated = await prisma.stockTransfer.update({
      where: { id },
      data: {
        status: nextStatus,
        ...(cancelNote !== transfer.notes ? { notes: cancelNote } : {}),
      },
    });

    if ((prisma as any).notificationLog?.updateMany) {
      await (prisma as any).notificationLog.updateMany({
        where: { docType: 'MATERIAL_REQUISITION', docId: transfer.id, isRead: false },
        data: { isRead: true },
      });
    }

    const destWh = await prisma.warehouse.findUnique({
      where: { id: transfer.destWarehouseId },
      select: { siteId: true, name: true },
    });

    if (destWh?.siteId) {
      await emitNotification(prisma, {
        siteId: destWh.siteId,
        type: 'MATERIAL_REQUISITION_CANCELLED',
        severity: 'WARNING',
        title: hasFulfilled
          ? `Requisition Remaining Items Cancelled (${transfer.transferNo})`
          : `Material Requisition Cancelled (${transfer.transferNo})`,
        message: hasFulfilled
          ? `Remaining unfulfilled items of requisition ${transfer.transferNo} were cancelled by ${actor}.${reason ? ` Reason: ${reason}` : ''}`
          : `Your requisition ${transfer.transferNo} was cancelled by ${actor}.${reason ? ` Reason: ${reason}` : ''}`,
        docType: 'STOCK_TRANSFER',
        docId: transfer.id,
      });
    }

    return NextResponse.json({
      data: {
        id: updated.id,
        transfer_no: updated.transferNo,
        status: updated.status,
      },
    });
  } catch (error: any) {
    console.error('Error in POST /api/v1/stock/transfers/[id]/cancel:', error);
    return apiErrorResponse(error);
  }
}

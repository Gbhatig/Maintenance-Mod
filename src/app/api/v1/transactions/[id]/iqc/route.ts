import { retryOnConflict } from '@/lib/stock-service';
import { NextRequest, NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { prisma } from '@/lib/prisma';
import { actorName, requireRole } from '@/lib/request-user';

interface RejectionLineInput {
  reason_id?: string | null;
  reason_label?: string | null;
  qty?: number | string;
  unit?: string | null;
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Storekeeper']);
    if (denied) return denied;

    const { id } = params;
    const body = await request.json();
    const rawRejections: RejectionLineInput[] = Array.isArray(body?.rejections)
      ? body.rejections
      : [];
    const remarks = typeof body?.remarks === 'string' ? body.remarks.trim() : null;
    const allOk = Boolean(body?.all_ok);

    const found = await prisma.inventoryTransaction.findUnique({
      where: { id },
      include: { item: true },
    });

    if (!found) {
      return NextResponse.json(
        { error: { message: 'Transaction not found' } },
        { status: 404 }
      );
    }

    if (found.direction !== 'INWARD') {
      return NextResponse.json(
        { error: { message: 'IQC inspection applies only to Inward GRN transactions' } },
        { status: 400 }
      );
    }

    if (found.status === 'APPROVED' || found.status === 'WITHDRAWN') {
      return NextResponse.json(
        { error: { message: `Cannot perform IQC on a ${found.status} transaction` } },
        { status: 409 }
      );
    }

    const normalizedRejections = allOk
      ? []
      : rawRejections
          .map((r) => ({
            reason_id: r.reason_id ? String(r.reason_id) : null,
            reason_label: r.reason_label ? String(r.reason_label).trim() : '',
            qty: Number(r.qty || 0),
            unit: r.unit ? String(r.unit) : found.unit,
          }))
          .filter((r) => !Number.isNaN(r.qty) && r.qty > 0);

    for (const r of normalizedRejections) {
      if (!r.reason_label) {
        return NextResponse.json(
          { error: { message: 'Rejection reason is required for rejected quantities' } },
          { status: 400 }
        );
      }
    }

    const totalRejected = normalizedRejections.reduce((sum, r) => sum + r.qty, 0);
    const deliveredQty = Number(found.qty || 0);

    if (totalRejected < 0 || totalRejected > deliveredQty + 1e-6) {
      return NextResponse.json(
        {
          error: {
            message: `Rejected quantity (${totalRejected}) cannot exceed delivered quantity (${deliveredQty})`,
          },
        },
        { status: 400 }
      );
    }

    const acceptedQty = Math.max(0, Number((deliveredQty - totalRejected).toFixed(4)));
    const nextTxnStatus = 'PENDING';
    const iqcStatus =
      totalRejected === 0
        ? 'ALL_OK'
        : acceptedQty === 0
        ? 'REJECTED'
        : 'PARTIAL_REJECTION';

    const actor = actorName(request, found.inspectedBy);
    const inspectionId = randomUUID();
    const rejectionsJson = JSON.stringify(normalizedRejections);

    await retryOnConflict(() => prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        INSERT INTO iqc_inspections
          (id, transaction_id, grn_no, item_id, delivered_qty, accepted_qty, rejected_qty, rejections_json, remarks, inspected_by, status, created_at)
        VALUES
          (${inspectionId}, ${found.id}, ${found.grnNo}, ${found.itemId}, ${deliveredQty}, ${acceptedQty}, ${totalRejected}, ${rejectionsJson}, ${remarks}, ${actor}, ${iqcStatus}, NOW())
      `;

      await tx.inventoryTransaction.update({
        where: { id: found.id },
        data: {
          status: nextTxnStatus,
          qty: acceptedQty,
          inspectedBy: actor,
        },
      });
    }));

    return NextResponse.json({
      success: true,
      message:
        totalRejected === 0
          ? 'IQC passed (All OK). GRN is now ready for Approval.'
          : acceptedQty > 0
          ? `IQC recorded: ${acceptedQty} ${found.unit} accepted, ${totalRejected} ${found.unit} rejected. Ready for Approval.`
          : `IQC recorded: All ${totalRejected} ${found.unit} rejected. Click Approve to move to Rejected inventory.`,
      data: {
        id: inspectionId,
        transaction_id: found.id,
        delivered_qty: deliveredQty,
        accepted_qty: acceptedQty,
        rejected_qty: totalRejected,
        iqc_status: iqcStatus,
        transaction_status: nextTxnStatus,
      },
    });
  } catch (error: any) {
    console.error('Error submitting IQC inspection:', error);
    return NextResponse.json(
      { error: { message: error?.message || 'Failed to submit IQC inspection' } },
      { status: 500 }
    );
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

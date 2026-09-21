import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const body = await request.json().catch(() => ({}));
    const approvedBy = body.approved_by || 'Saurav Khari';

    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
    });

    if (!po || po.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Purchase Order not found' } },
        { status: 404 }
      );
    }

    const updated = await prisma.purchaseOrder.update({
      where: { id },
      data: {
        status: 'ISSUED',
        approvedBy,
        approvedAt: new Date(),
        updatedBy: approvedBy,
      },
      include: {
        vendor: true,
        items: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Purchase Order ${updated.poNumber} approved and issued successfully`,
      data: updated,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

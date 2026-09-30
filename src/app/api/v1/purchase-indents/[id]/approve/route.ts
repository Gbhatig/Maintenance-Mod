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

    const indent = await prisma.purchaseIndent.findUnique({
      where: { id },
      include: { items: true },
    });

    if (!indent || indent.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Purchase Indent not found' } },
        { status: 404 }
      );
    }

    const updated = await prisma.purchaseIndent.update({
      where: { id },
      data: {
        status: 'APPROVED',
        approvedBy,
        notes: body.notes || indent.notes,
      },
      include: {
        items: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Purchase Indent ${updated.indentNumber} approved successfully. It is now ready to be converted into a Purchase Order.`,
      data: updated,
    });
  } catch (error: any) {
    console.error('Error in POST /api/v1/purchase-indents/[id]/approve:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

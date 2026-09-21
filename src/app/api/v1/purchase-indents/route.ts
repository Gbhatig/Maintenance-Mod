import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q');

    const where: any = { isDeleted: false };
    if (q) {
      where.OR = [
        { indentNumber: { contains: q } },
        { requestedBy: { contains: q } },
        { department: { contains: q } },
      ];
    }

    const indents = await prisma.purchaseIndent.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ data: indents });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      indent_number,
      requested_by = 'Saurav Khari',
      department = 'Production',
      required_date,
      priority = 'MEDIUM',
      notes,
    } = body;

    const count = await prisma.purchaseIndent.count();
    const indentNo =
      indent_number && indent_number.trim()
        ? indent_number.trim().toUpperCase()
        : `PI-${new Date().getFullYear()}-${String(count + 1).padStart(4, '0')}`;

    const indent = await prisma.purchaseIndent.create({
      data: {
        indentNumber: indentNo,
        requestedBy: requested_by,
        department,
        requiredDate: required_date ? new Date(required_date) : null,
        priority,
        notes: notes || null,
      },
    });

    return NextResponse.json(indent, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

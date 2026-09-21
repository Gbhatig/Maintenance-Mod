import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    const itemGroups = await prisma.itemGroup.findMany({
      where: { isDeleted: false },
      include: {
        _count: {
          select: { items: { where: { isDeleted: false } } },
        },
      },
      orderBy: { name: 'asc' },
    });

    const data = itemGroups.map((g) => ({
      id: g.id,
      code: g.code,
      name: g.name,
      description: g.description,
      items_count: g._count.items,
      created_at: g.createdAt,
    }));

    return NextResponse.json({ data });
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
    const { name, code, description } = body;

    const fieldsErr: Record<string, string> = {};
    if (!name || !name.trim()) fieldsErr.name = 'Item Group Name is required';

    if (Object.keys(fieldsErr).length > 0) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'One or more fields are invalid.',
            fields: fieldsErr,
          },
        },
        { status: 400 }
      );
    }

    const groupCode =
      code && code.trim()
        ? code.trim().toUpperCase()
        : `GRP-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    // Check duplicate code
    const existing = await prisma.itemGroup.findFirst({
      where: { code: groupCode, isDeleted: false },
    });

    if (existing) {
      return NextResponse.json(
        {
          error: {
            code: 'DUPLICATE',
            message: 'An item group with this code already exists.',
          },
        },
        { status: 409 }
      );
    }

    const group = await prisma.itemGroup.create({
      data: {
        code: groupCode,
        name: name.trim(),
        description: description?.trim() || null,
      },
    });

    return NextResponse.json(group, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

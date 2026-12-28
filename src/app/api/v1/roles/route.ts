import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';

const DEFAULT_ROLES = [
  'Operator',
  'Supervisor',
  'Manager',
  'Admin',
];

export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const departmentId = searchParams.get('department_id');

    const where: any = { isDeleted: false };
    if (departmentId) {
      where.OR = [{ departmentId }, { departmentId: null }];
    }

    let roles = await prisma.role.findMany({
      where,
      include: { department: true },
      orderBy: { name: 'asc' },
    });

    if (roles.length === 0 && !departmentId) {
      for (const name of DEFAULT_ROLES) {
        await prisma.role.create({
          data: {
            name,
            departmentId: null,
            permissionSet: JSON.stringify({ role: name.toLowerCase() }),
            isDeleted: false,
          },
        });
      }
      roles = await prisma.role.findMany({
        where,
        include: { department: true },
        orderBy: { name: 'asc' },
      });
    }

    return NextResponse.json({ data: roles });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

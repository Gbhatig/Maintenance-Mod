import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

const DEFAULT_DEPARTMENTS = [
  'Quality',
  'IT',
  'Maintenance',
  'Planning',
  'Purchase',
  'Sales',
  'Others',
];

export async function GET() {
  try {
    let departments = await prisma.department.findMany({
      where: { isDeleted: false },
      include: {
        roles: { where: { isDeleted: false } },
      },
      orderBy: { name: 'asc' },
    });

    if (departments.length === 0) {
      for (const name of DEFAULT_DEPARTMENTS) {
        await prisma.department.upsert({
          where: { name },
          update: { isDeleted: false },
          create: { name, isDeleted: false },
        });
      }
      departments = await prisma.department.findMany({
        where: { isDeleted: false },
        include: {
          roles: { where: { isDeleted: false } },
        },
        orderBy: { name: 'asc' },
      });
    }

    return NextResponse.json({ data: departments });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

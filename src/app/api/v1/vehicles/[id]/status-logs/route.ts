import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { apiErrorResponse } from '@/lib/api-error';

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const vehicle = await prisma.vehicle.findUnique({
      where: { id: params.id },
      select: {
        id: true,
        vehicleNumber: true,
        name: true,
        model: true,
        status: true,
        isDeleted: true,
        site: { select: { id: true, name: true, code: true } },
      },
    });

    if (!vehicle || vehicle.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Vehicle not found' } },
        { status: 404 }
      );
    }

    const logs = await prisma.vehicleStatusLog.findMany({
      where: { vehicleId: params.id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 200,
    });

    return NextResponse.json({ success: true, vehicle, data: logs });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { apiErrorResponse } from '@/lib/api-error';
import { resolveSiteType } from '@/lib/site-helpers';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');
    const vehicleId = searchParams.get('vehicle_id');

    const where: any = {
      vehicle: { isDeleted: false },
    };

    if (vehicleId && vehicleId !== 'ALL') {
      where.vehicleId = vehicleId;
    }

    if (siteId && siteId !== 'ALL') {
      const siteRec = await prisma.site.findUnique({
        where: { id: siteId },
        select: { id: true, isGlobal: true, siteType: true },
      });
      if (!siteRec || resolveSiteType(siteRec) !== 'HQ') {
        where.vehicle = { isDeleted: false, siteId };
      }
    }

    const logs = await prisma.vehicleStatusLog.findMany({
      where,
      include: {
        vehicle: {
          select: {
            id: true,
            vehicleNumber: true,
            name: true,
            model: true,
            status: true,
            site: { select: { id: true, name: true, code: true } },
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 200,
    });

    return NextResponse.json({ success: true, data: logs });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export const dynamic = 'force-dynamic';

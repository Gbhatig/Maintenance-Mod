import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { actorName, requireRole } from '@/lib/request-user';
import { resolveSiteType } from '@/lib/site-helpers';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');
    const status = searchParams.get('status');
    const q = searchParams.get('q');

    const where: any = { isDeleted: false };
    if (siteId && siteId !== 'ALL') {
      const siteRec = await prisma.site.findUnique({
        where: { id: siteId },
        select: { id: true, isGlobal: true, siteType: true },
      });
      if (!siteRec || resolveSiteType(siteRec) !== 'HQ') {
        where.siteId = siteId;
      }
    }
    if (status && status !== 'ALL') where.status = status;
    if (q) {
      where.OR = [
        { vehicleNumber: { contains: q } },
        { name: { contains: q } },
        { model: { contains: q } },
      ];
    }

    const vehicles = await prisma.vehicle.findMany({
      where,
      include: {
        site: { select: { id: true, name: true, code: true } },
        _count: {
          select: {
            installations: { where: { status: 'IN_SERVICE' } },
            hourLogs: true,
            statusLogs: true,
          },
        },
      },
      orderBy: { vehicleNumber: 'asc' },
    });

    return NextResponse.json({ success: true, data: vehicles });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const denied = requireRole(request, ['Admin', 'Manager', 'Supervisor', 'Maintenance']);
  if (denied) return denied;

  try {
    const body = await request.json();
    const {
      vehicle_number,
      name,
      model,
      type = 'HEAVY_EQUIPMENT',
      site_id,
      current_meter_reading,
      meter_unit = 'HOURS',
    } = body;

    const trimmedNumber = typeof vehicle_number === 'string' ? vehicle_number.trim() : '';
    if (!trimmedNumber) {
      return NextResponse.json(
        { error: { code: 'BAD_REQUEST', message: 'Vehicle number is required' } },
        { status: 400 }
      );
    }

    if (
      current_meter_reading === undefined ||
      current_meter_reading === null ||
      current_meter_reading === ''
    ) {
      return NextResponse.json(
        { error: { code: 'BAD_REQUEST', message: 'Starting meter reading is required' } },
        { status: 400 }
      );
    }

    const parsedMeter = Number(current_meter_reading);
    if (!Number.isFinite(parsedMeter) || parsedMeter < 0) {
      return NextResponse.json(
        { error: { code: 'BAD_REQUEST', message: 'Meter reading must be a valid non-negative number' } },
        { status: 400 }
      );
    }

    const actor = actorName(request);
    const vehicle = await prisma.$transaction(async (tx) => {
      const created = await tx.vehicle.create({
        data: {
          vehicleNumber: trimmedNumber.toUpperCase(),
          name: typeof name === 'string' ? name.trim() || null : null,
          model: typeof model === 'string' ? model.trim() || null : null,
          type,
          siteId: site_id || null,
          currentMeterReading: parsedMeter,
          meterUnit: meter_unit,
        },
        include: {
          site: { select: { id: true, name: true, code: true } },
        },
      });

      if ((tx as any).vehicleStatusLog?.create) {
        await (tx as any).vehicleStatusLog.create({
          data: {
            vehicleId: created.id,
            previousStatus: 'NEW',
            newStatus: created.status || 'ACTIVE',
            reason: 'Initial vehicle registration',
            changedBy: actor,
            siteId: created.siteId,
          },
        });
      }

      return created;
    });

    return NextResponse.json({ success: true, data: vehicle }, { status: 201 });
  } catch (error: any) {
    if (error.code === 'P2002') {
      return NextResponse.json(
        { error: { code: 'CONFLICT', message: 'Vehicle number already exists' } },
        { status: 409 }
      );
    }
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

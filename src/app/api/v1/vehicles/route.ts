import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { getRequestUser } from '@/lib/request-user';

export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');
    const status = searchParams.get('status');
    const q = searchParams.get('q');

    const where: any = { isDeleted: false };
    if (siteId && siteId !== 'ALL') where.siteId = siteId;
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
          },
        },
      },
      orderBy: { vehicleNumber: 'asc' },
    });

    return NextResponse.json({ success: true, data: vehicles });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const { vehicle_number, name, model, type = 'HEAVY_EQUIPMENT', site_id, current_meter_reading = 0, meter_unit = 'HOURS' } = body;

    if (!vehicle_number) {
      return NextResponse.json(
        { error: { code: 'BAD_REQUEST', message: 'Vehicle number is required' } },
        { status: 400 }
      );
    }

    const vehicle = await prisma.vehicle.create({
      data: {
        vehicleNumber: vehicle_number.toUpperCase().trim(),
        name,
        model,
        type,
        siteId: site_id || null,
        currentMeterReading: Number(current_meter_reading) || 0,
        meterUnit: meter_unit,
      },
      include: {
        site: { select: { id: true, name: true, code: true } },
      },
    });

    return NextResponse.json({ success: true, data: vehicle }, { status: 201 });
  } catch (error: any) {
    if (error.code === 'P2002') {
      return NextResponse.json(
        { error: { code: 'CONFLICT', message: 'Vehicle number already exists' } },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

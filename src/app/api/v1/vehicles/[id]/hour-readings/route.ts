import { NextRequest, NextResponse } from 'next/server';
import { authorize, requirePermission } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { VehicleLifeService } from '@/lib/vehicle-life-service';
import { getRequestUser, actorName } from '@/lib/request-user';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const logs = await prisma.vehicleHourLog.findMany({
      where: { vehicleId: (await params).id },
      orderBy: { readingDatetime: 'desc' },
      take: 200,
    });

    const vehicle = await prisma.vehicle.findUnique({
      where: { id: (await params).id },
      select: { id: true, vehicleNumber: true, currentMeterReading: true, meterUnit: true },
    });

    if (!vehicle) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Vehicle not found' } },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      vehicle,
      data: logs,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const {
      meter_reading,
      reading_datetime,
      is_adjustment = false,
      adjustment_reason,
      notes,
    } = body;

    if (meter_reading === undefined || meter_reading === null || isNaN(Number(meter_reading))) {
      return NextResponse.json(
        { error: { code: 'BAD_REQUEST', message: 'Valid meter_reading is required' } },
        { status: 400 }
      );
    }

    // Corrections to the meter need more than entering a reading.
    if (is_adjustment) {
      const refused = await requirePermission(request, 'VEHICLE_LIFE', 'canDelete');
      if (refused) return refused;
    }

    const user = getRequestUser(request);
    const enteredBy = user?.name || body.entered_by || 'Operator';
    const verifiedBy = is_adjustment ? user?.name || 'Manager' : undefined;

    const result = await VehicleLifeService.submitMeterReading({
      vehicleId: (await params).id,
      meterReading: Number(meter_reading),
      readingDatetime: reading_datetime,
      isAdjustment: Boolean(is_adjustment),
      adjustmentReason: adjustment_reason,
      notes,
      enteredBy,
      verifiedBy,
    });

    return NextResponse.json({ success: true, data: result }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: error.message } },
      { status: 400 }
    );
  }
}

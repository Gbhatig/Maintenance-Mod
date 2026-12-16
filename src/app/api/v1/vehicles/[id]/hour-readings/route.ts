import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { VehicleLifeService } from '@/lib/vehicle-life-service';
import { getRequestUser, requireRole, actorName } from '@/lib/request-user';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const logs = await prisma.vehicleHourLog.findMany({
      where: { vehicleId: params.id },
      orderBy: { readingDatetime: 'desc' },
      take: 200,
    });

    const vehicle = await prisma.vehicle.findUnique({
      where: { id: params.id },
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
    return apiErrorResponse(error);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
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

    // Role check: if is_adjustment is true, only Managers / Admins can approve corrections
    if (is_adjustment) {
      const denied = requireRole(request, ['Admin', 'Manager']);
      if (denied) return denied;
    } else {
      // Normal readings can be submitted by Operators, Maintenance, Engineers, Managers, Admins
      const denied = requireRole(request, ['Operator', 'Maintenance', 'Engineer', 'Manager', 'Admin', 'Supervisor']);
      if (denied) return denied;
    }

    const user = getRequestUser(request);
    const enteredBy = user?.name || body.entered_by || 'Operator';
    const verifiedBy = is_adjustment ? user?.name || 'Manager' : undefined;

    const result = await VehicleLifeService.submitMeterReading({
      vehicleId: params.id,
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

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

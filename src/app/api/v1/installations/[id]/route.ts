import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { calculateItemLife } from '@/lib/vehicle-life-service';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const inst = await prisma.itemInstallation.findUnique({
      where: { id: params.id },
      include: {
        item: true,
        vehicle: true,
        failureEvents: { orderBy: { failureDatetime: 'desc' } },
        removalEvents: { orderBy: { removalDatetime: 'desc' } },
        alerts: { orderBy: { triggeredAt: 'desc' } },
      },
    });

    if (!inst) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Installation record not found' } },
        { status: 404 }
      );
    }

    const isRemoved = inst.status !== 'IN_SERVICE';
    const life = calculateItemLife({
      installMeter: inst.installMeter,
      expectedLifeHours: inst.expectedLifeHoursSnapshot,
      currentMeter: inst.vehicle.currentMeterReading,
      warningThresholdPct: inst.warningThresholdPct,
      installedAt: inst.installedAt,
      maxCalendarDays: inst.maxCalendarDaysSnapshot,
      isRemoved,
      removeMeter: inst.removeMeter,
      status: inst.status,
    });

    return NextResponse.json({
      success: true,
      data: {
        ...inst,
        calculatedLife: life,
      },
    });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

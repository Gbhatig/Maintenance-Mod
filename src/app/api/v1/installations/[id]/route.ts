import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { calculateItemLife } from '@/lib/vehicle-life-service';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const inst = await prisma.itemInstallation.findUnique({
      where: { id: (await params).id },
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
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

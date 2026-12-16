import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { VehicleLifeService, calculateItemLife } from '@/lib/vehicle-life-service';
import { getRequestUser, requireRole } from '@/lib/request-user';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const vehicleId = searchParams.get('vehicle_id');
    const itemId = searchParams.get('item_id');
    const status = searchParams.get('status');
    const siteId = searchParams.get('site_id');
    const onlyDue = searchParams.get('only_due') === 'true';

    const where: any = {};
    if (vehicleId) where.vehicleId = vehicleId;
    if (itemId) where.itemId = itemId;
    if (status && status !== 'ALL') where.status = status;
    if (siteId && siteId !== 'ALL') {
      where.vehicle = { siteId };
    }

    const installations = await prisma.itemInstallation.findMany({
      where,
      include: {
        item: true,
        vehicle: true,
        failureEvents: { orderBy: { failureDatetime: 'desc' }, take: 1 },
        removalEvents: { orderBy: { removalDatetime: 'desc' }, take: 1 },
      },
      orderBy: { installedAt: 'desc' },
      take: 200,
    });

    const enriched = installations.map((inst) => {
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

      return {
        ...inst,
        calculatedLife: life,
        lastFailure: inst.failureEvents[0] || null,
        lastRemoval: inst.removalEvents[0] || null,
      };
    });

    const result = onlyDue ? enriched.filter((i) => i.calculatedLife.isDue) : enriched;

    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const denied = requireRole(request, ['Admin', 'Manager', 'Maintenance', 'Supervisor', 'Operator']);
  if (denied) return denied;

  try {
    const body = await request.json();
    const {
      vehicle_id,
      item_id,
      position,
      serial_number,
      batch_number,
      install_meter,
      installed_at,
      issue_id,
      notes,
      expected_life_hours,
      warning_threshold_pct,
      early_failure_threshold_pct,
      max_calendar_days,
    } = body;

    if (!vehicle_id || !item_id) {
      return NextResponse.json(
        { error: { code: 'BAD_REQUEST', message: 'vehicle_id and item_id are required' } },
        { status: 400 }
      );
    }

    const user = getRequestUser(request);
    const actor = user?.name || body.actor || 'Maintenance';

    const installation = await VehicleLifeService.createInstallation({
      vehicleId: vehicle_id,
      itemId: item_id,
      position,
      serialNumber: serial_number,
      batchNumber: batch_number,
      installMeter: install_meter != null ? Number(install_meter) : undefined,
      installedAt: installed_at,
      issueId: issue_id,
      notes,
      expectedLifeHours: expected_life_hours != null && expected_life_hours !== '' ? Number(expected_life_hours) : undefined,
      warningThresholdPct: warning_threshold_pct != null && warning_threshold_pct !== '' ? Number(warning_threshold_pct) : undefined,
      earlyFailureThresholdPct: early_failure_threshold_pct != null && early_failure_threshold_pct !== '' ? Number(early_failure_threshold_pct) : undefined,
      maxCalendarDays: max_calendar_days != null && max_calendar_days !== '' ? Number(max_calendar_days) : undefined,
      actor,
    });

    return NextResponse.json({ success: true, data: installation }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: error.message } },
      { status: 400 }
    );
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

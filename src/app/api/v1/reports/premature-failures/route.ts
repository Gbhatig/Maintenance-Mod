import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { VehicleLifeService } from '@/lib/vehicle-life-service';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id') || undefined;
    const vehicleId = searchParams.get('vehicle_id') || undefined;
    const itemId = searchParams.get('item_id') || undefined;
    const fromDate = searchParams.get('from_date') || undefined;
    const toDate = searchParams.get('to_date') || undefined;
    const investigationStatus = searchParams.get('investigation_status') || undefined;
    const confirmedRootCause = searchParams.get('confirmed_root_cause') || undefined;

    const result = await VehicleLifeService.getPrematureFailuresReport({
      siteId,
      vehicleId,
      itemId,
      fromDate,
      toDate,
      investigationStatus,
      confirmedRootCause,
    });

    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

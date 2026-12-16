import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { VehicleLifeService } from '@/lib/vehicle-life-service';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id') || undefined;
    const itemId = searchParams.get('item_id') || undefined;
    const itemGroupId = searchParams.get('item_group_id') || undefined;

    const result = await VehicleLifeService.getItemReliabilityReport({
      siteId,
      itemId,
      itemGroupId,
    });

    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

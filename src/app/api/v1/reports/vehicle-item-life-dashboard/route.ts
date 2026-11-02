import { NextRequest, NextResponse } from 'next/server';
import { VehicleLifeService } from '@/lib/vehicle-life-service';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id') || undefined;

    const data = await VehicleLifeService.getDashboardMetrics(siteId);
    return NextResponse.json({ success: true, data });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

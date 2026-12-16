import { NextRequest, NextResponse } from 'next/server';
import { VehicleLifeService } from '@/lib/vehicle-life-service';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const result = await VehicleLifeService.getVehicleInstalledItems(params.id);
    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 500;
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status }
    );
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

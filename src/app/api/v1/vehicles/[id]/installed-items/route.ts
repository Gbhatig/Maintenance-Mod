import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { VehicleLifeService } from '@/lib/vehicle-life-service';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const result = await VehicleLifeService.getVehicleInstalledItems((await params).id);
    return NextResponse.json({ success: true, data: result });
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 500;
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status }
    );
  }
}

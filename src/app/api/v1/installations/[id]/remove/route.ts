import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { VehicleLifeService } from '@/lib/vehicle-life-service';
import { getRequestUser } from '@/lib/request-user';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const { removal_meter, removal_datetime, removal_reason = 'ROUTINE_REPLACEMENT', remarks } = body;

    if (removal_meter === undefined || removal_meter === null || isNaN(Number(removal_meter))) {
      return NextResponse.json(
        { error: { code: 'BAD_REQUEST', message: 'Valid removal_meter is required' } },
        { status: 400 }
      );
    }

    const user = getRequestUser(request);
    const actor = user?.name || body.actor || 'Maintenance';

    const result = await VehicleLifeService.removeInstallation({
      installationId: (await params).id,
      removalMeter: Number(removal_meter),
      removalDatetime: removal_datetime,
      removalReason: removal_reason,
      remarks,
      actor,
    });

    return NextResponse.json({ success: true, data: result }, { status: 200 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'VALIDATION_ERROR', message: error.message } },
      { status: 400 }
    );
  }
}

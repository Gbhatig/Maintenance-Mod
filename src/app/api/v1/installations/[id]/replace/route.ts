import { NextRequest, NextResponse } from 'next/server';
import { VehicleLifeService } from '@/lib/vehicle-life-service';
import { getRequestUser, requireRole } from '@/lib/request-user';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const denied = requireRole(request, ['Admin', 'Manager', 'Maintenance', 'Engineer', 'Supervisor']);
  if (denied) return denied;

  try {
    const body = await request.json();
    const {
      replacement_meter,
      replacement_datetime,
      new_item_id,
      new_serial_number,
      new_batch_number,
      position,
      remarks,
    } = body;

    if (replacement_meter === undefined || replacement_meter === null || isNaN(Number(replacement_meter))) {
      return NextResponse.json(
        { error: { code: 'BAD_REQUEST', message: 'Valid replacement_meter is required' } },
        { status: 400 }
      );
    }

    const user = getRequestUser(request);
    const actor = user?.name || body.actor || 'Maintenance';

    const result = await VehicleLifeService.replaceInstallation({
      installationId: params.id,
      replacementMeter: Number(replacement_meter),
      replacementDatetime: replacement_datetime,
      newItemId: new_item_id,
      newSerialNumber: new_serial_number,
      newBatchNumber: new_batch_number,
      position,
      remarks,
      actor,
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

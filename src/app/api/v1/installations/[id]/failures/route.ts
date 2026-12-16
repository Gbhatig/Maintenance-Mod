import { NextRequest, NextResponse } from 'next/server';
import { VehicleLifeService } from '@/lib/vehicle-life-service';
import { getRequestUser, requireRole } from '@/lib/request-user';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  // Maintenance staff & engineers can record failures
  const denied = requireRole(request, ['Admin', 'Manager', 'Maintenance', 'Engineer', 'Supervisor']);
  if (denied) return denied;

  try {
    const body = await request.json();
    const {
      failure_meter,
      failure_datetime,
      failure_type = 'WORN_OUT',
      symptoms,
      suspected_cause,
      confirmed_root_cause,
      action_taken = 'REPLACED',
      warranty_claim_status = 'NOT_APPLICABLE',
      failure_cost = 0,
      downtime_hours = 0,
      supplier_feedback,
    } = body;

    if (failure_meter === undefined || failure_meter === null || isNaN(Number(failure_meter))) {
      return NextResponse.json(
        { error: { code: 'BAD_REQUEST', message: 'Valid failure_meter is required' } },
        { status: 400 }
      );
    }

    const user = getRequestUser(request);
    const investigator = user?.name || body.investigator || 'Maintenance Tech';

    const result = await VehicleLifeService.registerFailure({
      installationId: params.id,
      failureMeter: Number(failure_meter),
      failureDatetime: failure_datetime,
      failureType: failure_type,
      symptoms,
      suspectedCause: suspected_cause,
      confirmedRootCause: confirmed_root_cause,
      investigator,
      actionTaken: action_taken,
      warrantyClaimStatus: warranty_claim_status,
      failureCost: Number(failure_cost) || 0,
      downtimeHours: Number(downtime_hours) || 0,
      supplierFeedback: supplier_feedback,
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

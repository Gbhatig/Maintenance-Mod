import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { VehicleLifeService } from '@/lib/vehicle-life-service';
import { getRequestUser, requireRole } from '@/lib/request-user';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const denied = requireRole(request, ['Admin', 'Manager', 'Maintenance', 'Supervisor', 'Operator']);
  if (denied) return denied;

  try {
    const issueTxn = await prisma.inventoryTransaction.findUnique({
      where: { id: params.id },
      include: { item: true },
    });

    if (!issueTxn) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: `Inventory issue transaction ${params.id} not found` } },
        { status: 404 }
      );
    }

    const body = await request.json();
    const {
      vehicle_id,
      position,
      serial_number,
      batch_number,
      install_meter,
      installed_at,
      notes,
    } = body;

    if (!vehicle_id) {
      return NextResponse.json(
        { error: { code: 'BAD_REQUEST', message: 'vehicle_id is required' } },
        { status: 400 }
      );
    }

    const itemId = body.item_id || issueTxn.itemId;
    if (!itemId) {
      return NextResponse.json(
        { error: { code: 'BAD_REQUEST', message: 'No item linked to this issue transaction' } },
        { status: 400 }
      );
    }

    const user = getRequestUser(request);
    const actor = user?.name || body.actor || 'Maintenance';

    const installation = await VehicleLifeService.createInstallation({
      vehicleId: vehicle_id,
      itemId,
      position,
      serialNumber: serial_number,
      batchNumber: batch_number,
      installMeter: install_meter != null ? Number(install_meter) : undefined,
      installedAt: installed_at,
      issueId: issueTxn.id,
      notes: notes || `Installed from inventory issue GRN/MRN ${issueTxn.grnNo || issueTxn.id}`,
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

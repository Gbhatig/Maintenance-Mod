import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { actorName } from '@/lib/request-user';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(_request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const wo = await prisma.workOrder.findUnique({
      where: { id },
      include: {
        machine: true,
        site: true,
        spares: {
          include: {
            item: true,
          },
        },
        downtimeEvents: true,
      },
    });

    if (!wo) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Work Order not found' } },
        { status: 404 }
      );
    }

    // Format for WorkOrderDetailDrawer compatibility
    const formatted = {
      ...wo,
      estimatedHours: wo.estimatedHrs || 0,
      actualHours: wo.actualHrs || 0,
      estimatedPartsCost: wo.spares.reduce((sum, sp) => sum + (sp.qtyRequired || 0) * 50, 0),
      actualPartsCost: wo.spares.reduce((sum, sp) => sum + (sp.qtyIssued || 0) * 50, 0),
      requiresSupervisorApproval: (wo.estimatedHrs || 0) > 8,
      partsConsumed: wo.spares.map((sp) => ({
        id: sp.id,
        quantityConsumed: sp.qtyIssued,
        totalCost: sp.qtyIssued * 50,
        part: {
          partNumber: sp.itemCode,
          name: sp.itemName,
          unitCost: 50,
        },
      })),
      downtimeEvent: wo.downtimeEvents[0]
        ? {
            eventNumber: wo.downtimeEvents[0].id.slice(0, 8),
            machines: wo.machine ? [{ machine: { code: wo.machine.name, name: wo.machine.path || wo.machine.name } }] : [],
          }
        : null,
    };

    return NextResponse.json({
      data: formatted,
      success: true,
    });
  } catch (error: any) {
    console.error('Error fetching work order by id:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const body = await request.json();
    const updatedBy = actorName(request, body.updated_by);

    const updated = await prisma.workOrder.update({
      where: { id },
      data: {
        title: body.title,
        description: body.description,
        priority: body.priority,
        status: body.status,
        assignedTo: body.assigned_to,
        estimatedHrs: body.estimated_hrs ? parseFloat(body.estimated_hrs) : undefined,
        actualHrs: body.actual_hrs ? parseFloat(body.actual_hrs) : undefined,
        rootCause: body.root_cause,
        actionTaken: body.action_taken,
        updatedBy,
      },
      include: {
        machine: true,
        spares: true,
      },
    });

    return NextResponse.json({
      success: true,
      data: updated,
    });
  } catch (error: any) {
    console.error('Error updating work order:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    await prisma.workOrder.delete({ where: { id } });

    return NextResponse.json({ success: true, message: 'Work Order deleted' });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

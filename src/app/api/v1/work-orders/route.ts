import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { actorName } from '@/lib/request-user';
import { generateWoNumber } from '@/lib/maintenance-service';

export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');
    const machineId = searchParams.get('machine_id');
    const status = searchParams.get('status');
    const woType = searchParams.get('wo_type');

    const where: any = {};
    if (siteId && siteId !== 'ALL') where.siteId = siteId;
    if (machineId) where.machineId = machineId;
    if (status && status !== 'ALL') where.status = status;
    if (woType && woType !== 'ALL') where.woType = woType;

    const workOrders = await prisma.workOrder.findMany({
      where,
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
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({
      data: workOrders,
      total: workOrders.length,
      success: true,
    });
  } catch (error: any) {
    console.error('Error fetching work orders:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const {
      site_id,
      machine_id,
      title,
      description,
      wo_type = 'CORRECTIVE',
      priority = 'MEDIUM',
      estimated_hrs,
      assigned_to,
      spares = [],
    } = body;

    if (!title || !title.trim()) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Work order title is required' } },
        { status: 400 }
      );
    }

    const woNumber = await generateWoNumber();
    const createdBy = actorName(request, body.created_by);

    const newWo = await prisma.workOrder.create({
      data: {
        woNumber,
        siteId: site_id || null,
        machineId: machine_id || null,
        title: title.trim(),
        description: description || null,
        woType: wo_type,
        priority,
        status: 'OPEN',
        estimatedHrs: estimated_hrs ? parseFloat(estimated_hrs) : null,
        assignedTo: assigned_to || null,
        createdBy,
        updatedBy: createdBy,
        spares: {
          create: spares.map((s: any) => ({
            itemId: s.item_id || null,
            itemCode: s.item_code || 'SPARE',
            itemName: s.item_name || 'Spare Part',
            qtyRequired: parseFloat(s.qty_required || 1),
            unit: s.unit || 'Pcs',
          })),
        },
      },
      include: {
        machine: true,
        site: true,
        spares: true,
      },
    });

    return NextResponse.json({
      success: true,
      data: newWo,
      message: `Work Order ${newWo.woNumber} created successfully`,
    }, { status: 201 });
  } catch (error: any) {
    console.error('Error creating work order:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

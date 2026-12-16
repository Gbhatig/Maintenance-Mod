import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/request-user';
import { prisma } from '@/lib/prisma';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Engineer', 'Supervisor', 'Maintenance']);
    if (denied) return denied;
    const { id } = params;
    const body = await request.json();
    const { params: productionParams = [] } = body;

    const created = await Promise.all(
      productionParams.map((p: any) =>
        prisma.machineProductionParam.create({
          data: {
            machineId: id,
            metricName: p.metric_name,
            unit: p.unit,
          },
        })
      )
    );

    return NextResponse.json({ data: created }, { status: 201 });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

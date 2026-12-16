import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/request-user';
import { prisma } from '@/lib/prisma';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Engineer', 'Supervisor', 'Maintenance', 'Operator']);
    if (denied) return denied;
    const { id } = params;
    const body = await request.json();
    const { parameters = [] } = body;

    const created = await Promise.all(
      parameters.map((p: any) =>
        prisma.machineParameter.create({
          data: {
            machineId: id,
            parameterName: p.parameter_name,
            minValue: p.min_value ? parseFloat(p.min_value) : null,
            maxValue: p.max_value ? parseFloat(p.max_value) : null,
            unit: p.unit || null,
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

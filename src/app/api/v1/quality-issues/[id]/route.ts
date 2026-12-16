import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { actorName, requireRole } from '@/lib/request-user';

export const dynamic = 'force-dynamic';

/** PUT /api/v1/quality-issues/[id] */
export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager', 'Engineer', 'Supervisor', 'Maintenance', 'Operator']);
    if (denied) return denied;
    const body = await request.json();
    const {
      label,
      department = 'Production',
      severity = 'Low',
      planned = false,
      tags = [],
    } = body || {};

    if (!label || !String(label).trim()) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Label is required' } },
        { status: 400 }
      );
    }

    const actor = actorName(request, body.updated_by);
    const tagsJson = JSON.stringify(Array.isArray(tags) ? tags : []);
    const isPlanned = Boolean(planned);
    const now = new Date();

    await prisma.$executeRaw`
      UPDATE quality_issues
      SET label = ${String(label).trim()},
          department = ${department},
          severity = ${severity},
          planned = ${isPlanned},
          tags = ${tagsJson},
          updated_by = ${actor},
          updated_at = ${now}
      WHERE id = ${params.id}
    `;

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

/** DELETE /api/v1/quality-issues/[id] */
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;
    await prisma.$executeRaw`UPDATE quality_issues SET is_deleted = true WHERE id = ${params.id}`;
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

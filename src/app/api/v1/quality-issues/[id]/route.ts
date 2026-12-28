import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { actorName } from '@/lib/request-user';

export const dynamic = 'force-dynamic';

/** PUT /api/v1/quality-issues/[id] */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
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
      WHERE id = ${(await params).id}
    `;

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

/** DELETE /api/v1/quality-issues/[id] */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    await prisma.$executeRaw`UPDATE quality_issues SET is_deleted = true WHERE id = ${(await params).id}`;
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

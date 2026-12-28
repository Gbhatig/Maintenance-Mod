import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { randomUUID } from 'crypto';
import { prisma } from '@/lib/prisma';
import { actorName } from '@/lib/request-user';

export const dynamic = 'force-dynamic';

/** GET /api/v1/quality-issues?site_id=...&all_sites=true */
export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');
    const allSites = searchParams.get('all_sites') === 'true';

    const rows: Array<{
      id: string;
      site_id: string | null;
      label: string;
      department: string;
      severity: string;
      planned: number | boolean;
      tags: string | null;
      created_by: string | null;
      updated_by: string | null;
      created_at: Date;
      updated_at: Date;
    }> =
      !allSites && siteId && siteId !== 'ALL'
        ? await prisma.$queryRaw`
            SELECT id, site_id, label, department, severity, planned, tags, created_by, updated_by, created_at, updated_at
            FROM quality_issues
            WHERE is_deleted = false AND (site_id = ${siteId} OR site_id IS NULL)
            ORDER BY created_at DESC
          `
        : await prisma.$queryRaw`
            SELECT id, site_id, label, department, severity, planned, tags, created_by, updated_by, created_at, updated_at
            FROM quality_issues
            WHERE is_deleted = false
            ORDER BY created_at DESC
          `;

    const data = rows.map((r) => {
      let parsedTags: string[] = [];
      try {
        parsedTags = r.tags ? JSON.parse(r.tags) : [];
      } catch {
        parsedTags = r.tags ? [r.tags] : [];
      }
      return {
        id: r.id,
        site_id: r.site_id,
        label: r.label,
        department: r.department,
        severity: r.severity,
        planned: Boolean(r.planned),
        tags: parsedTags,
        created_by: r.created_by,
        updated_by: r.updated_by,
        created_at: r.created_at,
        updated_at: r.updated_at,
      };
    });

    return NextResponse.json({ data });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

/** POST /api/v1/quality-issues — creates one or multiple CTQ labels at once */
export async function POST(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const {
      labels,
      label,
      department = 'Production',
      severity = 'Low',
      planned = false,
      tags = [],
      site_id = null,
    } = body || {};

    const labelList: string[] = Array.isArray(labels)
      ? labels.map((l: any) => String(l || '').trim()).filter(Boolean)
      : label && String(label).trim()
        ? [String(label).trim()]
        : [];

    if (labelList.length === 0) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'At least one label is required' } },
        { status: 400 }
      );
    }

    const actor = actorName(request, body.created_by);
    const tagsJson = JSON.stringify(Array.isArray(tags) ? tags : []);
    const isPlanned = Boolean(planned);
    const resolvedSiteId = site_id && site_id !== 'ALL' ? site_id : null;
    const now = new Date();
    const createdIds: string[] = [];

    for (const lbl of labelList) {
      const id = randomUUID();
      await prisma.$executeRaw`
        INSERT INTO quality_issues (id, site_id, label, department, severity, planned, tags, created_by, updated_by, is_deleted, created_at, updated_at)
        VALUES (${id}, ${resolvedSiteId}, ${lbl}, ${department}, ${severity}, ${isPlanned}, ${tagsJson}, ${actor}, ${actor}, false, ${now}, ${now})
      `;
      createdIds.push(id);
    }

    return NextResponse.json({ success: true, count: createdIds.length, ids: createdIds }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

/** DELETE /api/v1/quality-issues?ids=id1,id2 — bulk soft delete */
export async function DELETE(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const idsParam = new URL(request.url).searchParams.get('ids') || '';
    const ids = idsParam.split(',').map((s) => s.trim()).filter(Boolean);
    if (ids.length === 0) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'ids query param is required' } },
        { status: 400 }
      );
    }
    for (const id of ids) {
      await prisma.$executeRaw`UPDATE quality_issues SET is_deleted = true WHERE id = ${id}`;
    }
    return NextResponse.json({ success: true, deletedCount: ids.length });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

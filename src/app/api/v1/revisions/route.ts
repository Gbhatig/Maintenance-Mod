import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { listDocumentRevisions } from '@/lib/revision-service';

export const dynamic = 'force-dynamic';

/** GET /api/v1/revisions?doc_type=...&doc_id=... */
export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const docType = searchParams.get('doc_type');
    const docId = searchParams.get('doc_id');

    if (!docType || !docId) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'doc_type and doc_id are required' } },
        { status: 400 }
      );
    }

    const data = await listDocumentRevisions(prisma, docType, docId);
    return NextResponse.json({ data });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

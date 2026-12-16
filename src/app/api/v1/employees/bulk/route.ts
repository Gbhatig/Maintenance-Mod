import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/request-user';

export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['Admin']);
    if (denied) return denied;
    const jobId = `job_${Math.random().toString(36).substring(2, 8)}`;
    return NextResponse.json(
      {
        job_id: jobId,
        status_url: `/api/v1/jobs/${jobId}`,
        message: 'Bulk employee import job created asynchronously',
      },
      { status: 202 }
    );
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

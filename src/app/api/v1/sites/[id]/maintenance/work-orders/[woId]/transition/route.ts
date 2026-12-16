import { NextRequest } from 'next/server';
import { requireRole } from '@/lib/request-user';
import { POST as handler } from '@/app/api/v1/work-orders/[id]/transition/route';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string; woId: string } }
) {
    const denied = requireRole(request, ['Admin', 'Manager', 'Engineer', 'Supervisor', 'Maintenance', 'Operator']);
    if (denied) return denied;
  return handler(request, { params: { id: params.woId || params.id } });
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

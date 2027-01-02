import { NextRequest } from 'next/server';
import { authorize } from '@/lib/access';
import { POST as handler } from '@/app/api/v1/work-orders/[id]/consume-parts/route';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; woId: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  return handler(request, { params: Promise.resolve({ id: (await params).woId }) });
}

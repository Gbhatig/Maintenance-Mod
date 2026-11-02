import { NextRequest } from 'next/server';
import { POST as handler } from '@/app/api/v1/work-orders/[id]/consume-parts/route';

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string; woId: string } }
) {
  return handler(request, { params: { id: params.woId || params.id } });
}

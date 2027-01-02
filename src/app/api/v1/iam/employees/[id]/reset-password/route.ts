import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authorize, refuseManaging } from '@/lib/access';
import { resetEmployeePassword } from '@/lib/employee-provisioning-service';
import { actorName } from '@/lib/request-user';

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const refused = await refuseManaging(request, { targetId: (await params).id });
    if (refused) return refused;
    const result = await resetEmployeePassword(prisma, { employeeUserId: (await params).id, actor: actorName(request) });
    return NextResponse.json({ data: result });
  } catch (error: any) {
    return NextResponse.json({ error: { code: 'SERVER_ERROR', message: error.message } }, { status: 500 });
  }
}

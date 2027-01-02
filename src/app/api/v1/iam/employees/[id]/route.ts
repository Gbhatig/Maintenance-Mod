import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authorize, refuseManaging } from '@/lib/access';
import { updateEmployeeAccount } from '@/lib/employee-provisioning-service';
import { actorName, getRequestUser } from '@/lib/request-user';

/** PATCH { status?: 'ACTIVE' | 'INACTIVE', role_template_code? } */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = await authorize(request);
  if (denied) return denied;
  const invalid = (message: string) =>
    NextResponse.json({ error: { code: 'VALIDATION_ERROR', message } }, { status: 400 });
  try {
    if (getRequestUser(request)?.id === (await params).id) {
      return invalid('You cannot disable yourself or change your own role. Ask another administrator.');
    }
    const body = await request.json().catch(() => ({}));
    if (body.status !== undefined && !['ACTIVE', 'INACTIVE'].includes(body.status)) {
      return invalid('status must be ACTIVE or INACTIVE');
    }
    const refused = await refuseManaging(request, { targetId: (await params).id, roleCode: body.role_template_code });
    if (refused) return refused;
    await updateEmployeeAccount(prisma, {
      employeeUserId: (await params).id,
      status: body.status,
      roleTemplateCode: body.role_template_code,
      actor: actorName(request),
    });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: { code: 'SERVER_ERROR', message: error.message } }, { status: 500 });
  }
}

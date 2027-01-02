import { NextRequest, NextResponse } from 'next/server';
import { authorize, refuseManaging, withoutPassword } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { updateEmployeePermissions } from '@/lib/employee-provisioning-service';
import { ERP_MODULES } from '@/lib/iam-constants';
import { actorName, getRequestUser } from '@/lib/request-user';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const user = await prisma.employeeUser.findUnique({
      where: { id: (await params).id },
      include: {
        employee: { select: { id: true, name: true, email: true, mobile: true } },
        site: { select: { id: true, code: true, name: true } },
        roleTemplate: true,
        permissionGrants: {
          where: { isDeleted: false },
          orderBy: { moduleKey: 'asc' },
        },
        auditLogs: {
          where: { isDeleted: false },
          orderBy: { createdAt: 'desc' },
          take: 25,
        },
      },
    });

    if (!user || user.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Employee IAM profile not found' } },
        { status: 404 }
      );
    }

    return NextResponse.json({ data: withoutPassword(user) });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const { site_id, patches } = body || {};

    if (getRequestUser(request)?.id === (await params).id) {
      return NextResponse.json(
        { error: { code: 'FORBIDDEN', message: 'You cannot change your own permissions. Ask another administrator.' } },
        { status: 403 }
      );
    }

    if (!Array.isArray(patches) || patches.length === 0) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'patches array is required.' } },
        { status: 400 }
      );
    }

    const known = (p: any) => p?.flags && typeof p.flags === 'object' && ERP_MODULES.some((m) => m.key === p.moduleKey);
    if (!patches.every(known)) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Every patch needs a known moduleKey and its flags.' } },
        { status: 400 }
      );
    }

    const refused = await refuseManaging(request, { targetId: (await params).id, siteId: site_id || undefined, patches });
    if (refused) return refused;

    const updatedGrants = await updateEmployeePermissions(prisma, {
      employeeUserId: (await params).id,
      siteId: site_id || undefined,
      patches,
      actor: actorName(request),
    });

    const auditLogs = await prisma.accessAuditLog.findMany({
      where: { employeeUserId: (await params).id, isDeleted: false },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return NextResponse.json({
      success: true,
      data: {
        grants: updatedGrants,
        auditLogs,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

import { apiErrorResponse } from '@/lib/api-error';
import { withoutSecrets } from '@/lib/sanitize';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { updateEmployeePermissions } from '@/lib/employee-provisioning-service';
import { actorName, requireRole } from '@/lib/request-user';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const user = await prisma.employeeUser.findUnique({
      where: { id: params.id },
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

    return NextResponse.json({ data: withoutSecrets(user) });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin']);
    if (denied) return denied;
    const body = await request.json();
    const { site_id, patches } = body || {};

    if (!Array.isArray(patches) || patches.length === 0) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'patches array is required.' } },
        { status: 400 }
      );
    }

    const updatedGrants = await updateEmployeePermissions(prisma, {
      employeeUserId: params.id,
      siteId: site_id || undefined,
      patches,
      actor: actorName(request),
    });

    const auditLogs = await prisma.accessAuditLog.findMany({
      where: { employeeUserId: params.id, isDeleted: false },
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
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

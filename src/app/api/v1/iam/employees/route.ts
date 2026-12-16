import { apiErrorResponse } from '@/lib/api-error';
import { withoutSecrets } from '@/lib/sanitize';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createAndProvisionEmployee } from '@/lib/employee-provisioning-service';
import { actorName, requireRole } from '@/lib/request-user';

export async function GET(request: NextRequest) {
  try {
    const siteId = new URL(request.url).searchParams.get('site_id');
    const where: any = { isDeleted: false };
    if (siteId && siteId !== 'ALL') {
      where.siteId = siteId;
    }

    const users = await prisma.employeeUser.findMany({
      where,
      include: {
        employee: {
          select: { id: true, name: true, email: true, mobile: true },
        },
        site: {
          select: { id: true, code: true, name: true },
        },
        roleTemplate: {
          select: { id: true, code: true, name: true, baselineGrants: true },
        },
        permissionGrants: {
          where: { isDeleted: false },
          orderBy: { moduleKey: 'asc' },
        },
        auditLogs: {
          where: { isDeleted: false },
          orderBy: { createdAt: 'desc' },
          take: 15,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ data: withoutSecrets(users) });
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const denied = requireRole(request, ['Admin']);
    if (denied) return denied;
    const body = await request.json();
    const {
      name,
      email,
      mobile,
      site_id,
      department,
      department_id,
      role_id,
      role_template_code,
      employee_id,
      warehouse_ids,
    } = body || {};

    const trimmedMobile = mobile ? String(mobile).trim() : '';
    if (!name?.trim() || !trimmedMobile || !site_id || !department?.trim() || !role_template_code) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'name, mobile, site_id, department, and role_template_code are required.',
          },
        },
        { status: 400 }
      );
    }

    if (!/^\d{10}$/.test(trimmedMobile)) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Mobile Number must be exactly 10 digits.',
          },
        },
        { status: 400 }
      );
    }

    const result = await createAndProvisionEmployee(prisma, {
      name: name.trim(),
      email: email || null,
      mobile: trimmedMobile,
      siteId: site_id,
      department: department.trim(),
      departmentId: department_id || null,
      roleId: role_id || null,
      roleTemplateCode: role_template_code,
      employeeId: employee_id || null,
      warehouseIds: Array.isArray(warehouse_ids) ? warehouse_ids : undefined,
      actor: actorName(request),
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          employeeUser: withoutSecrets(result.employeeUser),
          roleTemplate: result.roleTemplate,
          temporaryPassword: result.temporaryPassword,
          grants: result.grants,
        },
      },
      { status: 201 }
    );
  } catch (error: any) {
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

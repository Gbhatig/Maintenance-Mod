import { NextRequest, NextResponse } from 'next/server';
import { authorize, refuseRemovingEmployee } from '@/lib/access';
import { prisma } from '@/lib/prisma';

/** Someone who has left must not be able to sign in. */
const disableLogin = (employeeId: string) =>
  prisma.employeeUser.updateMany({ where: { employeeId }, data: { status: 'INACTIVE' } });

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const body = await request.json();
    const {
      name,
      mobile,
      email,
      department_id,
      role_id,
      site_ids = [],
      warehouse_ids = [],
      landing_page = 'DEFAULT',
      status = 'ACTIVE',
    } = body;

    const fieldsErr: Record<string, string> = {};
    if (!name || !name.trim()) fieldsErr.name = 'Name is required';
    if (!department_id) fieldsErr.department_id = 'Department is required';
    if (!role_id) fieldsErr.role_id = 'Role is required';

    const trimmedMobile = mobile ? String(mobile).trim() : '';
    if (!trimmedMobile) {
      fieldsErr.mobile = 'Mobile Number is required';
    } else if (!/^\d{10}$/.test(trimmedMobile)) {
      fieldsErr.mobile = 'Mobile Number must be exactly 10 digits';
    }

    if (!Array.isArray(site_ids) || site_ids.length === 0) {
      fieldsErr.site_ids = 'At least one Site must be assigned';
    }

    if (Object.keys(fieldsErr).length > 0) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'One or more fields are invalid.',
            fields: fieldsErr,
          },
        },
        { status: 400 }
      );
    }

    if (status !== 'ACTIVE') {
      const refused = await refuseRemovingEmployee(request, id);
      if (refused) return refused;
    }

    // Delete existing junction relations
    await prisma.employeeSite.deleteMany({ where: { employeeId: id } });
    await prisma.employeeWarehouse.deleteMany({ where: { employeeId: id } });

    const updated = await prisma.employee.update({
      where: { id },
      data: {
        name: name.trim(),
        mobile: trimmedMobile,
        email: email || null,
        departmentId: department_id,
        roleId: role_id,
        landingPage: landing_page,
        status,
        sites: {
          create: site_ids.map((sId: string) => ({ siteId: sId })),
        },
        warehouses: {
          create: warehouse_ids.map((wId: string) => ({ warehouseId: wId })),
        },
      },
      include: {
        department: true,
        role: true,
        sites: { include: { site: true } },
        warehouses: { include: { warehouse: true } },
      },
    });

    if (status !== 'ACTIVE') await disableLogin(id);

    return NextResponse.json(updated);
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const refused = await refuseRemovingEmployee(request, id);
    if (refused) return refused;
    await prisma.employee.update({
      where: { id },
      data: { isDeleted: true },
    });
    await disableLogin(id);
    return new NextResponse(null, { status: 204 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

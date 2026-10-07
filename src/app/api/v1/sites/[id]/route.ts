import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;
    const body = await request.json();
    const {
      name,
      code,
      city,
      state,
      country = 'IN',
      gst_no,
      address,
      invoice_address,
      delivery_address,
      email_id,
      email,
      status = 'ACTIVE',
      is_global,
      parent_site_id,
    } = body;

    const fieldsErr: Record<string, string> = {};
    if (!name || !name.trim()) fieldsErr.name = 'Name is required';
    if (!city || !city.trim()) fieldsErr.city = 'City is required';
    if (!state || !state.trim()) fieldsErr.state = 'State is required';

    const resolvedEmail = (email_id || email || '').trim();
    if (resolvedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail)) {
      fieldsErr.email_id = 'Please enter a valid email address';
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

    // If making this site global, reset other sites' isGlobal flag
    if (is_global === true) {
      await prisma.site.updateMany({
        where: { id: { not: id }, isGlobal: true },
        data: { isGlobal: false },
      });
      // Link other sites to this site as their parent site
      await prisma.site.updateMany({
        where: { id: { not: id }, isDeleted: false },
        data: { parentSiteId: id },
      });
    }

    const resolvedAddress = address || delivery_address || invoice_address || null;

    const updateData: any = {
      name: name.trim(),
      code: code || undefined,
      city: city.trim(),
      state: state.trim(),
      country: (country || 'IN').toUpperCase(),
      gstNo: gst_no ? gst_no.trim() : null,
      address: resolvedAddress,
      invoiceAddress: invoice_address ? invoice_address.trim() : null,
      deliveryAddress: delivery_address ? delivery_address.trim() : null,
      emailId: resolvedEmail || null,
      status,
    };

    if (is_global !== undefined) {
      updateData.isGlobal = Boolean(is_global);
      if (is_global) {
        updateData.parentSiteId = null;
      }
    }

    if (parent_site_id !== undefined && !is_global) {
      updateData.parentSiteId = parent_site_id || null;
    }

    const updated = await prisma.site.update({
      where: { id },
      data: updateData,
    });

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
  { params }: { params: { id: string } }
) {
  try {
    const { id } = params;

    const site = await prisma.site.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            warehouses: true,
            employees: true,
            machines: true,
          },
        },
      },
    });

    if (!site || site.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Site not found' } },
        { status: 404 }
      );
    }

    const warehousesCount = site._count.warehouses;
    const employeesCount = site._count.employees;
    const machinesCount = site._count.machines;

    if (warehousesCount > 0 || employeesCount > 0 || machinesCount > 0) {
      return NextResponse.json(
        {
          error: {
            code: 'HAS_DEPENDENTS',
            message: `Site has ${warehousesCount} warehouses, ${employeesCount} employees, and ${machinesCount} machines assigned. Reassign or delete them before deleting this site.`,
            dependents: {
              warehouses: warehousesCount,
              employees: employeesCount,
              machines: machinesCount,
            },
          },
        },
        { status: 409 }
      );
    }

    // Soft delete
    await prisma.site.update({
      where: { id },
      data: { isDeleted: true },
    });

    return new NextResponse(null, { status: 204 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

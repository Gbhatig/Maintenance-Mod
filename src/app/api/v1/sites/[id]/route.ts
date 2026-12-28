import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { postMovement } from '@/lib/stock-service';
import { actorName, resolvePermissionContext } from '@/lib/request-user';
import { PermissionError } from '@/lib/employee-provisioning-service';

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
      site_type,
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

    if (site_type !== undefined) {
      const normalizedSiteType = ['HQ', 'CENTRAL', 'SUB_SITE'].includes(site_type) ? site_type : 'SUB_SITE';
      updateData.siteType = normalizedSiteType;
      if (normalizedSiteType === 'HQ') {
        updateData.isGlobal = true;
        updateData.parentSiteId = null;
      }
    }

    if (is_global !== undefined) {
      updateData.isGlobal = Boolean(is_global);
      if (is_global) {
        updateData.parentSiteId = null;
      }
    }

    if (parent_site_id !== undefined && !is_global) {
      updateData.parentSiteId = parent_site_id || null;
    }

    let updated;
    try {
      updated = await prisma.site.update({
        where: { id },
        data: updateData,
      });
    } catch (updateErr: any) {
      if (String(updateErr?.message || '').includes('Unknown argument `siteType`') && updateData.siteType) {
        const nextType = updateData.siteType;
        const { siteType: _ignored, ...restData } = updateData;
        updated = await prisma.site.update({ where: { id }, data: restData });
        await prisma.$executeRaw`UPDATE sites SET site_type = ${nextType} WHERE id = ${id}`;
        (updated as any).siteType = nextType;
      } else {
        throw updateErr;
      }
    }

    return NextResponse.json(updated);
  } catch (error: any) {
    if (error instanceof PermissionError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }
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
    const force = new URL(request.url).searchParams.get('force') === 'true';

    const site = await prisma.site.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            warehouses: { where: { isDeleted: false } },
            employees: { where: { employee: { isDeleted: false } } },
            machines: { where: { isDeleted: false } },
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

    if (!force && (warehousesCount > 0 || employeesCount > 0 || machinesCount > 0)) {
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

    const actor = actorName(request);
    const permissionContext = resolvePermissionContext(request, {
      siteId: id,
      moduleKey: 'MASTERS_SITES',
      capability: 'canDelete',
    });

    await prisma.$transaction(async (tx) => {
      if (force) {
        const activeWarehouses = await tx.warehouse.findMany({
          where: { siteId: id, isDeleted: false },
          select: { id: true },
        });

        for (const wh of activeWarehouses) {
          const stockedRows = await tx.liveInventory.findMany({
            where: { warehouseId: wh.id, currentStock: { gt: 0 } },
          });
          for (const inv of stockedRows) {
            await postMovement(tx, {
              itemId: inv.itemId,
              warehouseId: wh.id,
              stage: inv.stage,
              qtyChange: -inv.currentStock,
              movementType: 'ADJUSTMENT',
              refType: 'LIVE_INVENTORY',
              refId: inv.id,
              reason: `Site "${site.name}" deactivated`,
              actor,
              permissionContext,
            });
          }
        }

        await tx.warehouse.updateMany({
          where: { siteId: id, isDeleted: false },
          data: { isDeleted: true },
        });
        await tx.machine.updateMany({
          where: { siteId: id, isDeleted: false },
          data: { isDeleted: true },
        });
        await tx.employeeSite.deleteMany({
          where: { siteId: id },
        });
      }

      await tx.site.updateMany({
        where: { parentSiteId: id },
        data: { parentSiteId: null },
      });

      await tx.site.update({
        where: { id },
        data: { isDeleted: true },
      });
    });

    return new NextResponse(null, { status: 204 });
  } catch (error: any) {
    if (error instanceof PermissionError) {
      return NextResponse.json(
        { error: { code: error.code, message: error.message } },
        { status: error.status }
      );
    }
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

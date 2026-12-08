import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1', 10);
    const pageSize = parseInt(searchParams.get('page_size') || '25', 10);
    const sortBy = searchParams.get('sort_by') || 'name';
    const sortDir = searchParams.get('sort_dir') === 'desc' ? 'desc' : 'asc';

    const qCity = searchParams.get('q_city');
    const qName = searchParams.get('q_name');

    const whereClause: any = { isDeleted: false };
    if (qCity) whereClause.city = { contains: qCity };
    if (qName) whereClause.name = { contains: qName };

    const total = await prisma.site.count({ where: whereClause });
    const sites = await prisma.site.findMany({
      where: whereClause,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { [sortBy]: sortDir },
      include: {
        warehouses: { where: { isDeleted: false } },
        parentSite: { select: { id: true, name: true, code: true } },
        subSites: { where: { isDeleted: false }, select: { id: true, name: true, code: true } },
        _count: {
          select: {
            employees: { where: { employee: { isDeleted: false } } },
            machines: { where: { isDeleted: false } },
            subSites: { where: { isDeleted: false } },
          },
        },
      },
    });

    const data = sites.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      address: s.address,
      invoice_address: s.invoiceAddress,
      delivery_address: s.deliveryAddress,
      city: s.city,
      state: s.state,
      country: s.country,
      gst_no: s.gstNo,
      email_id: s.emailId,
      email: s.emailId,
      timezone: s.timezone,
      status: s.status,
      is_global: s.isGlobal,
      isGlobal: s.isGlobal,
      parent_site_id: s.parentSiteId,
      parent_site: s.parentSite,
      sub_sites: s.subSites || [],
      created_at: s.createdAt,
      updated_at: s.updatedAt,
      warehouses: s.warehouses || [],
      warehouses_count: s.warehouses.length, // derived from isDeleted:false filtered array
      employees_count: s._count.employees,
      machines_count: s._count.machines,
      sub_sites_count: s._count.subSites,
    }));

    return NextResponse.json({
      data,
      meta: {
        page,
        page_size: pageSize,
        total,
        total_pages: Math.ceil(total / pageSize),
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      name,
      address,
      invoice_address,
      delivery_address,
      city,
      state,
      country = 'IN',
      gst_no,
      email_id,
      email,
      is_global = false,
      parent_site_id,
    } = body;

    // Field Validation
    const fieldsErr: Record<string, string> = {};
    if (!name || !name.trim()) fieldsErr.name = 'Name is required';
    if (!city || !city.trim()) fieldsErr.city = 'City is required';
    if (!state || !state.trim()) fieldsErr.state = 'State is required';
    if (!country || country.length !== 2) fieldsErr.country = 'Must be a valid ISO-3166 alpha-2 code';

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

    // Check case-insensitive duplicate name
    const existing = await prisma.site.findFirst({
      where: {
        name: { equals: name.trim() },
        isDeleted: false,
      },
    });

    if (existing) {
      return NextResponse.json(
        {
          error: {
            code: 'DUPLICATE',
            message: 'A site with this name already exists.',
          },
        },
        { status: 409 }
      );
    }

    // If making this site global, reset any other site's isGlobal flag
    if (is_global) {
      await prisma.site.updateMany({
        where: { isGlobal: true },
        data: { isGlobal: false },
      });
    }

    // Generate site code STE-000X
    const count = await prisma.site.count();
    const code = `STE-${String(count + 1).padStart(4, '0')}`;

    const resolvedAddress = address || delivery_address || invoice_address || null;

    // If not global, link parentSiteId to the current global site if available
    let resolvedParentSiteId = parent_site_id || null;
    if (!is_global && !resolvedParentSiteId) {
      const currentGlobal = await prisma.site.findFirst({ where: { isGlobal: true, isDeleted: false } });
      if (currentGlobal) {
        resolvedParentSiteId = currentGlobal.id;
      }
    }

    const site = await prisma.site.create({
      data: {
        code,
        name: name.trim(),
        address: resolvedAddress,
        invoiceAddress: invoice_address ? invoice_address.trim() : null,
        deliveryAddress: delivery_address ? delivery_address.trim() : null,
        city: city.trim(),
        state: state.trim(),
        country: country.toUpperCase(),
        gstNo: gst_no ? gst_no.trim() : null,
        emailId: resolvedEmail || null,
        isGlobal: Boolean(is_global),
        parentSiteId: is_global ? null : resolvedParentSiteId,
      },
    });

    return NextResponse.json(site, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

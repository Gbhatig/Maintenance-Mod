import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q');
    const siteId = searchParams.get('site_id');

    const where: any = { isDeleted: false };

    // Check if siteId is a Global Site
    let isGlobalSite = false;
    if (siteId && siteId !== 'ALL') {
      const siteRec = await prisma.site.findUnique({
        where: { id: siteId },
        select: { id: true, isGlobal: true },
      });
      isGlobalSite = Boolean(siteRec?.isGlobal);

      // Only filter by siteId if caller is NOT a Global Site
      if (!isGlobalSite) {
        where.siteId = siteId;
      }
    }

    if (q) {
      where.OR = [
        { code: { contains: q } },
        { name: { contains: q } },
        { gstin: { contains: q } },
      ];
    }

    const vendors = await prisma.vendor.findMany({
      where,
      include: {
        site: {
          select: {
            id: true,
            name: true,
            code: true,
            isGlobal: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const data = vendors.map((v) => ({
      id: v.id,
      code: v.code,
      name: v.name,
      site_id: v.siteId,
      siteId: v.siteId,
      site_name: v.site?.name || null,
      site_code: v.site?.code || null,
      is_global_site: Boolean(v.site?.isGlobal),
      site: v.site,
      contactPerson: v.contactPerson,
      contact_person: v.contactPerson,
      email: v.email,
      phone: v.phone,
      gstin: v.gstin,
      pan: v.pan,
      address: v.address,
      city: v.city,
      state: v.state,
      paymentTerms: v.paymentTerms,
      payment_terms: v.paymentTerms,
      currency: v.currency,
      status: v.status,
      createdAt: v.createdAt,
      updatedAt: v.updatedAt,
    }));

    return NextResponse.json({ data });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const {
      code,
      name,
      site_id,
      contact_person,
      email,
      phone,
      gstin,
      pan,
      address,
      city,
      state,
      payment_terms,
      currency,
    } = body;

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Vendor name is required' } },
        { status: 400 }
      );
    }

    if (!state || !state.trim()) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'State is required for Indian tax compliance' } },
        { status: 400 }
      );
    }

    if (!site_id) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Site selection is required' } },
        { status: 400 }
      );
    }

    const count = await prisma.vendor.count();
    const vendorCode =
      code && code.trim()
        ? code.trim().toUpperCase()
        : `VND-${String(count + 1).padStart(4, '0')}`;

    const vendor = await prisma.vendor.create({
      data: {
        code: vendorCode,
        name: name.trim(),
        siteId: site_id || null,
        contactPerson: contact_person?.trim() || null,
        email: email?.trim() || null,
        phone: phone?.trim() || null,
        gstin: gstin?.trim() || null,
        pan: pan?.trim() || null,
        address: address?.trim() || null,
        city: city?.trim() || null,
        state: state?.trim() || null,
        paymentTerms: payment_terms?.trim() || null,
        currency: currency?.trim() || 'INR',
      },
    });

    return NextResponse.json(vendor, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

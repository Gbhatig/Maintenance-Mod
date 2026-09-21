import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q');

    const where: any = { isDeleted: false };
    if (q) {
      where.OR = [
        { code: { contains: q } },
        { name: { contains: q } },
        { gstin: { contains: q } },
      ];
    }

    const vendors = await prisma.vendor.findMany({
      where,
      orderBy: { name: 'asc' },
    });

    return NextResponse.json({ data: vendors });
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
      code,
      name,
      contact_person,
      email,
      phone,
      gstin,
      pan,
      address,
      city,
      state,
      payment_terms = 'Net 30 Days',
      currency = 'INR',
    } = body;

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Vendor name is required' } },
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
        contactPerson: contact_person?.trim() || null,
        email: email?.trim() || null,
        phone: phone?.trim() || null,
        gstin: gstin?.trim() || null,
        pan: pan?.trim() || null,
        address: address?.trim() || null,
        city: city?.trim() || null,
        state: state?.trim() || null,
        paymentTerms: payment_terms?.trim() || 'Net 30 Days',
        currency: currency || 'INR',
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

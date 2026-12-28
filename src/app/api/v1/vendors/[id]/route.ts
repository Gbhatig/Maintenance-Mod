import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    const vendor = await prisma.vendor.findUnique({
      where: { id },
      include: {
        purchaseOrders: {
          select: {
            id: true,
            poNumber: true,
            status: true,
            poTotal: true,
            issueDate: true,
          },
        },
      },
    });

    if (!vendor || vendor.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Vendor not found' } },
        { status: 404 }
      );
    }

    return NextResponse.json({ data: vendor });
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
    const { id } = await params;
    const body = await request.json();
    const {
      name,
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
      status,
    } = body;

    const existing = await prisma.vendor.findUnique({ where: { id } });
    if (!existing || existing.isDeleted) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Vendor not found' } },
        { status: 404 }
      );
    }

    if (name !== undefined && !name.trim()) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Vendor name cannot be empty' } },
        { status: 400 }
      );
    }

    if (state !== undefined && !state.trim()) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'State cannot be empty' } },
        { status: 400 }
      );
    }

    const updated = await prisma.vendor.update({
      where: { id },
      data: {
        ...(name && { name: name.trim() }),
        ...(contact_person !== undefined && { contactPerson: contact_person?.trim() || null }),
        ...(email !== undefined && { email: email?.trim() || null }),
        ...(phone !== undefined && { phone: phone?.trim() || null }),
        ...(gstin !== undefined && { gstin: gstin?.trim()?.toUpperCase() || null }),
        ...(pan !== undefined && { pan: pan?.trim()?.toUpperCase() || null }),
        ...(address !== undefined && { address: address?.trim() || null }),
        ...(city !== undefined && { city: city?.trim() || null }),
        ...(state !== undefined && { state: state?.trim() || null }),
        ...(payment_terms !== undefined && { paymentTerms: payment_terms?.trim() || 'Net 30 Days' }),
        ...(currency !== undefined && { currency: currency || 'INR' }),
        ...(status !== undefined && { status }),
      },
    });

    return NextResponse.json({ data: updated });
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
    const existing = await prisma.vendor.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: { code: 'NOT_FOUND', message: 'Vendor not found' } },
        { status: 404 }
      );
    }

    // Soft delete
    await prisma.vendor.update({
      where: { id },
      data: { isDeleted: true },
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

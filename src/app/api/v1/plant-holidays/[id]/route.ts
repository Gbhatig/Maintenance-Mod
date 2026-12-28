import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id } = await params;
    await prisma.plantHoliday.delete({
      where: { id },
    });
    return NextResponse.json({ success: true, message: 'Holiday deleted successfully' });
  } catch (error: any) {
    console.error('Error in DELETE /api/v1/plant-holidays/[id]:', error);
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
    const { name, date, type, description, site_id } = body;

    const data: any = {};
    if (name) data.name = name.trim();
    if (date) data.date = new Date(date);
    if (type) data.type = type;
    if (description !== undefined) data.description = description?.trim() || null;
    if (site_id !== undefined) data.siteId = site_id && site_id !== 'ALL' ? site_id : null;

    const updated = await prisma.plantHoliday.update({
      where: { id },
      data,
      include: { site: true },
    });

    return NextResponse.json({ data: updated, success: true });
  } catch (error: any) {
    console.error('Error in PUT /api/v1/plant-holidays/[id]:', error);
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

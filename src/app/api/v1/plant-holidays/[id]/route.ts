import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { requireRole } from '@/lib/request-user';
import { prisma } from '@/lib/prisma';

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;
    const { id } = params;
    await prisma.plantHoliday.delete({
      where: { id },
    });
    return NextResponse.json({ success: true, message: 'Holiday deleted successfully' });
  } catch (error: any) {
    console.error('Error in DELETE /api/v1/plant-holidays/[id]:', error);
    return apiErrorResponse(error);
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const denied = requireRole(request, ['Admin', 'Manager']);
    if (denied) return denied;
    const { id } = params;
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
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

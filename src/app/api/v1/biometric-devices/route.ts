import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { actorName } from '@/lib/request-user';

/** List registered terminals with when they last checked in. */
export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const siteId = request.nextUrl.searchParams.get('site_id');
    const where: any = {};
    if (siteId && siteId !== 'ALL') where.siteId = siteId;

    const devices = await prisma.biometricDevice.findMany({
      where,
      include: { site: { select: { id: true, code: true, name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json({ data: devices, total: devices.length, success: true });
  } catch (error: any) {
    return NextResponse.json({ error: { code: 'SERVER_ERROR', message: error.message } }, { status: 500 });
  }
}

/** Register a terminal. Body: { serial_no, name, site_id, model? } */
export async function POST(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { serial_no, name, site_id, model } = await request.json();
    if (!serial_no || !name || !site_id) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'serial_no, name and site_id are required' } },
        { status: 400 }
      );
    }

    const device = await prisma.biometricDevice.create({
      data: {
        serialNo: String(serial_no).trim(),
        name,
        siteId: site_id,
        model: model || null,
        createdBy: actorName(request),
      },
    });
    return NextResponse.json({ data: device, success: true }, { status: 201 });
  } catch (error: any) {
    if (error?.code === 'P2002') {
      return NextResponse.json(
        { error: { code: 'DUPLICATE', message: 'A device with this serial number is already registered' } },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: { code: 'SERVER_ERROR', message: error.message } }, { status: 500 });
  }
}

/** Enable or disable a terminal. Body: { id, is_active } */
export async function PATCH(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { id, is_active } = await request.json();
    if (!id || typeof is_active !== 'boolean') {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'id and is_active (boolean) are required' } },
        { status: 400 }
      );
    }
    const device = await prisma.biometricDevice.update({ where: { id }, data: { isActive: is_active } });
    return NextResponse.json({ data: device, success: true });
  } catch (error: any) {
    return NextResponse.json({ error: { code: 'SERVER_ERROR', message: error.message } }, { status: 500 });
  }
}

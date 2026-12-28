import { NextRequest, NextResponse } from 'next/server';
import { authorize } from '@/lib/access';
import { prisma } from '@/lib/prisma';
import { listNotifications, markNotificationRead } from '@/lib/notification-service';

export const dynamic = 'force-dynamic';

/** GET /api/v1/notifications */
export async function GET(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { searchParams } = new URL(request.url);
    const siteId = searchParams.get('site_id');
    const targetRole = searchParams.get('target_role');
    const unreadOnly = searchParams.get('unread_only') === 'true';

    const data = await listNotifications(prisma, { siteId, targetRole, unreadOnly });
    return NextResponse.json({ data });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

/** PATCH /api/v1/notifications — Body: { id } */
export async function PATCH(request: NextRequest) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    if (!body?.id) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'id is required' } },
        { status: 400 }
      );
    }
    const updated = await markNotificationRead(prisma, body.id);
    return NextResponse.json({ success: true, data: updated });
  } catch (error: any) {
    return NextResponse.json(
      { error: { code: 'SERVER_ERROR', message: error.message } },
      { status: 500 }
    );
  }
}

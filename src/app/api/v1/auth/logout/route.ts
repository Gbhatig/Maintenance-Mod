import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { getRequestUser } from '@/lib/request-user';
import { clientIp } from '@/lib/login-throttle';
import { recordAuditLog, requestUserAgent } from '@/lib/audit-log';

async function recordLogoutEvent(request: NextRequest) {
  const actor = getRequestUser(request);
  if (!actor?.id) return;
  await recordAuditLog(prisma, {
    entityName: 'USER_SESSION',
    entityId: actor.id,
    action: 'LOGOUT',
    actorId: actor.id,
    diff: {
      name: actor.name,
      role: actor.role,
      ip: clientIp(request.headers),
      userAgent: requestUserAgent(request.headers),
    },
  });
}

function clearedLogoutResponse() {
  const response = NextResponse.json({ success: true, message: 'Logged out successfully' });
  response.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}

export async function POST(request: NextRequest) {
  await recordLogoutEvent(request);
  return clearedLogoutResponse();
}

export async function GET(request: NextRequest) {
  await recordLogoutEvent(request);
  return clearedLogoutResponse();
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

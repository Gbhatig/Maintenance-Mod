import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
  ACCESS_TTL_SECONDS,
  AuthConfigError,
  REFRESH_TTL_SECONDS,
  SESSION_COOKIE,
  signToken,
  verifyToken,
} from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const refreshToken = body.refresh_token || request.headers.get('x-refresh-token');

    if (!refreshToken) {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'refresh_token is required' } },
        { status: 400 }
      );
    }

    const claims = await verifyToken(refreshToken, 'refresh');
    if (!claims) {
      return NextResponse.json(
        { error: { code: 'UNAUTHORIZED', message: 'Invalid or expired refresh token' } },
        { status: 401 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: claims.sub },
      include: {
        employee: {
          include: {
            role: true,
            sites: { include: { site: true } },
            warehouses: { include: { warehouse: true } },
          },
        },
      },
    });

    if (!user || user.isLocked) {
      return NextResponse.json(
        { error: { code: 'UNAUTHORIZED', message: 'User account is locked or inactive' } },
        { status: 401 }
      );
    }

    const employee = user.employee;
    const siteIds = employee?.sites.map((s) => s.siteId) || [];
    const warehouseIds = employee?.warehouses.map((w) => w.warehouseId) || [];

    // Permission checks use employee_users.id, not users.id. Carry it in the token
    // so the middleware can pass it on (see lib/request-user.ts).
    const employeeLogin = employee
      ? await prisma.employeeUser?.findUnique({ where: { employeeId: employee.id }, select: { id: true } })
      : null;

    const newClaims = {
      ...(employeeLogin ? { eid: employeeLogin.id } : {}),
      sub: user.id,
      username: user.username,
      name: employee?.name || user.username,
      role: employee?.role.name || '',
    };

    const newAccessToken = await signToken({ ...newClaims, typ: 'access' }, ACCESS_TTL_SECONDS);
    const newRefreshToken = await signToken({ ...newClaims, typ: 'refresh' }, REFRESH_TTL_SECONDS);

    const response = NextResponse.json({
      data: {
        access_token: newAccessToken,
        refresh_token: newRefreshToken,
        user: {
          id: user.id,
          username: user.username,
          employee_id: employee?.id,
          name: employee?.name,
          role: employee?.role.name,
          site_ids: siteIds,
          warehouse_ids: warehouseIds,
          landing_page: employee?.landingPage || 'DEFAULT',
        },
      },
    });

    response.cookies.set(SESSION_COOKIE, newAccessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.AUTH_COOKIE_SECURE === 'true',
      path: '/',
      maxAge: ACCESS_TTL_SECONDS,
    });

    return response;
  } catch (error: any) {
    if (error instanceof AuthConfigError) {
      return NextResponse.json(
        { error: { code: 'AUTH_NOT_CONFIGURED', message: 'Auth not configured' } },
        { status: 500 }
      );
    }
    return apiErrorResponse(error, 'Authentication service is temporarily unavailable. Please try again.');
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

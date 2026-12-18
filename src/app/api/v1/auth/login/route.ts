import { apiErrorResponse } from '@/lib/api-error';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { verifyPassword } from '@/lib/password';
import {
  ACCESS_TTL_SECONDS,
  AuthConfigError,
  REFRESH_TTL_SECONDS,
  SESSION_COOKIE,
  signToken,
} from '@/lib/auth';
import { clientIp, loginRetryAfterSeconds, recordLoginFailure, recordLoginSuccess } from '@/lib/login-throttle';
import { recordAuditLog, requestUserAgent } from '@/lib/audit-log';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { error: { code: 'VALIDATION_ERROR', message: 'Request body must be valid JSON' } },
        { status: 400 }
      );
    }
    const { username, password } = body;

    const fields: Record<string, string> = {};
    if (!username) fields.username = 'Username is required';
    if (!password) fields.password = 'Password is required';
    if (Object.keys(fields).length > 0) {
      return NextResponse.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: fields.username || fields.password,
            fields,
          },
        },
        { status: 400 }
      );
    }

    const ip = clientIp(request.headers);
    const retryAfter = loginRetryAfterSeconds(String(username), ip);
    if (retryAfter > 0) {
      return NextResponse.json(
        {
          error: {
            code: 'TOO_MANY_ATTEMPTS',
            message: `Too many failed sign-in attempts. Try again in ${Math.ceil(retryAfter / 60)} minute(s).`,
          },
        },
        { status: 429, headers: { 'Retry-After': String(retryAfter) } }
      );
    }

    const invalid = () => {
      recordLoginFailure(String(username), ip);
      return NextResponse.json(
        {
          error: {
            code: 'UNAUTHORIZED',
            message: 'Invalid username or password',
          },
        },
        { status: 401 }
      );
    };

    const user = await prisma.user.findFirst({
      where: { username },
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

    if (!user) return invalid();

    const employee = user.employee;
    const siteIds = employee?.sites.map((s) => s.siteId) || [];
    const sitesSummary =
      employee?.sites
        .map((s) => s.site)
        .filter((s): s is NonNullable<typeof s> => Boolean(s && !s.isDeleted))
        .map((s) => ({ id: s.id, code: s.code, name: s.name, site_type: s.siteType })) || [];
    const warehouseIds = employee?.warehouses.map((w) => w.warehouseId) || [];
    const sessionMeta = {
      username: user.username,
      name: employee?.name || user.username,
      role: employee?.role?.name || '',
      employeeId: employee?.id || null,
      empCode: employee?.empCode || null,
      siteIds,
      sites: sitesSummary,
      warehouseIds,
      ip,
      userAgent: requestUserAgent(request.headers),
    };

    if (user.isLocked) {
      await recordAuditLog(prisma, {
        entityName: 'USER_SESSION',
        entityId: user.id,
        action: 'LOGIN_LOCKED',
        actorId: user.id,
        diff: { ...sessionMeta, reason: 'Account is locked' },
      });
      return NextResponse.json(
        { error: { code: 'ACCOUNT_LOCKED', message: 'This account is locked. Contact an administrator.' } },
        { status: 403 }
      );
    }

    if (user.passwordHash) {
      if (!(await verifyPassword(String(password), user.passwordHash))) {
        await recordAuditLog(prisma, {
          entityName: 'USER_SESSION',
          entityId: user.id,
          action: 'LOGIN_FAILED',
          actorId: user.id,
          diff: { ...sessionMeta, reason: 'Invalid password' },
        });
        return invalid();
      }
    } else if (process.env.AUTH_ALLOW_PASSWORDLESS === 'true') {
      // Legacy behaviour for accounts that never had a password set. Insecure: use only while migrating.
      console.warn(`[auth] ${username} signed in without a password (AUTH_ALLOW_PASSWORDLESS=true)`);
    } else {
      console.warn(
        `[auth] ${username} has no password set. Run "npm run user:set-password -- ${username} <password>" to set one.`
      );
      await recordAuditLog(prisma, {
        entityName: 'USER_SESSION',
        entityId: user.id,
        action: 'LOGIN_FAILED',
        actorId: user.id,
        diff: { ...sessionMeta, reason: 'Password not configured' },
      });
      return invalid();
    }

    recordLoginSuccess(String(username));
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    await recordAuditLog(prisma, {
      entityName: 'USER_SESSION',
      entityId: user.id,
      action: 'LOGIN',
      actorId: user.id,
      diff: sessionMeta,
    });

    // Permission checks use employee_users.id, not users.id. Carry it in the token
    // so the middleware can pass it on (see lib/request-user.ts).
    const employeeLogin = employee
      ? await prisma.employeeUser?.findUnique({ where: { employeeId: employee.id }, select: { id: true } })
      : null;

    const claims = {
      ...(employeeLogin ? { eid: employeeLogin.id } : {}),
      sub: user.id,
      username: user.username,
      name: employee?.name || user.username,
      role: employee?.role.name || '',
    };
    const accessToken = await signToken({ ...claims, typ: 'access' }, ACCESS_TTL_SECONDS);
    const refreshToken = await signToken({ ...claims, typ: 'refresh' }, REFRESH_TTL_SECONDS);

    const response = NextResponse.json({
      data: {
        access_token: accessToken,
        refresh_token: refreshToken,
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

    // The browser app relies on this cookie, so pages and fetch calls need no changes.
    // Set AUTH_COOKIE_SECURE=true when the app is served over HTTPS.
    response.cookies.set(SESSION_COOKIE, accessToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.AUTH_COOKIE_SECURE === 'true',
      path: '/',
      maxAge: ACCESS_TTL_SECONDS,
    });

    return response;
  } catch (error: any) {
    if (error instanceof AuthConfigError) {
      console.error('[auth] configuration error:', error.message);
      return NextResponse.json(
        { error: { code: 'AUTH_NOT_CONFIGURED', message: 'Sign-in is not configured on the server (AUTH_SECRET).' } },
        { status: 500 }
      );
    }
    return apiErrorResponse(error, 'Authentication service is temporarily unavailable. Please try again.');
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

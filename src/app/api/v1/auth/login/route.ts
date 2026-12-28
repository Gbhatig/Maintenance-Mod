import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { verifyPassword } from '@/lib/password';
import { AuthConfigError } from '@/lib/auth';
import { setSession } from '@/lib/session';

const MAX_FAILURES = 8;
const WINDOW_MS = 15 * 60 * 1000;
const failures = new Map<string, { count: number; until: number }>();

const fail = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status });

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const username = String(body?.username || '').trim().toLowerCase();
    const password = String(body?.password || '');
    if (!username || !password) return fail(400, 'VALIDATION_ERROR', 'Enter your username and password.');

    const now = Date.now();
    failures.forEach((f, key) => {
      if (f.until < now) failures.delete(key);
    });
    const previous = failures.get(username);
    if (previous && previous.count >= MAX_FAILURES) {
      return fail(429, 'TOO_MANY_ATTEMPTS', 'Too many wrong attempts. Try again in 15 minutes.');
    }
    // Counted before the slow password check, so parallel guesses cannot slip past the limit.
    failures.set(username, { count: (previous?.count || 0) + 1, until: now + WINDOW_MS });

    const user = await prisma.employeeUser.findUnique({
      where: { username },
      include: { employee: true, roleTemplate: true },
    });
    const correct = user ? await verifyPassword(password, user.passwordHash) : false;
    if (!user || !correct || user.isDeleted || user.employee?.isDeleted) {
      return fail(401, 'UNAUTHORIZED', 'Wrong username or password.');
    }
    if (user.status !== 'ACTIVE') {
      return fail(403, 'ACCOUNT_DISABLED', 'This account is disabled. Ask your administrator.');
    }
    failures.delete(username);

    return await setSession(NextResponse.json({ data: { must_change_password: user.mustResetPassword } }), user);
  } catch (error: any) {
    if (error instanceof AuthConfigError) {
      console.error('[auth] configuration error:', error.message);
      return fail(500, 'AUTH_NOT_CONFIGURED', 'Sign-in is not configured on the server (AUTH_SECRET).');
    }
    console.error('[auth] sign-in failed:', error);
    return fail(500, 'SERVER_ERROR', 'Sign-in failed. Please try again.');
  }
}

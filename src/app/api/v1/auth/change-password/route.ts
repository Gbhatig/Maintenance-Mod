import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { loadAccount } from '@/lib/access';
import { hashPassword, verifyPassword } from '@/lib/password';
import { setSession } from '@/lib/session';

const fail = (status: number, message: string) =>
  NextResponse.json({ error: { code: status === 401 ? 'UNAUTHORIZED' : 'VALIDATION_ERROR', message } }, { status });

export async function POST(request: NextRequest) {
  const account = await loadAccount(request);
  if (!account) return fail(401, 'Please sign in again.');

  const body = await request.json().catch(() => ({}));
  const current = String(body?.current_password || '');
  const next = String(body?.new_password || '');
  if (!(await verifyPassword(current, account.passwordHash))) return fail(400, 'Your current password is wrong.');
  if (next.length < 8) return fail(400, 'The new password needs at least 8 characters.');
  if (next === current) return fail(400, 'Choose a password different from the current one.');

  const user = await prisma.employeeUser.update({
    where: { id: account.id },
    data: { passwordHash: await hashPassword(next), mustResetPassword: false },
    include: { employee: true, roleTemplate: true },
  });
  return setSession(NextResponse.json({ success: true }), user);
}

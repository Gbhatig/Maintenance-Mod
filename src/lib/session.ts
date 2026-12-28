import { NextResponse } from 'next/server';
import { ACCESS_TTL_SECONDS, SESSION_COOKIE, signToken } from './auth';
import { passwordVersion } from './access';

interface SessionUser {
  id: string;
  username: string;
  passwordHash: string;
  employee?: { name: string } | null;
  roleTemplate: { code: string };
}

export async function setSession(response: NextResponse, user: SessionUser) {
  const token = await signToken(
    {
      sub: user.id,
      username: user.username,
      name: user.employee?.name || user.username,
      role: user.roleTemplate.code,
      pv: passwordVersion(user.passwordHash),
      typ: 'access',
    },
    ACCESS_TTL_SECONDS
  );
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.AUTH_COOKIE_SECURE === 'true',
    path: '/',
    maxAge: ACCESS_TTL_SECONDS,
  });
  return response;
}

/**
 * Signed session tokens (HS256 JWT) using only Web Crypto, so the same code
 * runs in the login route (Node) and in middleware (Edge runtime).
 *
 * Environment:
 *   AUTH_SECRET  — at least 16 characters; REQUIRED in production.
 */

export const SESSION_COOKIE = 'mm_session';
export const ACCESS_TTL_SECONDS = 8 * 60 * 60; // 8 hours

/**
 * Sign-in is required in production unless AUTH_ENFORCE=false.
 * In development and tests it is off unless AUTH_ENFORCE=true.
 */
export function authEnforced(): boolean {
  const flag = process.env.AUTH_ENFORCE;
  return flag ? flag !== 'false' : process.env.NODE_ENV === 'production';
}

export interface TokenClaims {
  sub: string; // user id
  username: string;
  name: string;
  role: string; // role template code, e.g. STORE_KEEPER
  pv?: string; // password version, see lib/access.ts
  typ: 'access' | 'refresh';
  iat: number;
  exp: number;
}

export class AuthConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthConfigError';
  }
}

function getSecret(): string | null {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 16) return secret;
  // Convenience for local development only. Never used in production.
  if (process.env.NODE_ENV !== 'production') return 'dev-only-insecure-secret-change-me';
  return null;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function hmacKey(secret: string, usage: 'sign' | 'verify'): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);
}

export async function signToken(
  claims: Omit<TokenClaims, 'iat' | 'exp'>,
  ttlSeconds: number
): Promise<string> {
  const secret = getSecret();
  if (!secret) {
    throw new AuthConfigError('AUTH_SECRET is not set (needs at least 16 characters)');
  }

  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payload = toBase64Url(
    encoder.encode(JSON.stringify({ ...claims, iat: now, exp: now + ttlSeconds }))
  );
  const data = `${header}.${payload}`;
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret, 'sign'), encoder.encode(data));
  return `${data}.${toBase64Url(new Uint8Array(signature))}`;
}

/** Returns the claims when the token is genuine, unexpired and of the expected type; otherwise null. */
export async function verifyToken(
  token: string,
  expectedType: 'access' | 'refresh' = 'access'
): Promise<TokenClaims | null> {
  try {
    const secret = getSecret();
    if (!secret) return null;

    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, payload, signature] = parts;

    const head = JSON.parse(decoder.decode(fromBase64Url(header)));
    if (head.alg !== 'HS256') return null;

    const valid = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(secret, 'verify'),
      fromBase64Url(signature) as unknown as BufferSource,
      encoder.encode(`${header}.${payload}`)
    );
    if (!valid) return null;

    const claims = JSON.parse(decoder.decode(fromBase64Url(payload))) as TokenClaims;
    if (claims.typ !== expectedType) return null;
    if (typeof claims.exp !== 'number' || claims.exp <= Math.floor(Date.now() / 1000)) return null;
    if (!claims.sub) return null;
    return claims;
  } catch {
    return null;
  }
}

/**
 * Slows down password guessing on /api/v1/auth/login.
 *
 * After MAX_FAILURES wrong passwords for the same username (or from the same IP)
 * inside WINDOW_MS, further attempts are refused with 429 until the window passes.
 * A successful sign-in clears the username's counter.
 *
 * Kept in memory: enough for one server process. With several instances behind a
 * load balancer, move this to a shared store (database or Redis).
 */

const MAX_FAILURES = Number(process.env.LOGIN_MAX_FAILURES || 8);
const WINDOW_MS = Number(process.env.LOGIN_LOCK_WINDOW_MS || 15 * 60 * 1000);
const MAX_KEYS = 10_000;

type Entry = { count: number; firstAt: number };
const failures = new Map<string, Entry>();

function live(key: string, now: number): Entry | undefined {
  const e = failures.get(key);
  if (e && now - e.firstAt > WINDOW_MS) {
    failures.delete(key);
    return undefined;
  }
  return e;
}

function keysFor(username: string, ip: string | null): string[] {
  const keys = [`u:${username.trim().toLowerCase()}`];
  // Per-IP limit is looser, so many staff behind one office IP are not blocked together.
  if (ip) keys.push(`ip:${ip}`);
  return keys;
}

function limitFor(key: string): number {
  return key.startsWith('ip:') ? MAX_FAILURES * 5 : MAX_FAILURES;
}

/** Seconds until another attempt is allowed, or 0 if the attempt may go ahead. */
export function loginRetryAfterSeconds(username: string, ip: string | null, now = Date.now()): number {
  let wait = 0;
  for (const key of keysFor(username, ip)) {
    const e = live(key, now);
    if (e && e.count >= limitFor(key)) {
      wait = Math.max(wait, Math.ceil((e.firstAt + WINDOW_MS - now) / 1000));
    }
  }
  return wait;
}

export function recordLoginFailure(username: string, ip: string | null, now = Date.now()): void {
  if (failures.size > MAX_KEYS) failures.clear(); // crude memory cap under a flood
  for (const key of keysFor(username, ip)) {
    const e = live(key, now);
    if (e) e.count += 1;
    else failures.set(key, { count: 1, firstAt: now });
  }
}

export function recordLoginSuccess(username: string): void {
  failures.delete(`u:${username.trim().toLowerCase()}`);
}

/** Best-effort client IP from proxy headers. */
export function clientIp(headers: Headers): string | null {
  const fwd = headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim() || null;
  return headers.get('x-real-ip');
}

/** For tests. */
export function resetLoginThrottle(): void {
  failures.clear();
}

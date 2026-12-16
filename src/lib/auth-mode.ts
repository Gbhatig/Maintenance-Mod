/**
 * Sign-in is required by default. Set AUTH_ENFORCE=false only for local
 * development or while migrating accounts; with it off, anyone who can reach
 * the server can read and change everything.
 *
 * No imports, so the Edge middleware can use it too.
 */
export function isAuthEnforced(): boolean {
  return (process.env.AUTH_ENFORCE ?? 'true').trim().toLowerCase() !== 'false';
}

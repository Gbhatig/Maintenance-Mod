import type { NextRequest } from 'next/server';
import { authEnforced, getRequestUser } from './request-user';

export interface CallerSite {
  id: string;
  name: string;
  siteType: string;
  isGlobal: boolean;
}

export type CallerSites =
  /** No verified identity (AUTH_ENFORCE off): the server cannot know the caller's site. */
  | { kind: 'unknown' }
  /** Admins are not tied to a site. */
  | { kind: 'admin' }
  /** Sites the signed-in employee is assigned to, read from the database. */
  | { kind: 'user'; sites: CallerSite[] };

/**
 * Resolve the caller's sites on the server, from the verified session.
 * Never use a site id sent in the request body for authorisation decisions.
 */
export async function getCallerSites(request: NextRequest, db: any): Promise<CallerSites> {
  if (!authEnforced()) return { kind: 'unknown' };
  const user = getRequestUser(request);
  if (!user) return { kind: 'user', sites: [] };
  if ((user.role || '').toLowerCase() === 'admin') return { kind: 'admin' };

  const row = await db.user.findUnique({
    where: { id: user.id },
    select: {
      employee: {
        select: {
          sites: {
            select: { site: { select: { id: true, name: true, siteType: true, isGlobal: true, isDeleted: true } } },
          },
        },
      },
    },
  });
  const sites: CallerSite[] = (row?.employee?.sites || [])
    .map((s: any) => s.site)
    .filter((s: any) => s && !s.isDeleted)
    .map((s: any) => ({ id: s.id, name: s.name, siteType: s.siteType || 'SUB_SITE', isGlobal: Boolean(s.isGlobal) }));
  return { kind: 'user', sites };
}

/** First of the caller's sites whose type is in `types` (global sites count as HQ). */
export function findCallerSite(sites: CallerSite[], types: string[]): CallerSite | undefined {
  return sites.find((s) => types.includes(s.siteType) || (s.isGlobal && types.includes('HQ')));
}

import type { NextRequest } from 'next/server';
import { authEnforced, getRequestUser } from './request-user';
import { isSuperAdminRole } from './roles';

export interface CallerSite {
  id: string;
  name: string;
  siteType: string;
  isGlobal: boolean;
}

export type CallerSites =
  /** No verified identity (AUTH_ENFORCE off): the server cannot know the caller's site. */
  | { kind: 'unknown' }
  /** Only SUPER_ADMIN is not tied to a dedicated site. */
  | { kind: 'admin' }
  /** Dedicated sites the signed-in employee is assigned to, read from the database. */
  | { kind: 'user'; sites: CallerSite[] };

/**
 * Resolve the caller's role and dedicated sites on the server from the database.
 * Never use a site id or role sent in the request body for authorisation decisions.
 */
export async function getCallerSites(request: NextRequest, db: any): Promise<CallerSites> {
  if (!authEnforced()) return { kind: 'unknown' };
  const user = getRequestUser(request);
  if (!user) return { kind: 'user', sites: [] };

  const row = await db.user.findUnique({
    where: { id: user.id },
    select: {
      employee: {
        select: {
          id: true,
          role: { select: { name: true } },
          sites: {
            select: { site: { select: { id: true, name: true, isGlobal: true, isDeleted: true } } },
          },
        },
      },
    },
  });

  let employeeUser: any = row?.employee?.employeeUser ?? null;
  if (!employeeUser && row?.employee?.id && db.employeeUser) {
    try {
      employeeUser = await db.employeeUser.findUnique({
        where: { employeeId: row.employee.id },
        select: {
          roleTemplate: { select: { code: true } },
          site: { select: { id: true, name: true, isGlobal: true, isDeleted: true } },
        },
      });
    } catch {
      employeeUser = null;
    }
  }

  const dbRole = row?.employee?.role?.name || employeeUser?.roleTemplate?.code || user.role;
  if (isSuperAdminRole(dbRole)) return { kind: 'admin' };

  const siteMap = new Map<string, CallerSite>();
  for (const entry of row?.employee?.sites || []) {
    const s = entry?.site;
    if (s && !s.isDeleted) {
      siteMap.set(s.id, {
        id: s.id,
        name: s.name,
        siteType: s.siteType || 'SUB_SITE',
        isGlobal: Boolean(s.isGlobal),
      });
    }
  }
  const primaryIamSite = employeeUser?.site;
  if (primaryIamSite && !primaryIamSite.isDeleted && !siteMap.has(primaryIamSite.id)) {
    siteMap.set(primaryIamSite.id, {
      id: primaryIamSite.id,
      name: primaryIamSite.name,
      siteType: primaryIamSite.siteType || 'SUB_SITE',
      isGlobal: Boolean(primaryIamSite.isGlobal),
    });
  }

  return { kind: 'user', sites: Array.from(siteMap.values()) };
}

/** First of the caller's sites whose type is in `types` (global sites count as HQ). */
export function findCallerSite(sites: CallerSite[], types: string[]): CallerSite | undefined {
  return sites.find((s) => types.includes(s.siteType) || (s.isGlobal && types.includes('HQ')));
}

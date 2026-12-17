import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { apiErrorResponse } from '@/lib/api-error';
import { withoutSecrets } from '@/lib/sanitize';
import { findCallerSite, getCallerSites } from '@/lib/caller-sites';
import { requireRole } from '@/lib/request-user';
import { parseAuditJson, type AuditSource, type UnifiedAuditEvent } from '@/lib/audit-log';

function parseDateParam(raw: string | null, endOfDay = false): Date | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return null;
  // If user passed YYYY-MM-DD for `to`, include the entire day
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    d.setUTCHours(23, 59, 59, 999);
  }
  return d;
}

function clampInt(raw: string | null, fallback: number, min: number, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min) return fallback;
  return Math.min(max, Math.floor(n));
}

export async function GET(request: NextRequest) {
  try {
    // Audit logs include who signed in, from which IP and device. Shop-floor Operators
    // (read-only) cannot see them; other roles see only their own sites (below).
    const denied = requireRole(request, ['Admin', 'Manager', 'Supervisor', 'Storekeeper']);
    if (denied) return denied;

    const { searchParams } = new URL(request.url);
    const requestedSiteId = searchParams.get('site_id');
    const sourceFilter = (searchParams.get('source') || 'ALL').toUpperCase() as 'ALL' | AuditSource;
    const actionFilter = searchParams.get('action')?.trim().toUpperCase() || '';
    const userFilter = searchParams.get('user_id')?.trim() || '';
    const q = searchParams.get('q')?.trim().toLowerCase() || '';
    const fromDate = parseDateParam(searchParams.get('from'));
    const toDate = parseDateParam(searchParams.get('to'), true);
    const page = clampInt(searchParams.get('page'), 1, 1, 10000);
    const pageSize = clampInt(searchParams.get('page_size'), 50, 1, 200);

    // Site isolation when AUTH_ENFORCE is enabled for non-Admin, non-Central/HQ users
    let allowedSiteIds: string[] | null = null;
    const callerSites = await getCallerSites(request, prisma);
    if (callerSites.kind === 'user') {
      const hasGlobalOrCentral = Boolean(findCallerSite(callerSites.sites, ['CENTRAL', 'HQ']));
      if (!hasGlobalOrCentral) {
        allowedSiteIds = callerSites.sites.map((s) => s.id);
        if (requestedSiteId && requestedSiteId !== 'ALL' && !allowedSiteIds.includes(requestedSiteId)) {
          return NextResponse.json(
            { error: { code: 'FORBIDDEN', message: 'You do not have access to audit logs for this site.' } },
            { status: 403 }
          );
        }
      }
    }

    const activeSiteFilter = requestedSiteId && requestedSiteId !== 'ALL' ? requestedSiteId : null;
    const matchesSite = (siteIds: string[]) => {
      if (allowedSiteIds && !siteIds.some((id) => allowedSiteIds!.includes(id))) {
        return false;
      }
      if (activeSiteFilter) {
        return siteIds.includes(activeSiteFilter);
      }
      return true;
    };

    const createdAtFilter: any = {};
    if (fromDate) createdAtFilter.gte = fromDate;
    if (toDate) createdAtFilter.lte = toDate;
    const hasDateFilter = Object.keys(createdAtFilter).length > 0;

    // 1. Load user directory (never select passwordHash) + IAM profiles + warehouses for site mapping
    const [users, iamUsers, warehouses] = await Promise.all([
      prisma.user.findMany({
        select: {
          id: true,
          username: true,
          employeeId: true,
          lastLoginAt: true,
          isLocked: true,
          createdAt: true,
          employee: {
            select: {
              id: true,
              empCode: true,
              name: true,
              email: true,
              status: true,
              role: { select: { name: true } },
              department: { select: { name: true } },
              sites: {
                select: {
                  site: { select: { id: true, code: true, name: true, siteType: true, isDeleted: true } },
                },
              },
            },
          },
        },
        orderBy: [{ lastLoginAt: 'desc' }, { username: 'asc' }],
      }),
      prisma.employeeUser.findMany({
        where: { isDeleted: false },
        select: {
          id: true,
          employeeId: true,
          siteId: true,
          status: true,
          site: { select: { id: true, code: true, name: true, siteType: true, isDeleted: true } },
        },
      }),
      prisma.warehouse.findMany({
        select: {
          id: true,
          name: true,
          code: true,
          siteId: true,
          site: { select: { id: true, code: true, name: true, siteType: true } },
        },
      }),
    ]);

    const iamByEmployeeId = new Map<string, (typeof iamUsers)[number]>();
    for (const iu of iamUsers) {
      if (iu.employeeId) iamByEmployeeId.set(iu.employeeId, iu);
    }

    const warehouseById = new Map<string, (typeof warehouses)[number]>();
    for (const w of warehouses) warehouseById.set(w.id, w);

    const userSitesByUserId = new Map<
      string,
      Array<{ id: string; code?: string | null; name: string; site_type?: string | null }>
    >();
    for (const u of users) {
      const siteMap = new Map<string, { id: string; code?: string | null; name: string; site_type?: string | null }>();
      for (const es of u.employee?.sites || []) {
        if (es.site && !es.site.isDeleted) {
          siteMap.set(es.site.id, {
            id: es.site.id,
            code: es.site.code,
            name: es.site.name,
            site_type: es.site.siteType,
          });
        }
      }
      const iamMatch = u.employeeId ? iamByEmployeeId.get(u.employeeId) : undefined;
      if (iamMatch?.site && !iamMatch.site.isDeleted) {
        siteMap.set(iamMatch.site.id, {
          id: iamMatch.site.id,
          code: iamMatch.site.code,
          name: iamMatch.site.name,
          site_type: iamMatch.site.siteType,
        });
      }
      userSitesByUserId.set(u.id, Array.from(siteMap.values()));
    }

    // 2. Load raw audit sources in parallel (cap each source to keep responses fast)
    const shouldFetchSession = sourceFilter === 'ALL' || sourceFilter === 'SESSION';
    const shouldFetchIam = sourceFilter === 'ALL' || sourceFilter === 'IAM';
    const shouldFetchStock = sourceFilter === 'ALL' || sourceFilter === 'STOCK';

    const [sessionRows, iamAuditRows, stockRows]: [any[], any[], any[]] = await Promise.all([
      prisma.auditLog.findMany({
        where: hasDateFilter ? { createdAt: createdAtFilter } : undefined,
        select: {
          id: true,
          entityName: true,
          entityId: true,
          action: true,
          actorId: true,
          diff: true,
          createdAt: true,
          actor: {
            select: {
              id: true,
              username: true,
              employee: {
                select: {
                  id: true,
                  empCode: true,
                  name: true,
                  role: { select: { name: true } },
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
      shouldFetchIam
        ? prisma.accessAuditLog.findMany({
            where: {
              isDeleted: false,
              ...(hasDateFilter ? { createdAt: createdAtFilter } : {}),
            },
            select: {
              id: true,
              employeeUserId: true,
              siteId: true,
              action: true,
              actor: true,
              beforeState: true,
              afterState: true,
              createdAt: true,
              site: { select: { id: true, code: true, name: true, siteType: true } },
              employeeUser: {
                select: {
                  id: true,
                  employeeCode: true,
                  username: true,
                  employeeId: true,
                  employee: { select: { name: true } },
                },
              },
            },
            orderBy: { createdAt: 'desc' },
            take: 300,
          })
        : Promise.resolve([]),
      shouldFetchStock
        ? prisma.stockLedger.findMany({
            where: hasDateFilter ? { createdAt: createdAtFilter } : undefined,
            select: {
              id: true,
              itemId: true,
              warehouseId: true,
              stage: true,
              movementType: true,
              qtyChange: true,
              balanceAfter: true,
              refType: true,
              refId: true,
              refNo: true,
              reason: true,
              actor: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'desc' },
            take: 300,
          })
        : Promise.resolve([]),
    ]);

    // Compute per-user login stats from sessionRows
    const loginCountByUser = new Map<string, number>();
    const lastIpByUser = new Map<string, string>();
    for (const row of sessionRows) {
      if (row.action === 'LOGIN') {
        loginCountByUser.set(row.actorId, (loginCountByUser.get(row.actorId) || 0) + 1);
        if (!lastIpByUser.has(row.actorId)) {
          const parsed = parseAuditJson(row.diff);
          if (parsed.ip) lastIpByUser.set(row.actorId, String(parsed.ip));
        }
      }
    }

    // Build unified events list
    const allEvents: UnifiedAuditEvent[] = [];

    if (shouldFetchSession) {
      for (const row of sessionRows) {
        const diff = parseAuditJson(row.diff);
        const actorSites = userSitesByUserId.get(row.actorId) || [];
        const diffSites: Array<{ id: string; code?: string | null; name: string; site_type?: string | null }> =
          Array.isArray(diff.sites) ? diff.sites : [];
        const mergedSitesMap = new Map<string, { id: string; code?: string | null; name: string; site_type?: string | null }>();
        for (const s of [...actorSites, ...diffSites]) {
          if (s?.id) mergedSitesMap.set(s.id, s);
        }
        const sites = Array.from(mergedSitesMap.values());
        const siteIds = Array.from(
          new Set([
            ...sites.map((s) => s.id),
            ...(Array.isArray(diff.siteIds) ? diff.siteIds.map(String) : []),
          ])
        );

        const actorDisplayName = row.actor?.employee?.name || diff.name || row.actor?.username || 'Unknown';
        const username = row.actor?.username || diff.username || null;
        const role = row.actor?.employee?.role?.name || diff.role || null;

        let summary = `${actorDisplayName} (${username || 'user'})`;
        if (row.action === 'LOGIN') summary = `${actorDisplayName} signed in`;
        else if (row.action === 'LOGOUT') summary = `${actorDisplayName} signed out`;
        else if (row.action === 'LOGIN_FAILED') summary = `Failed sign-in for ${username || actorDisplayName}`;
        else if (row.action === 'LOGIN_LOCKED') summary = `Blocked sign-in (locked) for ${username || actorDisplayName}`;
        else summary = `${row.action} on ${row.entityName}`;

        allEvents.push({
          id: `session:${row.id}`,
          source: 'SESSION',
          action: row.action,
          entity_name: row.entityName,
          entity_id: row.entityId,
          actor_id: row.actorId,
          actor_name: actorDisplayName,
          actor_username: username,
          actor_role: role,
          site_ids: siteIds,
          sites,
          ip_address: diff.ip ? String(diff.ip) : null,
          summary,
          details: diff,
          created_at: row.createdAt.toISOString(),
        });
      }
    }

    if (shouldFetchIam) {
      for (const row of iamAuditRows) {
        const beforeState = parseAuditJson(row.beforeState);
        const afterState = parseAuditJson(row.afterState);
        const siteObj = row.site
          ? [{ id: row.site.id, code: row.site.code, name: row.site.name, site_type: row.site.siteType }]
          : [];
        const targetName =
          row.employeeUser?.employee?.name || row.employeeUser?.username || row.employeeUserId;
        allEvents.push({
          id: `iam:${row.id}`,
          source: 'IAM',
          action: row.action,
          entity_name: 'EMPLOYEE_IAM',
          entity_id: row.employeeUserId,
          actor_id: row.employeeUser?.employeeId || null,
          actor_name: row.actor || 'System',
          actor_username: row.employeeUser?.employeeCode || row.employeeUser?.username || null,
          actor_role: null,
          site_ids: row.siteId ? [row.siteId] : [],
          sites: siteObj,
          ip_address: null,
          summary: `${row.action.replace(/_/g, ' ')} for ${targetName} (${row.employeeUser?.employeeCode || ''})`,
          details: {
            targetEmployee: targetName,
            targetCode: row.employeeUser?.employeeCode,
            before: beforeState,
            after: afterState,
          },
          created_at: row.createdAt.toISOString(),
        });
      }
    }

    if (shouldFetchStock) {
      for (const row of stockRows) {
        const wh = warehouseById.get(row.warehouseId);
        const siteObj = wh?.site
          ? [{ id: wh.site.id, code: wh.site.code, name: wh.site.name, site_type: wh.site.siteType }]
          : [];
        const siteIds = wh?.siteId ? [wh.siteId] : [];
        allEvents.push({
          id: `stock:${row.id}`,
          source: 'STOCK',
          action: row.movementType,
          entity_name: row.refType || 'STOCK_LEDGER',
          entity_id: row.refId || row.id,
          actor_id: null,
          actor_name: row.actor || 'system',
          actor_username: null,
          actor_role: null,
          site_ids: siteIds,
          sites: siteObj,
          ip_address: null,
          summary: `${row.movementType} (${Number(row.qtyChange) >= 0 ? '+' : ''}${Number(row.qtyChange)}) at ${wh?.name || row.warehouseId}${row.refNo ? ` · ${row.refNo}` : ''}`,
          details: {
            warehouse: wh?.name || row.warehouseId,
            stage: row.stage,
            qtyChange: Number(row.qtyChange),
            balanceAfter: Number(row.balanceAfter),
            refNo: row.refNo,
            reason: row.reason,
          },
          created_at: row.createdAt.toISOString(),
        });
      }
    }

    // Filter events by site, action, user, search
    const filteredEvents = allEvents
      .filter((ev) => matchesSite(ev.site_ids))
      .filter((ev) => (!actionFilter ? true : ev.action.toUpperCase() === actionFilter))
      .filter((ev) => {
        if (!userFilter) return true;
        const uf = userFilter.toLowerCase();
        return (
          ev.actor_id === userFilter ||
          (ev.actor_username && ev.actor_username.toLowerCase() === uf) ||
          ev.actor_name.toLowerCase().includes(uf)
        );
      })
      .filter((ev) => {
        if (!q) return true;
        const siteNames = ev.sites.map((s) => `${s.name} ${s.code || ''}`).join(' ').toLowerCase();
        return (
          ev.actor_name.toLowerCase().includes(q) ||
          (ev.actor_username && ev.actor_username.toLowerCase().includes(q)) ||
          ev.action.toLowerCase().includes(q) ||
          ev.summary.toLowerCase().includes(q) ||
          (ev.ip_address && ev.ip_address.toLowerCase().includes(q)) ||
          siteNames.includes(q)
        );
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    // Build filtered user directory for "Logged-in Users by Site"
    const directoryUsers = users
      .map((u) => {
        const sites = userSitesByUserId.get(u.id) || [];
        const iamMatch = u.employeeId ? iamByEmployeeId.get(u.employeeId) : undefined;
        return {
          id: u.id,
          username: u.username,
          name: u.employee?.name || u.username,
          emp_code: u.employee?.empCode || null,
          email: u.employee?.email || null,
          role: u.employee?.role?.name || 'User',
          department: u.employee?.department?.name || null,
          is_locked: u.isLocked,
          status: u.isLocked ? 'LOCKED' : iamMatch?.status || u.employee?.status || 'ACTIVE',
          last_login_at: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
          last_login_ip: lastIpByUser.get(u.id) || null,
          login_count: loginCountByUser.get(u.id) || 0,
          sites,
        };
      })
      .filter((u) => {
        const sIds = u.sites.map((s) => s.id);
        if (allowedSiteIds && !sIds.some((id) => allowedSiteIds!.includes(id))) return false;
        if (activeSiteFilter && !sIds.includes(activeSiteFilter)) return false;
        if (!q) return true;
        const siteText = u.sites.map((s) => `${s.name} ${s.code || ''}`).join(' ').toLowerCase();
        return (
          u.name.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          (u.emp_code && u.emp_code.toLowerCase().includes(q)) ||
          u.role.toLowerCase().includes(q) ||
          siteText.includes(q)
        );
      });

    const total = filteredEvents.length;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const safePage = Math.min(page, totalPages);
    const pagedEvents = filteredEvents.slice((safePage - 1) * pageSize, safePage * pageSize);

    const summary = {
      total_events: total,
      session_events: filteredEvents.filter((e) => e.source === 'SESSION').length,
      iam_events: filteredEvents.filter((e) => e.source === 'IAM').length,
      stock_events: filteredEvents.filter((e) => e.source === 'STOCK').length,
      users_count: directoryUsers.length,
      logged_in_users_count: directoryUsers.filter((u) => Boolean(u.last_login_at)).length,
      failed_logins_count: filteredEvents.filter(
        (e) => e.action === 'LOGIN_FAILED' || e.action === 'LOGIN_LOCKED'
      ).length,
    };

    return NextResponse.json(
      withoutSecrets({
        data: {
          events: pagedEvents,
          users: directoryUsers,
          summary,
        },
        meta: {
          page: safePage,
          page_size: pageSize,
          total,
          total_pages: totalPages,
        },
      })
    );
  } catch (error: any) {
    console.error('Error in GET /api/v1/audit-logs:', error);
    return apiErrorResponse(error);
  }
}

// Always read live data; never pre-render this route at build time.
export const dynamic = 'force-dynamic';

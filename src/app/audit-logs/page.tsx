'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  History,
  RefreshCw,
  Search,
  Download,
  ShieldCheck,
  Users,
  LogIn,
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  X,
  CheckCircle2,
  Lock,
  Activity,
} from 'lucide-react';
import { useSiteContext } from '@/context/SiteContext';

interface AuditSiteBadge {
  id: string;
  code?: string | null;
  name: string;
  site_type?: string | null;
}

interface AuditEventRow {
  id: string;
  source: 'SESSION' | 'IAM' | 'STOCK';
  action: string;
  entity_name: string;
  entity_id: string;
  actor_id: string | null;
  actor_name: string;
  actor_username: string | null;
  actor_role: string | null;
  site_ids: string[];
  sites: AuditSiteBadge[];
  ip_address: string | null;
  summary: string;
  details: Record<string, any>;
  created_at: string;
}

interface AuditUserRow {
  id: string;
  username: string;
  name: string;
  emp_code: string | null;
  email: string | null;
  role: string;
  department: string | null;
  is_locked: boolean;
  status: string;
  last_login_at: string | null;
  last_login_ip: string | null;
  login_count: number;
  sites: AuditSiteBadge[];
}

interface AuditSummary {
  total_events: number;
  session_events: number;
  iam_events: number;
  stock_events: number;
  users_count: number;
  logged_in_users_count: number;
  failed_logins_count: number;
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function actionBadgeClass(action: string, source: string): string {
  const a = action.toUpperCase();
  if (a === 'LOGIN') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (a === 'LOGOUT') return 'bg-slate-100 text-slate-700 border-slate-200';
  if (a === 'LOGIN_FAILED' || a === 'LOGIN_LOCKED') return 'bg-rose-100 text-rose-800 border-rose-200';
  if (source === 'IAM') return 'bg-indigo-100 text-indigo-800 border-indigo-200';
  return 'bg-sky-100 text-sky-800 border-sky-200';
}

function sourceBadgeClass(source: string): string {
  if (source === 'SESSION') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (source === 'IAM') return 'bg-purple-50 text-purple-700 border-purple-200';
  return 'bg-blue-50 text-blue-700 border-blue-200';
}

export default function AuditLogsPage() {
  const { activeSiteId, sites } = useSiteContext();

  const [siteFilter, setSiteFilter] = useState<string>(activeSiteId || 'ALL');
  const [activeTab, setActiveTab] = useState<'EVENTS' | 'USERS'>('EVENTS');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'SESSION' | 'IAM' | 'STOCK'>('ALL');
  const [actionFilter, setActionFilter] = useState<string>('');
  const [userFilter, setUserFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const pageSize = 50;

  const [events, setEvents] = useState<AuditEventRow[]>([]);
  const [users, setUsers] = useState<AuditUserRow[]>([]);
  const [summary, setSummary] = useState<AuditSummary>({
    total_events: 0,
    session_events: 0,
    iam_events: 0,
    stock_events: 0,
    users_count: 0,
    logged_in_users_count: 0,
    failed_logins_count: 0,
  });
  const [totalPages, setTotalPages] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);

  // Keep page site filter aligned with global SiteSelector when it changes
  useEffect(() => {
    setSiteFilter(activeSiteId || 'ALL');
    setPage(1);
  }, [activeSiteId]);

  const fetchAuditLogs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (siteFilter && siteFilter !== 'ALL') params.set('site_id', siteFilter);
      if (sourceFilter !== 'ALL') params.set('source', sourceFilter);
      if (actionFilter) params.set('action', actionFilter);
      if (userFilter) params.set('user_id', userFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      params.set('page', String(page));
      params.set('page_size', String(pageSize));

      const res = await fetch(`/api/v1/audit-logs?${params.toString()}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error?.message || 'Failed to load audit logs');
      }

      setEvents(json.data?.events || []);
      setUsers(json.data?.users || []);
      setSummary(
        json.data?.summary || {
          total_events: 0,
          session_events: 0,
          iam_events: 0,
          stock_events: 0,
          users_count: 0,
          logged_in_users_count: 0,
          failed_logins_count: 0,
        }
      );
      setTotalPages(json.meta?.total_pages || 1);
    } catch (err: any) {
      setErrorMsg(err.message || 'Could not load audit logs');
    } finally {
      setLoading(false);
    }
  }, [siteFilter, sourceFilter, actionFilter, userFilter, searchQuery, fromDate, toDate, page]);

  useEffect(() => {
    fetchAuditLogs();
  }, [fetchAuditLogs]);

  const activeSiteName = useMemo(() => {
    if (!siteFilter || siteFilter === 'ALL') return 'All Sites';
    const found = sites.find((s) => s.id === siteFilter);
    return found ? `${found.name} (${found.code})` : siteFilter;
  }, [siteFilter, sites]);

  const handleExportCsv = () => {
    if (activeTab === 'USERS') {
      if (users.length === 0) return;
      const headers = ['Username', 'Name', 'Emp Code', 'Role', 'Department', 'Sites', 'Status', 'Last Login', 'Last IP', 'Logins'];
      const rows = users.map((u) => [
        `"${u.username}"`,
        `"${u.name}"`,
        `"${u.emp_code || ''}"`,
        `"${u.role}"`,
        `"${u.department || ''}"`,
        `"${u.sites.map((s) => s.name).join('; ')}"`,
        `"${u.status}"`,
        `"${u.last_login_at || ''}"`,
        `"${u.last_login_ip || ''}"`,
        u.login_count,
      ]);
      const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `User_Site_Directory_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    if (events.length === 0) return;
    const headers = ['Timestamp', 'Source', 'Action', 'Actor Name', 'Username', 'Role', 'Sites', 'IP Address', 'Summary'];
    const rows = events.map((ev) => [
      `"${ev.created_at}"`,
      `"${ev.source}"`,
      `"${ev.action}"`,
      `"${ev.actor_name}"`,
      `"${ev.actor_username || ''}"`,
      `"${ev.actor_role || ''}"`,
      `"${ev.sites.map((s) => s.name).join('; ')}"`,
      `"${ev.ip_address || ''}"`,
      `"${ev.summary.replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Audit_Logs_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const resetFilters = () => {
    setSourceFilter('ALL');
    setActionFilter('');
    setUserFilter('');
    setSearchQuery('');
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  return (
    <div className="min-h-screen bg-[#F5F7FB] text-slate-800 pb-12">
      {/* Header Bar */}
      <div className="bg-white border-b border-slate-200 px-6 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-sm font-semibold text-slate-500">Security &amp; Governance</span>
          <span className="text-sm font-bold text-slate-300">|</span>
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#2E3A87]" />
            <h1 className="text-base font-bold text-slate-900">User Audit Logs</h1>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-800 border border-blue-200">
            {activeSiteName}
          </span>
          <button
            type="button"
            onClick={fetchAuditLogs}
            disabled={loading}
            title="Refresh Audit Logs"
            className="p-1.5 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-full transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-8 px-3 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-semibold rounded flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className="p-6 space-y-5 max-w-[1600px] mx-auto">
        {errorMsg && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold px-4 py-3 rounded-lg flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Logged-in Users</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                {summary.logged_in_users_count}{' '}
                <span className="text-xs font-medium text-slate-400">/ {summary.users_count} total</span>
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-100">
              <Users className="w-5 h-5 text-emerald-600" />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Session Events</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{summary.session_events}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-100">
              <LogIn className="w-5 h-5 text-blue-600" />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">IAM Access Audits</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{summary.iam_events}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-purple-50 border border-purple-100">
              <ShieldCheck className="w-5 h-5 text-purple-600" />
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-2xs flex items-center justify-between">
            <div>
              <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Stock Activity / Failed Logins
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-1 flex items-baseline gap-2">
                <span>{summary.stock_events}</span>
                {summary.failed_logins_count > 0 && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200">
                    {summary.failed_logins_count} failed
                  </span>
                )}
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-100">
              <Activity className="w-5 h-5 text-amber-600" />
            </div>
          </div>
        </div>

        {/* Tabs & Filter Controls */}
        <div className="bg-white border border-slate-200 rounded-lg shadow-2xs overflow-hidden">
          <div className="px-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('EVENTS')}
                className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors ${
                  activeTab === 'EVENTS'
                    ? 'border-[#2E3A87] text-[#2E3A87]'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Audit Trail</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-700">
                  {summary.total_events}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('USERS')}
                className={`py-3 px-4 text-xs font-bold border-b-2 flex items-center gap-2 transition-colors ${
                  activeTab === 'USERS'
                    ? 'border-[#2E3A87] text-[#2E3A87]'
                    : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Users by Site</span>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-slate-100 text-slate-700">
                  {users.length}
                </span>
              </button>
            </div>

            {userFilter && (
              <div className="flex items-center gap-1.5 text-xs bg-blue-50 text-blue-800 border border-blue-200 px-2.5 py-1 rounded-full my-1.5">
                <span>Filtered by user:</span>
                <strong className="font-mono">{userFilter}</strong>
                <button
                  type="button"
                  onClick={() => {
                    setUserFilter('');
                    setPage(1);
                  }}
                  className="hover:text-rose-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Filter Toolbar */}
          <div className="p-4 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center gap-3 text-xs">
            {/* Site Filter */}
            <div className="relative">
              <select
                value={siteFilter}
                onChange={(e) => {
                  setSiteFilter(e.target.value);
                  setPage(1);
                }}
                className="h-8 pl-7 pr-7 bg-white border border-slate-300 rounded text-slate-700 font-semibold appearance-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="ALL">All Sites</option>
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.code})
                  </option>
                ))}
              </select>
              <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5 pointer-events-none" />
              <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2 top-2.5 pointer-events-none" />
            </div>

            {activeTab === 'EVENTS' && (
              <>
                <select
                  value={sourceFilter}
                  onChange={(e) => {
                    setSourceFilter(e.target.value as any);
                    setPage(1);
                  }}
                  className="h-8 px-2.5 bg-white border border-slate-300 rounded text-slate-700 font-semibold cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="ALL">All Sources</option>
                  <option value="SESSION">Logins &amp; Sessions</option>
                  <option value="IAM">IAM &amp; Permissions</option>
                  <option value="STOCK">Stock Activity</option>
                </select>

                <select
                  value={actionFilter}
                  onChange={(e) => {
                    setActionFilter(e.target.value);
                    setPage(1);
                  }}
                  className="h-8 px-2.5 bg-white border border-slate-300 rounded text-slate-700 font-semibold cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="">All Actions</option>
                  <option value="LOGIN">LOGIN</option>
                  <option value="LOGOUT">LOGOUT</option>
                  <option value="LOGIN_FAILED">LOGIN_FAILED</option>
                  <option value="LOGIN_LOCKED">LOGIN_LOCKED</option>
                  <option value="PROVISIONED">PROVISIONED</option>
                  <option value="PERMISSION_UPDATED">PERMISSION_UPDATED</option>
                  <option value="STATUS_CHANGED">STATUS_CHANGED</option>
                </select>

                <div className="flex items-center gap-1.5">
                  <span className="text-slate-500 font-medium">From</span>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => {
                      setFromDate(e.target.value);
                      setPage(1);
                    }}
                    className="h-8 px-2 bg-white border border-slate-300 rounded text-slate-700"
                  />
                  <span className="text-slate-500 font-medium">To</span>
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => {
                      setToDate(e.target.value);
                      setPage(1);
                    }}
                    className="h-8 px-2 bg-white border border-slate-300 rounded text-slate-700"
                  />
                </div>
              </>
            )}

            {/* Search */}
            <div className="relative flex-1 min-w-[200px]">
              <input
                type="text"
                placeholder="Search user, username, action, site, IP..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                className="w-full h-8 pl-7 pr-7 bg-white border border-slate-300 rounded text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2.5 pointer-events-none" />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPage(1);
                  }}
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {(sourceFilter !== 'ALL' || actionFilter || userFilter || searchQuery || fromDate || toDate) && (
              <button
                type="button"
                onClick={resetFilters}
                className="h-8 px-2.5 text-slate-600 hover:text-slate-900 bg-white border border-slate-300 rounded font-semibold"
              >
                Reset
              </button>
            )}
          </div>

          {/* Tab Content */}
          {activeTab === 'EVENTS' ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-4 w-8" />
                      <th className="py-3 px-4">Timestamp</th>
                      <th className="py-3 px-4">User / Actor</th>
                      <th className="py-3 px-4">Source</th>
                      <th className="py-3 px-4">Action</th>
                      <th className="py-3 px-4">Site(s)</th>
                      <th className="py-3 px-4">Summary</th>
                      <th className="py-3 px-4">IP Address</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-400">
                          Loading audit events...
                        </td>
                      </tr>
                    ) : events.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-14 text-center text-slate-500">
                          <History className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                          <div className="font-semibold">No audit events found for the selected filters</div>
                          <p className="text-[11px] text-slate-400 mt-1">
                            User sign-ins, sign-outs, IAM permission changes, and stock movements appear here automatically.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      events.map((ev) => {
                        const isExpanded = expandedEventId === ev.id;
                        return (
                          <React.Fragment key={ev.id}>
                            <tr
                              onClick={() => setExpandedEventId(isExpanded ? null : ev.id)}
                              className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                            >
                              <td className="py-3 px-4 text-slate-400">
                                {isExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </td>
                              <td className="py-3 px-4 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                                {formatDateTime(ev.created_at)}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-900">{ev.actor_name}</div>
                                <div className="text-[11px] text-slate-500 font-mono">
                                  {ev.actor_username || '—'}
                                  {ev.actor_role ? ` · ${ev.actor_role}` : ''}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${sourceBadgeClass(
                                    ev.source
                                  )}`}
                                >
                                  {ev.source}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold font-mono ${actionBadgeClass(
                                    ev.action,
                                    ev.source
                                  )}`}
                                >
                                  {ev.action}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                {ev.sites.length === 0 ? (
                                  <span className="text-slate-400 text-[11px]">Global / All</span>
                                ) : (
                                  <div className="flex flex-wrap gap-1">
                                    {ev.sites.map((s) => (
                                      <span
                                        key={s.id}
                                        className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 text-[10px] font-medium"
                                      >
                                        {s.name}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 text-slate-700 max-w-md">{ev.summary}</td>
                              <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                                {ev.ip_address || '—'}
                              </td>
                            </tr>
                            {isExpanded && (
                              <tr className="bg-slate-50/90">
                                <td colSpan={8} className="px-6 py-3 border-t border-slate-100">
                                  <div className="text-[11px] font-bold text-slate-600 mb-1.5">
                                    Event Payload ({ev.entity_name} · {ev.entity_id})
                                  </div>
                                  <pre className="bg-slate-900 text-slate-100 p-3 rounded text-[11px] overflow-x-auto max-h-60 font-mono">
                                    {JSON.stringify(ev.details, null, 2)}
                                  </pre>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div className="bg-slate-50 px-4 py-2.5 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Page <strong>{page}</strong> of <strong>{totalPages}</strong> · Total events:{' '}
                  <strong>{summary.total_events}</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-7 px-2.5 bg-white border border-slate-300 rounded disabled:opacity-40 flex items-center gap-1 hover:bg-slate-100"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="h-7 px-2.5 bg-white border border-slate-300 rounded disabled:opacity-40 flex items-center gap-1 hover:bg-slate-100"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            /* Users by Site Directory */
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Role &amp; Department</th>
                    <th className="py-3 px-4">Assigned Site(s)</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Last Login</th>
                    <th className="py-3 px-4">Last IP</th>
                    <th className="py-3 px-4 text-right">Logins</th>
                    <th className="py-3 px-4 text-right">Audit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        Loading users...
                      </td>
                    </tr>
                  ) : users.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-14 text-center text-slate-500">
                        No users found for this site filter.
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{u.name}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            @{u.username}
                            {u.emp_code ? ` · ${u.emp_code}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-semibold text-slate-700 uppercase">
                            {u.role}
                          </span>
                          {u.department && (
                            <div className="text-[11px] text-slate-500 mt-0.5">{u.department}</div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {u.sites.length === 0 ? (
                            <span className="text-slate-400 text-[11px]">Global / Unassigned</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {u.sites.map((s) => (
                                <span
                                  key={s.id}
                                  className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-800 text-[10px] font-semibold"
                                >
                                  {s.name}
                                  {s.site_type ? ` (${s.site_type})` : ''}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {u.is_locked || u.status === 'LOCKED' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800">
                              <Lock className="w-3 h-3" />
                              <span>LOCKED</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{u.status}</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-700 whitespace-nowrap">
                          {u.last_login_at ? formatDateTime(u.last_login_at) : (
                            <span className="text-slate-400 font-sans">Never logged in</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                          {u.last_login_ip || '—'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-slate-900">
                          {u.login_count}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setUserFilter(u.id);
                              setActiveTab('EVENTS');
                              setPage(1);
                            }}
                            className="px-2.5 py-1 bg-white hover:bg-blue-50 border border-slate-300 hover:border-blue-300 text-slate-700 hover:text-blue-700 rounded text-[11px] font-semibold transition-colors"
                          >
                            View Logs
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

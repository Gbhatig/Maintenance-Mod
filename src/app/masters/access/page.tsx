'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, RotateCcw, Save, Search, ShieldCheck, SlidersHorizontal } from 'lucide-react';
import EmployeeIamDrawer from '@/components/EmployeeIamDrawer';
import { useCurrentUser } from '@/context/UserContext';
import { LEVEL_LABELS, accountFlags, levelFlags, levelOf, levelsFor, type AccessLevel } from '@/lib/access-levels';
import { ERP_MODULES, ROLE_TEMPLATE_DEFINITIONS, isAdminRole, type ErpModuleKey } from '@/lib/iam-constants';

const CATEGORIES = Array.from(new Set(ERP_MODULES.map((m) => m.category)));

const LEVEL_STYLE: Record<AccessLevel | 'CUSTOM', string> = {
  NONE: 'text-slate-400 bg-white',
  VIEW: 'text-sky-800 bg-sky-50',
  EDIT: 'text-indigo-800 bg-indigo-50',
  FULL: 'text-emerald-800 bg-emerald-50',
  CUSTOM: 'text-amber-800 bg-amber-50',
};

type Draft = Record<string, Partial<Record<ErpModuleKey, AccessLevel>>>;

export default function AccessControlPage() {
  const { currentUser, hasPermission } = useCurrentUser();
  // No role code means sign-in is switched off (local development).
  const isSuper = !currentUser.roleTemplateCode || currentUser.roleTemplateCode === 'SUPER_ADMIN';
  const canManage = hasPermission('ACCESS_CONTROL', 'canWrite');

  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; ok: boolean } | null>(null);
  const [search, setSearch] = useState('');
  const [site, setSite] = useState('');
  const [role, setRole] = useState('');
  const [category, setCategory] = useState('');
  const [draft, setDraft] = useState<Draft>({});
  const [drawerId, setDrawerId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/v1/iam/employees', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Could not load the accounts.');
      setUsers(json.data);
    } catch (err: any) {
      setFeedback({ message: err.message, ok: false });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const nameOf = (u: any): string => u.employee?.name || u.username;
  const lockReason = (u: any): string | null => {
    if (u.roleTemplate?.code === 'SUPER_ADMIN') return 'Super Administrators always have full access';
    if (u.id === currentUser.employeeUserId) return 'You cannot change your own access';
    if (!canManage) return 'You can view access but not change it';
    if (!isSuper && isAdminRole(u.roleTemplate?.code)) return 'Only a Super Administrator can change an administrator';
    return null;
  };

  const features = ERP_MODULES.filter((m) => !category || m.category === category);
  const sites = Array.from(new Map(users.filter((u) => u.site).map((u) => [u.site.id, u.site.name])).entries());
  const flagsById = useMemo(() => new Map(users.map((u) => [u.id, accountFlags(u)])), [users]);
  const shown = users.filter((u) => {
    const text = `${nameOf(u)} ${u.employeeCode} ${u.username} ${u.department}`.toLowerCase();
    return (
      text.includes(search.trim().toLowerCase()) && (!site || u.siteId === site) && (!role || u.roleTemplate?.code === role)
    );
  });
  const changeCount = Object.values(draft).reduce((n, d) => n + Object.keys(d).length, 0);

  const setLevel = (people: any[], feature: ErpModuleKey, level: AccessLevel) => {
    setFeedback(null);
    setDraft((prev) => {
      const next = { ...prev };
      for (const u of people) {
        const mine = { ...next[u.id] };
        // Choosing what the person already has is not a change.
        if (levelOf(feature, flagsById.get(u.id)![feature]) === level) delete mine[feature];
        else mine[feature] = level;
        if (Object.keys(mine).length) next[u.id] = mine;
        else delete next[u.id];
      }
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    setFeedback(null);
    const left: Draft = {};
    const problems: string[] = [];
    for (const [id, changes] of Object.entries(draft)) {
      const user = users.find((u) => u.id === id);
      const patches = (Object.entries(changes) as Array<[ErpModuleKey, AccessLevel]>).map(([moduleKey, level]) => ({
        moduleKey,
        flags: levelFlags(moduleKey, level),
      }));
      try {
        const res = await fetch(`/api/v1/iam/employees/${id}/permissions`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ patches }),
        });
        if (!res.ok) throw new Error((await res.json()).error?.message || 'not saved');
      } catch (err: any) {
        left[id] = changes;
        problems.push(`${user ? nameOf(user) : id}: ${err.message}`);
      }
    }
    setDraft(left);
    await load();
    setSaving(false);
    setFeedback(
      problems.length
        ? { message: `Not saved for ${problems.join(' · ')}`, ok: false }
        : { message: 'Saved. The new access applies right away.', ok: true }
    );
  };

  const control = 'h-8 px-2 border border-slate-300 rounded bg-white text-xs text-slate-700';

  return (
    <div className="p-4 lg:p-6 space-y-4 text-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#2E3A87]" />
            Access Control
          </h1>
          <p className="text-slate-500 mt-0.5">
            Choose what each person can use. Click a name for finer settings, role, password and history.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setDraft({})}
            disabled={!changeCount || saving}
            className="h-8 px-3 border border-slate-300 rounded bg-white font-semibold text-slate-700 disabled:opacity-50 flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Undo changes
          </button>
          <button
            type="button"
            onClick={save}
            disabled={!changeCount || saving}
            className="h-8 px-4 rounded bg-[#2E3A87] hover:bg-[#232d69] text-white font-bold disabled:opacity-50 flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving...' : changeCount ? `Save ${changeCount} change${changeCount > 1 ? 's' : ''}` : 'Save'}
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find a person"
            aria-label="Find a person"
            className={`${control} pl-7 w-52`}
          />
        </label>
        <select value={site} onChange={(e) => setSite(e.target.value)} aria-label="Site" className={control}>
          <option value="">All sites</option>
          {sites.map(([id, name]) => (
            <option key={id} value={id}>{name}</option>
          ))}
        </select>
        <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role" className={control}>
          <option value="">All roles</option>
          {ROLE_TEMPLATE_DEFINITIONS.map((r) => (
            <option key={r.code} value={r.code}>{r.name}</option>
          ))}
        </select>
        <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Features" className={control}>
          <option value="">All features</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-3 rounded border flex items-center gap-2 ${
            feedback.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          {feedback.message}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded overflow-auto max-h-[calc(100vh-270px)]">
        <table className="border-collapse text-[11px]">
          <thead className="sticky top-0 z-20 bg-slate-100 text-slate-700">
            <tr>
              <th className="sticky left-0 z-10 bg-slate-100 p-2.5 text-left min-w-[220px] border-r border-b border-slate-200">
                Person
              </th>
              {features.map((f) => (
                <th key={f.key} className="p-2 align-bottom text-left font-semibold min-w-[112px] border-r border-b border-slate-200">
                  <div className="text-[9px] uppercase tracking-wide text-slate-400">{f.category}</div>
                  <div className="leading-tight mb-1.5">{f.label}</div>
                  <select
                    value=""
                    disabled={!canManage || !shown.length}
                    onChange={(e) =>
                      setLevel(shown.filter((u) => !lockReason(u)), f.key, e.target.value as AccessLevel)
                    }
                    aria-label={`Set ${f.label} for everyone shown`}
                    className="w-full h-6 border border-slate-300 rounded bg-white font-normal text-slate-500"
                  >
                    <option value="" disabled>Set all</option>
                    {levelsFor(f.key).map((l) => (
                      <option key={l} value={l}>{LEVEL_LABELS[l]}</option>
                    ))}
                  </select>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((u) => {
              const locked = lockReason(u);
              return (
                <tr key={u.id} className="border-b border-slate-100">
                  <th scope="row" className="sticky left-0 z-10 bg-white p-2.5 text-left font-normal border-r border-slate-200">
                    <button
                      type="button"
                      onClick={() => setDrawerId(u.id)}
                      className="font-semibold text-[#1E63C4] hover:underline flex items-center gap-1.5"
                    >
                      {nameOf(u)} <SlidersHorizontal className="w-3 h-3" />
                    </button>
                    <div className="text-slate-500">
                      {u.employeeCode} · {u.roleTemplate?.name}
                    </div>
                    <div className="text-slate-400">
                      {u.site?.name}
                      {u.status !== 'ACTIVE' && <span className="ml-1 font-bold text-rose-700">Disabled</span>}
                    </div>
                  </th>
                  {features.map((f) => {
                    const current = levelOf(f.key, flagsById.get(u.id)![f.key]);
                    const changed = draft[u.id]?.[f.key];
                    const level = changed ?? current;
                    return (
                      <td key={f.key} className="p-1.5 border-r border-slate-100">
                        <select
                          value={level}
                          disabled={Boolean(locked) || saving}
                          title={locked ?? undefined}
                          onChange={(e) => setLevel([u], f.key, e.target.value as AccessLevel)}
                          aria-label={`${f.label} for ${nameOf(u)}`}
                          className={`w-full h-7 px-1 rounded border font-semibold disabled:cursor-not-allowed ${LEVEL_STYLE[level]} ${
                            changed ? 'border-amber-500 ring-1 ring-amber-400' : 'border-slate-200'
                          }`}
                        >
                          {level === 'CUSTOM' && <option value="CUSTOM" disabled>Custom</option>}
                          {levelsFor(f.key).map((l) => (
                            <option key={l} value={l}>{LEVEL_LABELS[l]}</option>
                          ))}
                        </select>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!shown.length && (
          <p className="p-10 text-center text-slate-500">
            {loading ? 'Loading...' : users.length ? 'Nobody matches these filters.' : 'No logins yet. Add them on the Employees screen.'}
          </p>
        )}
      </div>

      <EmployeeIamDrawer employeeUserId={drawerId} onClose={() => setDrawerId(null)} onSaved={load} />
    </div>
  );
}

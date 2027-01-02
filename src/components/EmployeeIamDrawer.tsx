'use client';

import React, { useState, useEffect } from 'react';
import {
  Shield,
  X,
  CheckCircle2,
  AlertCircle,
  RotateCcw,
  History,
  Save,
  Eye,
} from 'lucide-react';
import {
  ERP_MODULES,
  PERMISSION_CAPABILITIES,
  allFeatureFlags,
  emptyPermissionFlags,
  isAdminRole,
  ROLE_TEMPLATE_DEFINITIONS,
  getRoleTemplateSpec,
  type ErpModuleKey,
  type ModulePermissionFlags,
  type PermissionCapability,
} from '@/lib/iam-constants';
import { useCurrentUser } from '@/context/UserContext';
import { FEATURE_CAPABILITIES } from '@/lib/access-policy';
import { accountFlags } from '@/lib/access-levels';

interface EmployeeIamDrawerProps {
  employeeUserId: string | null;
  onClose: () => void;
  onSaved: () => void;
}

export default function EmployeeIamDrawer({
  employeeUserId,
  onClose,
  onSaved,
}: EmployeeIamDrawerProps) {
  const { currentUser, updateUser, hasPermission } = useCurrentUser();
  const [reloadKey, setReloadKey] = useState(0);
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<any | null>(null);
  const [matrix, setMatrix] = useState<Record<ErpModuleKey, ModulePermissionFlags>>({} as any);
  const [baseline, setBaseline] = useState<Record<ErpModuleKey, ModulePermissionFlags>>({} as any);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState<'MATRIX' | 'AUDIT'>('MATRIX');
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    if (!employeeUserId) return;
    let active = true;
    const load = async () => {
      setLoading(true);
      setFeedback(null);
      try {
        const res = await fetch(`/api/v1/iam/employees/${employeeUserId}/permissions`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error?.message || 'Failed to load permissions');
        if (!active) return;

        const user = json.data;
        setProfile(user);
        setAuditLogs(user.auditLogs || []);

        const code = user.roleTemplate?.code || 'AUDITOR_READONLY';
        let stored: Partial<Record<ErpModuleKey, object>> = getRoleTemplateSpec(code).grants;
        try {
          if (user.roleTemplate?.baselineGrants) stored = JSON.parse(user.roleTemplate.baselineGrants);
        } catch {
          // Unreadable: use the built-in definition.
        }
        setBaseline(allFeatureFlags((key) => stored[key], code));
        setMatrix(accountFlags(user));
      } catch (err: any) {
        if (active) setFeedback({ message: err.message, type: 'error' });
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [employeeUserId, reloadKey]);

  useEffect(() => setNewPassword(''), [employeeUserId]);

  if (!employeeUserId) return null;

  const toggleFlag = (moduleKey: ErpModuleKey, cap: PermissionCapability) => {
    setMatrix((prev) => {
      const current = prev[moduleKey] || emptyPermissionFlags();
      const on = !current[cap];
      const next = { ...current, [cap]: on };
      if (cap === 'canAccess') {
        // The main switch: everything this feature offers, or nothing.
        FEATURE_CAPABILITIES[moduleKey].forEach((c) => (next[c] = on));
      } else if (on) {
        // No other permission works without these two.
        next.canAccess = true;
        next.canRead = true;
      }
      return { ...prev, [moduleKey]: next };
    });
  };

  const isCellOverridden = (moduleKey: ErpModuleKey, cap: PermissionCapability): boolean => {
    const cur = matrix[moduleKey]?.[cap] ?? false;
    const base = baseline[moduleKey]?.[cap] ?? false;
    return cur !== base;
  };

  const isModuleOverridden = (moduleKey: ErpModuleKey): boolean =>
    Array.from(FEATURE_CAPABILITIES[moduleKey]).some((c) => isCellOverridden(moduleKey, c));

  const handleResetToDefault = () => {
    const reset: Record<string, ModulePermissionFlags> = {};
    for (const mod of ERP_MODULES) {
      reset[mod.key] = emptyPermissionFlags(baseline[mod.key] || {});
    }
    setMatrix(reset as Record<ErpModuleKey, ModulePermissionFlags>);
    setFeedback({ message: 'Reset matrix to Role Template defaults (click Save to persist).', type: 'success' });
  };

  const handleSave = async () => {
    if (!profile) return;
    setSaving(true);
    setFeedback(null);
    try {
      const patches = ERP_MODULES.map((mod) => ({
        moduleKey: mod.key,
        flags: matrix[mod.key] || emptyPermissionFlags(),
      }));

      const res = await fetch(`/api/v1/iam/employees/${profile.id}/permissions`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ site_id: profile.siteId, patches }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Failed to save permission overrides');

      setAuditLogs(json.data?.auditLogs || []);
      setFeedback({ message: 'Permission overrides saved & audit log recorded.', type: 'success' });
      onSaved();
    } catch (err: any) {
      setFeedback({ message: err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const accountAction = async (path: string, method: string, body?: unknown) => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/v1/iam/employees/${employeeUserId}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error?.message || 'Could not update the account');
      setReloadKey((k) => k + 1);
      onSaved();
      return json;
    } catch (err: any) {
      setFeedback({ message: err.message, type: 'error' });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleRoleChange = (code: string) => {
    const role = ROLE_TEMPLATE_DEFINITIONS.find((r) => r.code === code);
    if (!window.confirm(`Change the role to ${role?.name}? Any custom permissions will be replaced by that role's.`)) return;
    accountAction('', 'PATCH', { role_template_code: code });
  };

  const handleToggleActive = () => {
    const disable = profile.status === 'ACTIVE';
    if (disable && !window.confirm('Disable this account? The person is signed out and cannot sign in.')) return;
    accountAction('', 'PATCH', { status: disable ? 'INACTIVE' : 'ACTIVE' });
  };

  const handleResetPassword = async () => {
    if (!window.confirm('Create a new one-time password? The old password stops working.')) return;
    const json = await accountAction('/reset-password', 'POST');
    if (json) setNewPassword(json.data.temporaryPassword);
  };

  const isSelf = !!profile && profile.id === currentUser.employeeUserId;
  // No role code means sign-in is switched off (local development).
  const isSuper = !currentUser.roleTemplateCode || currentUser.roleTemplateCode === 'SUPER_ADMIN';
  const roleCode = profile?.roleTemplate?.code;
  const canManage = !isSelf && hasPermission('ACCESS_CONTROL', 'canWrite') && (isSuper || !isAdminRole(roleCode));
  const canEditMatrix = canManage && roleCode !== 'SUPER_ADMIN';
  const lockNote =
    roleCode === 'SUPER_ADMIN'
      ? 'Super Administrators always have full access. To limit this person, change their role first.'
      : isSelf
        ? 'You cannot change your own access.'
        : !canManage
          ? 'You can view this account but not change it.'
          : null;

  const handlePreviewAsUser = () => {
    if (!profile) return;
    updateUser({
      name: profile.employee?.name || profile.username,
      role: profile.roleTemplate?.name || 'Custom',
      empCode: profile.employeeCode,
      department: profile.department,
      employeeUserId: profile.id,
      roleTemplateCode: profile.roleTemplate?.code,
      permissionGrants: matrix,
    });
    setFeedback({
      message: `Active UI session now previewing ${profile.employeeCode} (${profile.roleTemplate?.code}) permissions.`,
      type: 'success',
    });
  };

  return (
    <div data-modal-size-managed="true" className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex justify-end">
      <div className="bg-white w-full max-w-5xl h-full shadow-2xl border-l border-slate-200 flex flex-col animate-in slide-in-from-right duration-150">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#2E3A87] to-[#1E63C4] text-white flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold flex items-center gap-2">
              <Shield className="w-5 h-5 text-amber-300" />
              <span>
                Task-Oriented RBAC Matrix:{' '}
                {profile?.employee?.name || profile?.username || 'Loading...'}
              </span>
            </h3>
            {profile && (
              <p className="text-xs text-blue-100 mt-0.5">
                Code: <span className="font-mono font-bold">{profile.employeeCode}</span> · Role:{' '}
                <span className="font-semibold">{profile.roleTemplate?.name}</span> · Site:{' '}
                <span>{profile.site?.name}</span>
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white p-1 rounded hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sub-toolbar */}
        <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('MATRIX')}
              className={`px-3 py-1.5 rounded font-semibold ${
                activeTab === 'MATRIX'
                  ? 'bg-[#2E3A87] text-white'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              Permission Matrix
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('AUDIT')}
              className={`px-3 py-1.5 rounded font-semibold flex items-center gap-1.5 ${
                activeTab === 'AUDIT'
                  ? 'bg-[#2E3A87] text-white'
                  : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>Access Audit Log ({auditLogs.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePreviewAsUser}
              disabled={!profile}
              title="Apply this employee's live permission matrix to the current browser session"
              className="px-3 py-1.5 border border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100 rounded font-semibold flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview Live UI</span>
            </button>
            <button
              type="button"
              onClick={handleResetToDefault}
              disabled={!canEditMatrix}
              className="px-3 py-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 rounded font-semibold flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to Role Default</span>
            </button>
          </div>
        </div>

        {/* Account */}
        {profile && canManage && (
          <div className="px-6 py-2.5 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-2 font-semibold text-slate-700">
              Role
              <select
                value={profile.roleTemplate?.code}
                onChange={(e) => handleRoleChange(e.target.value)}
                disabled={saving}
                className="px-2 py-1.5 border border-slate-300 rounded bg-white"
              >
                {ROLE_TEMPLATE_DEFINITIONS.filter((r) => isSuper || !isAdminRole(r.code)).map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={handleResetPassword}
              disabled={saving}
              className="px-3 py-1.5 border border-slate-300 rounded font-semibold text-slate-700 hover:bg-slate-100"
            >
              Reset password
            </button>
            <button
              type="button"
              onClick={handleToggleActive}
              disabled={saving}
              className="px-3 py-1.5 border border-slate-300 rounded font-semibold text-slate-700 hover:bg-slate-100"
            >
              {profile.status === 'ACTIVE' ? 'Disable account' : 'Enable account'}
            </button>
            {profile.status !== 'ACTIVE' && <span className="font-bold text-rose-700">Account disabled</span>}
            {newPassword && (
              <span className="text-slate-800">
                One-time password for <b>{profile.username}</b>: <b className="font-mono select-all">{newPassword}</b> (shown only now)
              </span>
            )}
          </div>
        )}

        {profile && lockNote && (
          <p className="px-6 py-2.5 border-b border-slate-200 bg-amber-50 text-xs text-amber-900">{lockNote}</p>
        )}

        {/* Feedback */}
        {feedback && (
          <div
            className={`mx-6 mt-3 p-3 rounded border text-xs flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 text-xs">
          {loading ? (
            <div className="py-16 text-center text-slate-500">Loading permission matrix...</div>
          ) : activeTab === 'MATRIX' ? (
            <div className="border border-slate-200 rounded-lg overflow-x-auto">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                  <tr>
                    <th className="p-2.5 border-r border-slate-200 min-w-[180px]">ERP Module</th>
                    {PERMISSION_CAPABILITIES.map((cap) => (
                      <th
                        key={cap.key}
                        title={cap.label}
                        className="p-2 border-r border-slate-200 text-center whitespace-nowrap"
                      >
                        <div className="font-bold">{cap.shortLabel}</div>
                        <div className="text-[9px] text-slate-500 font-normal">
                          {cap.group === 'TASK' ? 'Task' : 'Std'}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ERP_MODULES.map((mod) => {
                    const overridden = isModuleOverridden(mod.key);
                    return (
                      <tr key={mod.key} className="hover:bg-slate-50/70">
                        <td className="p-2.5 border-r border-slate-200">
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            <span>{mod.label}</span>
                            {overridden && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                                Override
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">{mod.category}</div>
                        </td>
                        {PERMISSION_CAPABILITIES.map((cap) => {
                          if (!FEATURE_CAPABILITIES[mod.key].has(cap.key)) {
                            return <td key={cap.key} className="p-2 border-r border-slate-100 text-center text-slate-300">–</td>;
                          }
                          const checked = Boolean(matrix[mod.key]?.[cap.key]);
                          const cellOverridden = isCellOverridden(mod.key, cap.key);
                          return (
                            <td
                              key={cap.key}
                              className={`p-2 border-r border-slate-100 text-center ${
                                cellOverridden ? 'bg-amber-50/80' : ''
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!canEditMatrix}
                                onChange={() => toggleFlag(mod.key, cap.key)}
                                aria-label={`${mod.label} ${cap.shortLabel}`}
                                className="w-4 h-4 accent-[#2E3A87] cursor-pointer"
                              />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="space-y-2.5">
              {auditLogs.length === 0 ? (
                <div className="py-12 text-center text-slate-400">No access audit logs recorded yet.</div>
              ) : (
                auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3.5 border border-slate-200 rounded-lg bg-slate-50/60 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px]">
                        {log.action}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Actor: <span className="font-semibold text-slate-700">{log.actor}</span> ·{' '}
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <pre className="text-[10px] font-mono text-slate-600 bg-white border border-slate-200 rounded p-2 overflow-x-auto max-h-32">
                      {log.afterState}
                    </pre>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-slate-300 rounded text-xs font-semibold text-slate-700 hover:bg-white"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading || !canEditMatrix}
            className="px-5 py-2 bg-[#2E3A87] hover:bg-[#232d69] disabled:opacity-50 text-white rounded text-xs font-bold flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving Overrides...' : 'Save Permission Overrides'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

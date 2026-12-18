'use client';

import React, { useState } from 'react';
import {
  UserCheck,
  X,
  Shield,
  Mail,
  Hash,
  Building,
  Building2,
  LogOut,
  Globe,
} from 'lucide-react';
import { useCurrentUser } from '@/context/UserContext';

export default function UserProfile() {
  const { currentUser, isSuperAdmin, isAuthenticated, logout } = useCurrentUser();
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        className="flex items-center space-x-2 bg-blue-900/50 hover:bg-blue-900/80 active:bg-blue-950 px-2.5 py-1 rounded-[4px] cursor-pointer transition-all border border-transparent hover:border-blue-400/40 select-none group text-white text-left"
        title="View authenticated profile and sign out"
      >
        <UserCheck className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
        <span className="font-semibold text-xs leading-none tracking-normal truncate max-w-[140px]">
          {currentUser.name}
        </span>
        {currentUser.role && (
          <span className="text-[10px] bg-blue-400/30 px-1.5 py-0.5 rounded text-blue-200 font-mono font-bold tracking-wide flex-shrink-0 uppercase">
            {currentUser.role}
          </span>
        )}
      </button>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-md w-full border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="bg-[#2E3A87] text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center border border-white/20">
                  <UserCheck className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">{currentUser.name}</h3>
                  <p className="text-xs text-blue-200">
                    {currentUser.username ? `@${currentUser.username}` : 'Authenticated Session'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-white/70 hover:text-white p-1 rounded hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Profile Details (Read-Only from DB) */}
            <div className="p-6 space-y-4 text-xs text-slate-700">
              <div className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="flex items-center gap-2 font-semibold text-slate-600">
                  <Shield className="w-4 h-4 text-blue-600" />
                  <span>Database Role</span>
                </div>
                <span className="px-2.5 py-1 rounded bg-blue-100 text-blue-900 font-mono font-bold uppercase">
                  {currentUser.role || 'OPERATOR'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
                  <div className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1 mb-1">
                    <Hash className="w-3 h-3" />
                    <span>Employee Code</span>
                  </div>
                  <div className="font-mono font-semibold text-slate-900">
                    {currentUser.empCode || '—'}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg border border-slate-200 bg-white">
                  <div className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1 mb-1">
                    <Building className="w-3 h-3" />
                    <span>Department</span>
                  </div>
                  <div className="font-semibold text-slate-900">
                    {currentUser.department || '—'}
                  </div>
                </div>
              </div>

              {currentUser.email && (
                <div className="p-2.5 rounded-lg border border-slate-200 bg-white flex items-center gap-2">
                  <Mail className="w-4 h-4 text-slate-400 flex-shrink-0" />
                  <span className="text-slate-800">{currentUser.email}</span>
                </div>
              )}

              {/* Site Access Scope */}
              <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
                <div className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
                  {isSuperAdmin ? <Globe className="w-3.5 h-3.5 text-emerald-600" /> : <Building2 className="w-3.5 h-3.5 text-blue-600" />}
                  <span>Site Access Scope</span>
                </div>
                {isSuperAdmin ? (
                  <p className="text-xs font-semibold text-emerald-700">
                    All Sites (Global Super Admin Access)
                  </p>
                ) : currentUser.sites && currentUser.sites.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {currentUser.sites.map((s) => (
                      <span
                        key={s.id}
                        className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-semibold text-slate-800"
                      >
                        {s.code} • {s.name}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-amber-700 font-medium">
                    No dedicated site assigned in database.
                  </p>
                )}
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 rounded text-xs font-semibold hover:bg-slate-50"
                >
                  Close
                </button>
                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={async () => {
                      setIsModalOpen(false);
                      await logout();
                    }}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded text-xs font-bold flex items-center gap-1.5 shadow"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

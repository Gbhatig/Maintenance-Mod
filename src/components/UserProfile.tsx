'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, KeyRound, LogOut, UserCheck } from 'lucide-react';
import { useCurrentUser } from '@/context/UserContext';

export default function UserProfile() {
  const { currentUser, ready } = useCurrentUser();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!ready) return null;

  const signOut = async () => {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    window.location.assign('/login');
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex items-center space-x-2 bg-blue-900/50 hover:bg-blue-900/80 px-2.5 py-1 rounded-[4px] text-white"
      >
        <UserCheck className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
        <span className="font-semibold text-xs truncate max-w-[140px]">{currentUser.name}</span>
        <span className="hidden sm:inline text-[10px] bg-blue-400/30 px-1.5 py-0.5 rounded text-blue-200 font-bold">
          {currentUser.role}
        </span>
        <ChevronDown className="w-3 h-3 text-blue-300" />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 w-60 bg-white text-slate-800 border border-slate-200 rounded-[6px] shadow-xl z-[9999] text-xs overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <div className="font-bold text-sm">{currentUser.name}</div>
            <div className="text-slate-500">{currentUser.role}</div>
            {currentUser.username && <div className="text-slate-500 font-mono mt-1">{currentUser.username}</div>}
          </div>
          {currentUser.username && (
            <>
              <a href="/login?change=1" className="flex items-center gap-2 px-4 py-2.5 hover:bg-slate-50">
                <KeyRound className="w-4 h-4 text-slate-500" /> Change password
              </a>
              <button
                type="button"
                onClick={signOut}
                className="w-full flex items-center gap-2 px-4 py-2.5 hover:bg-slate-50 text-left border-t border-slate-100"
              >
                <LogOut className="w-4 h-4 text-slate-500" /> Sign out
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

'use client';

import React, { useEffect, useState } from 'react';

const field =
  'w-full h-11 px-3 text-base sm:text-sm border border-slate-300 rounded-[4px] focus:outline-none focus:ring-2 focus:ring-[#1E63C4]';

export default function LoginPage() {
  const [mode, setMode] = useState<'signin' | 'change'>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('change')) setMode('change');
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (mode === 'change' && newPassword !== repeat) {
      setError('The two new passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(mode === 'signin' ? '/api/v1/auth/login' : '/api/v1/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'signin' ? { username, password } : { current_password: password, new_password: newPassword }
        ),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (mode === 'change' && res.status === 401) setMode('signin');
        setError(json.error?.message || 'Something went wrong. Please try again.');
        return;
      }
      if (mode === 'signin' && json.data?.must_change_password) {
        setMode('change'); // the one-time password just typed stays filled in
        return;
      }
      // A full page load, so every screen starts with the new session.
      window.location.assign('/');
    } catch {
      setError('Cannot reach the server. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const changing = mode === 'change';
  return (
    <div className="min-h-screen bg-[#F5F7FB] flex items-center justify-center p-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm bg-white border border-[#E0E3E8] rounded-[6px] shadow-sm p-6 space-y-4 text-sm"
      >
        <div>
          <p className="font-extrabold text-[#2E3A87]">TGS Invent</p>
          <h1 className="text-xl font-bold text-slate-900 mt-1">{changing ? 'Set a new password' : 'Sign in'}</h1>
          {changing && <p className="text-slate-600 mt-1">Use at least 8 characters.</p>}
        </div>

        {!changing && (
          <label className="block">
            <span className="block font-semibold text-slate-700 mb-1">Username</span>
            <input
              className={field}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              autoFocus
              required
            />
          </label>
        )}
        <label className="block">
          <span className="block font-semibold text-slate-700 mb-1">{changing ? 'Current password' : 'Password'}</span>
          <input
            type="password"
            className={field}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {changing && (
          <>
            <label className="block">
              <span className="block font-semibold text-slate-700 mb-1">New password</span>
              <input
                type="password"
                className={field}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                required
              />
            </label>
            <label className="block">
              <span className="block font-semibold text-slate-700 mb-1">Repeat new password</span>
              <input
                type="password"
                className={field}
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
                autoComplete="new-password"
                required
              />
            </label>
          </>
        )}

        {error && (
          <p role="alert" className="text-[#D93025] font-medium">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="w-full h-11 bg-[#2E3A87] hover:bg-[#232d69] disabled:opacity-60 text-white font-bold rounded-[4px]"
        >
          {busy ? 'Please wait...' : changing ? 'Save password' : 'Sign in'}
        </button>
        {!changing && <p className="text-xs text-slate-500">Forgot your password? Ask your administrator to reset it.</p>}
      </form>
    </div>
  );
}

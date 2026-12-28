'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { usePathname } from 'next/navigation';
import type { ErpModuleKey, ModulePermissionFlags, PermissionCapability } from '@/lib/iam-constants';

export interface CurrentUser {
  name: string;
  role: string;
  username?: string;
  email?: string;
  empCode?: string;
  department?: string;
  employeeUserId?: string;
  roleTemplateCode?: string;
  mustChangePassword?: boolean;
  permissionGrants?: Partial<Record<ErpModuleKey, Partial<ModulePermissionFlags>>>;
}

interface UserContextType {
  currentUser: CurrentUser;
  /** True once the server has said who is signed in. */
  ready: boolean;
  /** Changes what this browser shows (used by "Preview Live UI"). The server ignores it. */
  updateUser: (user: Partial<CurrentUser>) => void;
  /** Back to the real signed-in user. */
  resetUser: () => void;
  hasPermission: (moduleKey: ErpModuleKey, capability: PermissionCapability) => boolean;
}

const LOADING_USER: CurrentUser = { name: '', role: '', permissionGrants: {} };
// Only when sign-in is switched off (local development).
const OPEN_USER: CurrentUser = { name: 'Admin', role: 'Admin' };

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<CurrentUser>(LOADING_USER);
  const [ready, setReady] = useState(false);
  const onLoginPage = usePathname() === '/login';

  const check = useCallback(async (apply: boolean) => {
    try {
      const res = await fetch('/api/v1/auth/me', { cache: 'no-store' });
      if (res.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!res.ok) return;
      const { data } = await res.json();
      if (data?.mustChangePassword) {
        window.location.assign('/login?change=1');
        return;
      }
      if (apply) {
        setCurrentUser(data || OPEN_USER);
        setReady(true);
      }
    } catch {
      // Offline: keep what is on screen.
    }
  }, []);

  useEffect(() => {
    if (onLoginPage) return;
    check(true);
    // Notice an expired session when the person comes back to the tab.
    const onFocus = () => check(false);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [onLoginPage, check]);

  const updateUser = (updated: Partial<CurrentUser>) => setCurrentUser((prev) => ({ ...prev, ...updated }));
  const resetUser = () => {
    check(true);
  };

  const hasPermission = useCallback(
    (moduleKey: ErpModuleKey, capability: PermissionCapability): boolean => {
      const grants = currentUser.permissionGrants;
      if (!grants) return true; // sign-in switched off
      const mod = grants[moduleKey];
      return Boolean(mod?.canAccess && mod[capability]);
    },
    [currentUser.permissionGrants]
  );

  return (
    <UserContext.Provider value={{ currentUser, ready, updateUser, resetUser, hasPermission }}>
      {children}
    </UserContext.Provider>
  );
}

export function useCurrentUser() {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error('useCurrentUser must be used within a UserProvider');
  }
  return context;
}

export const useUserContext = useCurrentUser;

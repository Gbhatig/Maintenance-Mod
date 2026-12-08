'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type {
  ErpModuleKey,
  ModulePermissionFlags,
  PermissionCapability,
} from '@/lib/iam-constants';

export interface CurrentUser {
  name: string;
  role: string;
  email?: string;
  empCode?: string;
  department?: string;
  employeeUserId?: string;
  roleTemplateCode?: string;
  permissionGrants?: Partial<Record<ErpModuleKey, Partial<ModulePermissionFlags>>>;
}

interface UserContextType {
  currentUser: CurrentUser;
  updateUser: (user: Partial<CurrentUser>) => void;
  resetUser: () => void;
  hasPermission: (moduleKey: ErpModuleKey, capability: PermissionCapability) => boolean;
}

const DEFAULT_USER: CurrentUser = {
  name: 'Admin',
  role: 'Admin',
  email: 'admin@tgs-invent.com',
  empCode: 'EMP-0002',
  department: 'Administration',
};

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUserState] = useState<CurrentUser>(DEFAULT_USER);

  useEffect(() => {
    try {
      const sessionUser = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem('user') : null;
      if (sessionUser) {
        const u = JSON.parse(sessionUser);
        if (u && (u.name || u.username)) {
          setCurrentUserState({
            name: u.name || u.username,
            role: u.role || 'Admin',
            empCode: u.empCode || '',
            department: u.department || '',
            email: u.email || '',
            employeeUserId: u.employeeUserId,
            roleTemplateCode: u.roleTemplateCode,
            permissionGrants: u.permissionGrants,
          });
          return;
        }
      }
      const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('mm_current_user_v1') : null;
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.name) {
          setCurrentUserState({ ...DEFAULT_USER, ...parsed });
        }
      }
    } catch {}
  }, []);

  const updateUser = (updated: Partial<CurrentUser>) => {
    setCurrentUserState((prev) => {
      const next = { ...prev, ...updated };
      try {
        localStorage.setItem('mm_current_user_v1', JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const resetUser = () => {
    setCurrentUserState(DEFAULT_USER);
    try {
      localStorage.setItem('mm_current_user_v1', JSON.stringify(DEFAULT_USER));
    } catch {}
  };

  const hasPermission = useCallback(
    (moduleKey: ErpModuleKey, capability: PermissionCapability): boolean => {
      // When explicit permissionGrants are bound on the active IAM user, enforce them strictly
      const grants = currentUser.permissionGrants;
      if (!grants) return true;
      const mod = grants[moduleKey];
      if (!mod) return false;
      if (mod.canAccess === false) return false;
      return Boolean(mod[capability]);
    },
    [currentUser.permissionGrants]
  );

  return (
    <UserContext.Provider value={{ currentUser, updateUser, resetUser, hasPermission }}>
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

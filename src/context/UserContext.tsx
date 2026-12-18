'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import type {
  ErpModuleKey,
  ModulePermissionFlags,
  PermissionCapability,
} from '@/lib/iam-constants';
import { isSuperAdminRole } from '@/lib/roles';

export interface AssignedSiteSummary {
  id: string;
  code: string;
  name: string;
  site_type: string;
  is_global: boolean;
}

export interface CurrentUser {
  id?: string;
  username?: string;
  name: string;
  role: string;
  email?: string;
  empCode?: string;
  department?: string;
  employeeUserId?: string | null;
  roleTemplateCode?: string;
  isSuperAdmin?: boolean;
  siteIds?: string[];
  sites?: AssignedSiteSummary[];
  warehouseIds?: string[];
  landingPage?: string;
  permissionGrants?: Partial<Record<ErpModuleKey, Partial<ModulePermissionFlags>>>;
}

interface UserContextType {
  currentUser: CurrentUser;
  loading: boolean;
  isAuthenticated: boolean;
  isSuperAdmin: boolean;
  refreshUser: () => Promise<CurrentUser | null>;
  logout: () => Promise<void>;
  updateUser: (user: Partial<CurrentUser>) => void;
  resetUser: () => void;
  hasPermission: (moduleKey: ErpModuleKey, capability: PermissionCapability) => boolean;
}

const ANONYMOUS_USER: CurrentUser = {
  name: 'Guest',
  role: '',
  isSuperAdmin: false,
  siteIds: [],
  sites: [],
  warehouseIds: [],
};

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [currentUser, setCurrentUserState] = useState<CurrentUser>(ANONYMOUS_USER);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const refreshUser = useCallback(async (): Promise<CurrentUser | null> => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/auth/me', { cache: 'no-store' });
      if (!res.ok) {
        setCurrentUserState(ANONYMOUS_USER);
        setIsAuthenticated(false);
        return null;
      }
      const json = await res.json();
      const u = json?.data;
      if (!u) {
        setCurrentUserState(ANONYMOUS_USER);
        setIsAuthenticated(false);
        return null;
      }
      const hydrated: CurrentUser = {
        id: u.id,
        username: u.username,
        name: u.name || u.username || 'User',
        role: u.role || 'OPERATOR',
        email: u.email || '',
        empCode: u.empCode || '',
        department: u.department || '',
        employeeUserId: u.employeeUserId || null,
        roleTemplateCode: u.roleTemplateCode || u.role,
        isSuperAdmin: Boolean(u.is_super_admin ?? isSuperAdminRole(u.role)),
        siteIds: Array.isArray(u.site_ids) ? u.site_ids : [],
        sites: Array.isArray(u.sites) ? u.sites : [],
        warehouseIds: Array.isArray(u.warehouse_ids) ? u.warehouse_ids : [],
        landingPage: u.landing_page || 'DEFAULT',
        permissionGrants: u.permissionGrants,
      };
      setCurrentUserState(hydrated);
      setIsAuthenticated(true);
      return hydrated;
    } catch {
      setCurrentUserState(ANONYMOUS_USER);
      setIsAuthenticated(false);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await fetch('/api/v1/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    try {
      localStorage.removeItem('mm_active_site_id');
      localStorage.removeItem('mm_active_warehouse_id');
      localStorage.removeItem('mm_active_warehouse_ids');
      localStorage.removeItem('mm_current_user_v1');
      sessionStorage.removeItem('user');
    } catch {
      // ignore storage error
    }
    setCurrentUserState(ANONYMOUS_USER);
    setIsAuthenticated(false);
    router.replace('/login');
  }, [router]);

  const updateUser = useCallback((updated: Partial<CurrentUser>) => {
    setCurrentUserState((prev) => ({ ...prev, ...updated }));
  }, []);

  const resetUser = useCallback(() => {
    refreshUser();
  }, [refreshUser]);

  const isSuperAdmin = Boolean(currentUser.isSuperAdmin || isSuperAdminRole(currentUser.role));

  const hasPermission = useCallback(
    (moduleKey: ErpModuleKey, capability: PermissionCapability): boolean => {
      if (isSuperAdmin) return true;
      const grants = currentUser.permissionGrants;
      if (!grants) return false;
      const mod = grants[moduleKey];
      if (!mod) return false;
      if (mod.canAccess === false) return false;
      return Boolean(mod[capability]);
    },
    [currentUser.permissionGrants, isSuperAdmin]
  );

  return (
    <UserContext.Provider
      value={{
        currentUser,
        loading,
        isAuthenticated,
        isSuperAdmin,
        refreshUser,
        logout,
        updateUser,
        resetUser,
        hasPermission,
      }}
    >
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

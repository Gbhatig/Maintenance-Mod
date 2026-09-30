'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

export interface CurrentUser {
  name: string;
  role: string;
  email?: string;
  empCode?: string;
  department?: string;
}

interface UserContextType {
  currentUser: CurrentUser;
  updateUser: (user: Partial<CurrentUser>) => void;
  resetUser: () => void;
}

const DEFAULT_USER: CurrentUser = {
  name: 'SAM',
  role: 'SUPER_ADMIN',
  email: 'sam@foundry.com',
  empCode: 'EMP-0001',
  department: 'Administration',
};

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUserState] = useState<CurrentUser>(DEFAULT_USER);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('mm_current_user_v1');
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

  return (
    <UserContext.Provider value={{ currentUser, updateUser, resetUser }}>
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


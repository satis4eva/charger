'use client';

import type { User } from '@charger/api-client';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api';

interface AuthState {
  user: User | null;
  loading: boolean;
  reload: () => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthState>({ user: null, loading: true, reload: async () => {}, logout: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!(await api.auth.isSignedIn())) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      setUser(await api.me.get());
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
    const onChange = () => reload();
    window.addEventListener('charger-auth', onChange);
    return () => window.removeEventListener('charger-auth', onChange);
  }, [reload]);

  const logout = useCallback(async () => {
    await api.auth.logout();
    setUser(null);
  }, []);

  return <Ctx.Provider value={{ user, loading, reload, logout }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

/** Wrap pages that need sign-in (and optionally a role). Sends signed-out visitors to /login. */
export function RequireAuth({ children, role }: { children: ReactNode; role?: 'HOST' | 'SUPPORT' | 'ADMIN' }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
  }, [loading, user, router]);
  if (loading || !user) return <div className="p-10 text-center text-ink-faint">Loading…</div>;
  if (role && !user.roles.includes(role) && !user.roles.includes('ADMIN')) {
    return <div className="mx-auto max-w-lg p-10 text-center text-ink-soft">You don’t have access to this page.</div>;
  }
  return <>{children}</>;
}

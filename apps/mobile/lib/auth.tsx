import type { User } from '@charger/api-client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, onAuthChange } from './api';
import { registerForPush } from './push';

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
    try {
      if (!(await api.auth.isSignedIn())) {
        setUser(null);
        return;
      }
      const me = await api.me.get();
      setUser(me);
      registerForPush().catch(() => undefined);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
    const off = onAuthChange(reload);
    return () => {
      off();
    };
  }, [reload]);

  const logout = useCallback(async () => {
    await api.auth.logout();
    setUser(null);
  }, []);

  return <Ctx.Provider value={{ user, loading, reload, logout }}>{children}</Ctx.Provider>;
}

export const useAuth = () => useContext(Ctx);

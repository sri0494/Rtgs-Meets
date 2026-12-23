import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, refreshSession, setAccessToken } from './api';

export type Role = 'SUPER_ADMIN' | 'ADMIN' | 'EMPLOYEE';
<<<<<<< HEAD
export interface User { id: string; employeeCode: string; name: string; designation: string; email: string; role: Role; departmentId: string }
=======
export interface User { id: string; employeeCode: string; name: string; designation: string; email: string; role: Role; departmentId: string; departmentName?: string }
>>>>>>> 7828b662d7d35df1965861ad7d13fe1570ad8237
export type Perms = Record<string, boolean>;
interface Ctx {
  user: User | null; perms: Perms; loading: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  reload: () => Promise<void>;
  isReviewer: boolean;
}
const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }): JSX.Element {
  const [user, setUser] = useState<User | null>(null);
  const [perms, setPerms] = useState<Perms>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const me = await api<{ user: User; permissions: Perms }>('/auth/me');
    setUser(me.user);
    setPerms(me.permissions);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        if (await refreshSession()) await load();
      } finally {
        setLoading(false);
      }
    })();
  }, [load]);

  const value = useMemo<Ctx>(
    () => ({
      user, perms, loading, isReviewer: user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN',
      login: async (identifier, password) => {
        const r = await api<{ accessToken: string }>('/auth/login', { json: { identifier, password } });
        setAccessToken(r.accessToken);
        await load();
      },
      logout: async () => {
        await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
        setAccessToken(null);
        setUser(null);
        setPerms({});
      },
      reload: load,
    }),
    [user, perms, loading, load],
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): Ctx {
  const c = useContext(AuthCtx);
  if (!c) throw new Error('AuthProvider missing');
  return c;
}

import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, setUnauthorizedHandler, tokenStore } from '@/lib/api';
import { QK_AUTH_ME } from '@/lib/queryKeys';
import { loginPath } from './returnUrl';

export type Role = 'ADMIN_HR' | 'MANAGER' | 'EMPLOYEE';
export interface User {
  id: string;
  email: string;
  role: Role;
}

interface AuthState {
  user: User | null;
  isLoading: boolean;
  isError: boolean;
  refetch: () => void;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const hasToken = !!tokenStore.get();

  const {
    data: user,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: [...QK_AUTH_ME],
    queryFn: () => api<User>('/auth/me'),
    enabled: hasToken,
    retry: false,
    staleTime: 60_000,
  });

  const logout = useCallback(() => {
    tokenStore.clear();
    qc.clear();
    navigate('/login', { replace: true });
  }, [qc, navigate]);

  // 401 → xóa token, về trang đăng nhập kèm returnUrl.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (!tokenStore.get()) return;
      tokenStore.clear();
      qc.clear();
      navigate(loginPath(location.pathname + location.search), { replace: true });
    });
  }, [qc, navigate, location.pathname, location.search]);

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await api<{ accessToken: string; user: User }>('/auth/login', {
        method: 'POST',
        body: { email, password },
        auth: false,
      });
      tokenStore.set(res.accessToken);
      qc.setQueryData([...QK_AUTH_ME], res.user);
    },
    [qc],
  );

  const value = useMemo<AuthState>(
    () => ({
      user: hasToken ? (user ?? null) : null,
      isLoading: hasToken && isLoading,
      isError: hasToken && isError,
      refetch: () => void refetch(),
      login,
      logout,
    }),
    [hasToken, user, isLoading, isError, refetch, login, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải nằm trong AuthProvider');
  return ctx;
}

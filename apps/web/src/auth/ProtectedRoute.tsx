import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { tokenStore } from '@/lib/api';
import { useAuth } from './AuthContext';
import { loginPath } from './returnUrl';

export function ProtectedRoute() {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (!tokenStore.get()) {
    return <Navigate to={loginPath(location.pathname + location.search)} replace />;
  }
  if (isLoading) {
    return <div className="p-6 text-center text-muted-foreground">Đang tải...</div>;
  }
  if (!user) return null; // 401 handler sẽ chuyển hướng
  return <Outlet />;
}

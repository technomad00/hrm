import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { tokenStore } from '@/lib/api';
import { useAuth } from './AuthContext';
import { loginPath } from './returnUrl';

export function ProtectedRoute() {
  const { user, isLoading, isError, refetch } = useAuth();
  const location = useLocation();
  if (!tokenStore.get()) {
    return <Navigate to={loginPath(location.pathname + location.search)} replace />;
  }
  if (isLoading) {
    return <div className="p-6 text-center text-muted-foreground">Đang tải...</div>;
  }
  if (isError) {
    return (
      <div className="p-6 text-center">
        <p className="mb-3 text-destructive">
          Không thể tải thông tin tài khoản. Vui lòng kiểm tra kết nối và thử lại.
        </p>
        <Button onClick={() => refetch()}>Thử lại</Button>
      </div>
    );
  }
  if (!user) return null; // 401 handler sẽ chuyển hướng
  return <Outlet />;
}

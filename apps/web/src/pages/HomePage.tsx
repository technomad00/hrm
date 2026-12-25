import { Navigate } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { DashboardPage } from '@/pages/DashboardPage';

// ADMIN_HR thấy dashboard; vai trò khác vào thẳng trang "Của tôi".
export function HomePage() {
  const { user } = useAuth();
  if (user?.role === 'ADMIN_HR') return <DashboardPage />;
  return <Navigate to="/me" replace />;
}

import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/auth/AuthContext';
import { canManageOrg } from '@/auth/permissions';
import { ProtectedRoute } from '@/auth/ProtectedRoute';
import { Layout } from '@/components/Layout';
import { HomePage } from '@/pages/HomePage';
import { OrgPage } from '@/pages/OrgPage';
import { EmployeeDetailPage } from '@/pages/EmployeeDetailPage';
import { EmployeeFormPage } from '@/pages/EmployeeFormPage';
import { EmployeesPage } from '@/pages/EmployeesPage';
import { LoginPage } from '@/pages/LoginPage';

function RequireAdmin() {
  const { user } = useAuth();
  return canManageOrg(user?.role) ? <Outlet /> : <Navigate to="/employees" replace />;
}

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="employees" element={<EmployeesPage />} />
            <Route element={<RequireAdmin />}>
              <Route path="employees/new" element={<EmployeeFormPage />} />
              <Route path="employees/:id/edit" element={<EmployeeFormPage />} />
            </Route>
            <Route path="employees/:id" element={<EmployeeDetailPage />} />
            <Route path="org" element={<OrgPage />} />
            <Route path="*" element={<p>Không tìm thấy trang.</p>} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  );
}

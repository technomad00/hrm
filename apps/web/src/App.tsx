import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/auth/AuthContext';
import { canManageOrg } from '@/auth/permissions';
import { ProtectedRoute } from '@/auth/ProtectedRoute';
import { Layout } from '@/components/Layout';
import { AccountsPage } from '@/pages/AccountsPage';
import { ChangePasswordPage } from '@/pages/ChangePasswordPage';
import { HomePage } from '@/pages/HomePage';
import { AssetCategoriesPage } from '@/pages/AssetCategoriesPage';
import { AssetDetailPage } from '@/pages/AssetDetailPage';
import { AssetFormPage } from '@/pages/AssetFormPage';
import { AssetLabelsPage } from '@/pages/AssetLabelsPage';
import { HandoverPage } from '@/pages/HandoverPage';
import { AssetsPage } from '@/pages/AssetsPage';
import { MePage } from '@/pages/MePage';
import { OrgPage } from '@/pages/OrgPage';
import { EmployeeDetailPage } from '@/pages/EmployeeDetailPage';
import { EmployeeFormPage } from '@/pages/EmployeeFormPage';
import { EmployeesPage } from '@/pages/EmployeesPage';
import { LeaveApprovalsPage } from '@/pages/LeaveApprovalsPage';
import { LeaveBalancesPage } from '@/pages/LeaveBalancesPage';
import { LeavePage } from '@/pages/LeavePage';
import { LeaveTypesPage } from '@/pages/LeaveTypesPage';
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
          {/* Trang in: không có khung menu */}
          <Route element={<RequireAdmin />}>
            <Route path="assets/labels" element={<AssetLabelsPage />} />
            <Route path="assets/:id/handover/:assignmentId" element={<HandoverPage />} />
          </Route>
          <Route element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="me" element={<MePage />} />
            <Route path="employees" element={<EmployeesPage />} />
            <Route element={<RequireAdmin />}>
              <Route path="leave/types" element={<LeaveTypesPage />} />
              <Route path="leave/balances" element={<LeaveBalancesPage />} />
              <Route path="accounts" element={<AccountsPage />} />
              <Route path="employees/new" element={<EmployeeFormPage />} />
              <Route path="employees/:id/edit" element={<EmployeeFormPage />} />
            </Route>
            <Route path="employees/:id" element={<EmployeeDetailPage />} />
            <Route path="account/password" element={<ChangePasswordPage />} />
            <Route path="leave" element={<LeavePage />} />
            <Route path="leave/approvals" element={<LeaveApprovalsPage />} />
            <Route path="org" element={<OrgPage />} />
            <Route path="assets" element={<AssetsPage />} />
            <Route path="assets/new" element={<AssetFormPage />} />
            <Route path="assets/categories" element={<AssetCategoriesPage />} />
            <Route path="assets/:id" element={<AssetDetailPage />} />
            <Route path="assets/:id/edit" element={<AssetFormPage />} />
            <Route path="*" element={<p>Không tìm thấy trang.</p>} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  );
}

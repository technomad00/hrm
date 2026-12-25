import { Route, Routes } from 'react-router-dom';
import { AuthProvider } from '@/auth/AuthContext';
import { ProtectedRoute } from '@/auth/ProtectedRoute';
import { Layout } from '@/components/Layout';
import { HomePage } from '@/pages/HomePage';
import { OrgPage } from '@/pages/OrgPage';
import { LoginPage } from '@/pages/LoginPage';

export function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="org" element={<OrgPage />} />
            <Route path="*" element={<p>Không tìm thấy trang.</p>} />
          </Route>
        </Route>
      </Routes>
    </AuthProvider>
  );
}

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth, type Role } from '@/auth/AuthContext';
import { AccountControls } from '@/components/AccountControls';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { createAccountSchema, ROLE_OPTIONS, SELECT_CLASS, type Account } from '@/lib/accounts';

// Khối "Tài khoản đăng nhập" trên trang chi tiết nhân viên (chỉ ADMIN_HR thấy).
export function EmployeeAccountCard({
  employeeId,
  email,
  canCreate,
}: {
  employeeId: string;
  email: string | null;
  canCreate: boolean;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [role, setRole] = useState<Role>('EMPLOYEE');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const q = useQuery({
    queryKey: ['account-of', employeeId],
    queryFn: () => api<Account[]>(`/accounts?employeeId=${employeeId}`),
  });
  const create = useMutation({
    mutationFn: (b: { role: Role; password: string }) =>
      api<Account>('/accounts', { method: 'POST', body: { employeeId, ...b } }),
    onSuccess: () => {
      setPassword('');
      setError('');
      void qc.invalidateQueries({ queryKey: ['account-of', employeeId] });
      void qc.invalidateQueries({ queryKey: ['accounts'] });
    },
    onError: (e) => setError(e.message),
  });
  const account = q.data?.[0];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Tài khoản đăng nhập</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {q.isLoading && <p>Đang tải…</p>}
        {q.isError && <p className="text-destructive">Không tải được tài khoản.</p>}
        {account && (
          <>
            <p>
              Email đăng nhập: <span className="font-mono break-all">{account.email}</span>{' '}
              <span className={account.isActive ? 'text-green-700' : 'text-destructive'}>
                ({account.isActive ? 'đang hoạt động' : 'đã khóa'})
              </span>
            </p>
            <AccountControls account={account} isSelf={account.id === user?.id} />
          </>
        )}
        {q.data && !account && !canCreate && (
          <p className="text-muted-foreground">
            Nhân viên đã nghỉ việc nên không tạo được tài khoản.
          </p>
        )}
        {q.data && !account && canCreate && !email && (
          <p className="text-muted-foreground">
            Cần nhập email cho nhân viên (bấm Sửa) trước khi tạo tài khoản. Email đăng nhập chính là
            email nhân viên.
          </p>
        )}
        {q.data && !account && canCreate && email && (
          <form
            noValidate
            className="space-y-3"
            onSubmit={(ev) => {
              ev.preventDefault();
              const r = createAccountSchema.safeParse({ role, password });
              if (!r.success) return setError(r.error.issues[0].message);
              setError('');
              create.mutate(r.data);
            }}
          >
            <p className="text-muted-foreground">
              Chưa có tài khoản. Email đăng nhập:{' '}
              <span className="font-mono break-all">{email}</span>
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="acc-role">Vai trò</Label>
                <select
                  id="acc-role"
                  className={SELECT_CLASS}
                  value={role}
                  onChange={(e) => setRole(e.target.value as Role)}
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="acc-pw">Mật khẩu ban đầu</Label>
                <Input
                  id="acc-pw"
                  type="text"
                  autoComplete="off"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>
            {error && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? 'Đang tạo…' : 'Tạo tài khoản'}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

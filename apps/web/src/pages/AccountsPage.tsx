import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { AccountControls } from '@/components/AccountControls';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Role } from '@/auth/AuthContext';
import { api } from '@/lib/api';
import {
  createAccountFromPageSchema,
  ROLE_OPTIONS,
  SELECT_CLASS,
  withoutAccount,
  type Account,
} from '@/lib/accounts';

type EmpOption = { id: string; employeeCode: string; fullName: string };

function CreateAccountForm({ accounts }: { accounts: Account[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [employeeId, setEmployeeId] = useState('');
  const [role, setRole] = useState<Role>('EMPLOYEE');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const opts = useQuery({
    queryKey: ['employee-options', 'without-account'],
    queryFn: () => api<EmpOption[]>('/employees/options?withoutAccount=true'),
    enabled: open,
    staleTime: 0,
  });
  const candidates = withoutAccount(opts.data ?? [], accounts);
  const create = useMutation({
    mutationFn: (b: { employeeId: string; role: Role; password: string }) =>
      api<Account>('/accounts', { method: 'POST', body: b }),
    onSuccess: () => {
      setPassword('');
      setEmployeeId('');
      setError('');
      setOpen(false);
      void qc.invalidateQueries({ queryKey: ['accounts'] });
      void qc.invalidateQueries({ queryKey: ['account-of'] });
      void qc.invalidateQueries({ queryKey: ['employee-options'] });
    },
    onError: (e) => setError(e.message),
  });

  if (!open) return <Button onClick={() => setOpen(true)}>Tạo tài khoản</Button>;
  return (
    <form
      noValidate
      className="space-y-3 rounded-md border bg-card p-3"
      onSubmit={(ev) => {
        ev.preventDefault();
        const r = createAccountFromPageSchema.safeParse({ employeeId, role, password });
        if (!r.success) return setError(r.error.issues[0].message);
        setError('');
        create.mutate(r.data);
      }}
    >
      <p className="text-sm text-muted-foreground">
        Email đăng nhập chính là email của nhân viên (nhân viên phải có email).
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="min-w-0 space-y-1">
          <Label htmlFor="new-acc-emp">Nhân viên</Label>
          <select
            id="new-acc-emp"
            className={SELECT_CLASS}
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
          >
            <option value="">— Chọn nhân viên —</option>
            {candidates.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName} ({e.employeeCode})
              </option>
            ))}
          </select>
          {opts.data && candidates.length === 0 && (
            <p className="text-xs text-muted-foreground">
              Mọi nhân viên đang làm đều đã có tài khoản.
            </p>
          )}
        </div>
        <div className="min-w-0 space-y-1">
          <Label htmlFor="new-acc-role">Vai trò</Label>
          <select
            id="new-acc-role"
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
        <div className="min-w-0 space-y-1">
          <Label htmlFor="new-acc-pw">Mật khẩu ban đầu</Label>
          <Input
            id="new-acc-pw"
            type="text"
            autoComplete="off"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? 'Đang tạo…' : 'Tạo tài khoản'}
        </Button>
        <Button type="button" variant="outline" onClick={() => setOpen(false)}>
          Hủy
        </Button>
      </div>
    </form>
  );
}

export function AccountsPage() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: ['accounts'], queryFn: () => api<Account[]>('/accounts') });

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Tài khoản</h1>
        <p className="text-sm text-muted-foreground">
          Tạo tài khoản tại đây hoặc ở trang chi tiết của từng nhân viên.
        </p>
      </div>
      <CreateAccountForm accounts={q.data ?? []} />
      {q.isLoading && <p className="text-sm">Đang tải…</p>}
      {q.isError && (
        <p role="alert" className="text-sm text-destructive">
          Không tải được danh sách tài khoản.
        </p>
      )}
      <ul className="space-y-3">
        {q.data?.map((a) => (
          <li key={a.id} className="space-y-2 rounded-md border bg-card p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="min-w-0">
                <div className="break-all font-medium">{a.email}</div>
                <div className="text-sm text-muted-foreground">
                  {a.employee ? (
                    <Link to={`/employees/${a.employee.id}`} className="underline">
                      {a.employee.fullName} ({a.employee.employeeCode})
                    </Link>
                  ) : (
                    'Không gắn nhân viên'
                  )}
                </div>
              </div>
              <span
                className={`text-xs font-medium ${a.isActive ? 'text-green-700' : 'text-destructive'}`}
              >
                {a.isActive ? 'Đang hoạt động' : 'Đã khóa'}
              </span>
            </div>
            <AccountControls account={a} isSelf={a.id === user?.id} />
          </li>
        ))}
      </ul>
    </div>
  );
}

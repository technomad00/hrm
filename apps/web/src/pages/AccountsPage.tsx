import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { AccountControls } from '@/components/AccountControls';
import { api } from '@/lib/api';
import type { Account } from '@/lib/accounts';

export function AccountsPage() {
  const { user } = useAuth();
  const q = useQuery({ queryKey: ['accounts'], queryFn: () => api<Account[]>('/accounts') });

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Tài khoản</h1>
        <p className="text-sm text-muted-foreground">
          Tạo tài khoản mới tại trang chi tiết của từng nhân viên.
        </p>
      </div>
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

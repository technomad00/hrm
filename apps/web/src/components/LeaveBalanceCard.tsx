import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { formatDays, type LeaveBalance } from '@/lib/leave';

export function BalanceSummary({ b }: { b: LeaveBalance }) {
  return (
    <div className="space-y-1 text-sm">
      <div>
        <span
          className={
            b.remainingDays < 0
              ? 'text-2xl font-semibold text-destructive'
              : 'text-2xl font-semibold'
          }
        >
          {formatDays(b.remainingDays)}
        </span>{' '}
        <span className="text-muted-foreground">
          / {formatDays(b.totalDays)} ngày (năm {b.year})
        </span>
      </div>
      <div className="text-muted-foreground">
        Đã dùng {formatDays(b.usedDays)} · Đang chờ duyệt {formatDays(b.pendingDays)}
      </div>
      {b.remainingDays < 0 && (
        <div className="text-destructive">
          Đã vượt quỹ phép {formatDays(-b.remainingDays)} ngày.
        </div>
      )}
    </div>
  );
}

// Dùng ở trang chi tiết nhân viên (và có thể tái sử dụng cho trang tự phục vụ T10).
export function EmployeeLeaveBalance({ employeeId }: { employeeId: string }) {
  const q = useQuery({
    queryKey: ['leave-balance', 'employee', employeeId],
    queryFn: () => api<LeaveBalance>(`/leave-balances/employee/${employeeId}`),
  });
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Đang tải…</p>;
  if (q.isError) return <p className="text-sm text-destructive">Không tải được số ngày phép.</p>;
  return <BalanceSummary b={q.data!} />;
}

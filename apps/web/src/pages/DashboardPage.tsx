import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { StatusBadge } from '@/components/AssetBadges';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { api } from '@/lib/api';
import { fmtDate, fmtMoney } from '@/lib/assets';
import { formatDays } from '@/lib/leave';
import type { Dashboard } from '@/lib/me';

function Stat({ label, value, to }: { label: string; value: string | number; to?: string }) {
  const body = (
    <>
      <div className="text-2xl font-semibold">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </>
  );
  return (
    <div className="rounded-md border bg-card p-3">
      {to ? (
        <Link to={to} className="block hover:underline">
          {body}
        </Link>
      ) : (
        body
      )}
    </div>
  );
}

export function DashboardPage() {
  const q = useQuery({ queryKey: ['dashboard'], queryFn: () => api<Dashboard>('/dashboard') });
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Đang tải…</p>;
  if (q.isError || !q.data) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {q.error?.message ?? 'Không tải được dữ liệu.'}
      </p>
    );
  }
  const { employees: e, assets: a, leave: l } = q.data;

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Tổng quan</h1>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Nhân viên đang làm" value={e.active} to="/employees" />
        <Stat
          label={`Vào làm tháng ${e.month.slice(5)}/${e.month.slice(0, 4)}`}
          value={e.joinedThisMonth}
        />
        <Stat label="Nghỉ việc trong tháng" value={e.leftThisMonth} />
        <Stat label="Đơn nghỉ chờ duyệt" value={l.pendingRequests} to="/leave/approvals" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Nhân viên theo phòng ban</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y text-sm">
              {e.byDepartment.map((d) => (
                <li key={d.departmentId ?? 'none'} className="flex justify-between py-1.5">
                  <span>{d.name}</span>
                  <span className="font-medium">{d.count}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Ai nghỉ hôm nay</CardTitle>
          </CardHeader>
          <CardContent>
            {l.onLeaveToday.length === 0 ? (
              <p className="text-sm text-muted-foreground">Hôm nay không có ai nghỉ.</p>
            ) : (
              <ul className="divide-y text-sm">
                {l.onLeaveToday.map((r) => (
                  <li key={r.id} className="py-1.5">
                    <div className="font-medium">
                      {r.employee.fullName}{' '}
                      <span className="font-normal text-muted-foreground">
                        ({r.employee.employeeCode})
                      </span>
                    </div>
                    <div className="text-muted-foreground">
                      {r.type.name} · {fmtDate(r.fromDate)} – {fmtDate(r.toDate)} ·{' '}
                      {formatDays(r.days)} ngày
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Tài sản</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Stat label="Tổng số tài sản" value={a.total} to="/assets" />
            <Stat label="Tổng giá trị (không gồm Thanh lý, Mất)" value={fmtMoney(a.totalValue)} />
            <Stat label="Sắp hết bảo hành (≤ 30 ngày)" value={a.warrantyExpiringSoon} />
          </div>
          <ul className="flex flex-wrap gap-3 text-sm">
            {a.byStatus.map((s) => (
              <li key={s.status} className="flex items-center gap-1.5">
                <StatusBadge status={s.status} />
                <span className="font-medium">{s.count}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

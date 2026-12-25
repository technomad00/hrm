import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { formatDays, type LeaveBalance } from '@/lib/leave';
import { FIELD } from '@/pages/AssetsPage';

interface Row extends LeaveBalance {
  employee: { id: string; employeeCode: string; fullName: string };
}

export function LeaveBalancesPage() {
  const qc = useQueryClient();
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null);
  const [error, setError] = useState('');
  const list = useQuery({
    queryKey: ['leave-balances', year],
    queryFn: () => api<{ year: number; items: Row[] }>(`/leave-balances?year=${year}`),
  });
  const save = useMutation({
    mutationFn: (v: { id: string; totalDays: number }) =>
      api(`/leave-balances/employee/${v.id}`, {
        method: 'PATCH',
        body: { year, totalDays: v.totalDays },
      }),
    onSuccess: () => {
      setEditing(null);
      setError('');
      void qc.invalidateQueries({ queryKey: ['leave-balances'] });
      void qc.invalidateQueries({ queryKey: ['leave-balance'] });
    },
    onError: (e) => setError(e.message),
  });

  function submit() {
    if (!editing) return;
    const n = Number(editing.value.replace(',', '.'));
    if (
      editing.value.trim() === '' ||
      !Number.isFinite(n) ||
      n < 0 ||
      Math.round(n * 10) !== n * 10
    ) {
      return setError('Số ngày phép phải ≥ 0 và tối đa 1 chữ số thập phân');
    }
    setError('');
    save.mutate({ id: editing.id, totalDays: n });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Quỹ phép nhân viên</h1>
        <select
          aria-label="Năm"
          className={`${FIELD} w-28`}
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
        >
          {[thisYear - 1, thisYear, thisYear + 1].map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>
      <Card>
        <CardContent className="space-y-3 pt-6">
          {error && (
            <p role="alert" className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
              {error}
            </p>
          )}
          {list.isLoading && <p className="text-sm text-muted-foreground">Đang tải…</p>}
          <ul className="divide-y">
            {list.data?.items.map((r) => (
              <li
                key={r.employee.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3"
              >
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/employees/${r.employee.id}`}
                    className="break-words font-medium hover:underline"
                  >
                    {r.employee.fullName}
                  </Link>
                  <div className="text-xs text-muted-foreground">
                    {r.employee.employeeCode} · Đã dùng {formatDays(r.usedDays)} · Chờ duyệt{' '}
                    {formatDays(r.pendingDays)} ·{' '}
                    <span className={r.remainingDays < 0 ? 'text-destructive' : ''}>
                      Còn {formatDays(r.remainingDays)}
                    </span>
                  </div>
                </div>
                {editing?.id === r.employee.id ? (
                  <div className="flex items-center gap-1">
                    <Input
                      aria-label={`Tổng ngày phép của ${r.employee.fullName}`}
                      className="w-20"
                      inputMode="decimal"
                      value={editing.value}
                      onChange={(e) => setEditing({ id: r.employee.id, value: e.target.value })}
                    />
                    <Button size="sm" onClick={submit} disabled={save.isPending}>
                      Lưu
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditing(null);
                        setError('');
                      }}
                    >
                      Hủy
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 text-sm">
                    <span>Tổng {formatDays(r.totalDays)} ngày</span>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setError('');
                        setEditing({ id: r.employee.id, value: String(r.totalDays) });
                      }}
                    >
                      Sửa
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

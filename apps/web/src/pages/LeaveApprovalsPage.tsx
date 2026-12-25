import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiError, api } from '@/lib/api';
import { formatDate } from '@/lib/employees';
import { formatDays, HALF_LABEL, type LeaveToday, type PendingLeaveRequest } from '@/lib/leave';
import { FIELD } from '@/pages/AssetsPage';

function PendingItem({ r }: { r: PendingLeaveRequest }) {
  const qc = useQueryClient();
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const decide = useMutation({
    mutationFn: (action: 'approve' | 'reject') =>
      api(`/leave-requests/${r.id}/${action}`, { method: 'POST', body: { note } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['leave-requests'] });
      void qc.invalidateQueries({ queryKey: ['leave-balance'] });
    },
    onError: (e) => setError(e instanceof ApiError ? e.message : 'Có lỗi xảy ra'),
  });
  const reject = () => {
    if (!note.trim()) return setError('Vui lòng nhập lý do từ chối');
    setError('');
    decide.mutate('reject');
  };
  return (
    <li className="space-y-3 py-4 text-sm">
      <div className="space-y-1">
        <div className="font-medium break-words">
          {r.employee.fullName}{' '}
          <span className="font-normal text-muted-foreground">
            ({r.employee.employeeCode}
            {r.employee.department && ` · ${r.employee.department.name}`})
          </span>
        </div>
        <div>
          {r.type.name} · {formatDays(r.days)} ngày
          {r.halfDay !== 'NONE' && ` (${HALF_LABEL[r.halfDay]})`}
        </div>
        <div className="text-muted-foreground">
          {formatDate(r.fromDate)}
          {r.toDate !== r.fromDate && ` → ${formatDate(r.toDate)}`}
        </div>
        {r.reason && <div className="break-words text-muted-foreground">Lý do: {r.reason}</div>}
        {r.exceedsBalance && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-2 text-destructive"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Đơn này vượt quỹ phép {formatDays(r.exceedDays)} ngày. Vẫn có thể duyệt, quỹ sẽ âm.
            </span>
          </div>
        )}
      </div>
      <input
        className={FIELD}
        placeholder="Ghi chú (bắt buộc khi từ chối)"
        aria-label="Ghi chú"
        maxLength={500}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={decide.isPending} onClick={() => decide.mutate('approve')}>
          Duyệt
        </Button>
        <Button size="sm" variant="outline" disabled={decide.isPending} onClick={reject}>
          Từ chối
        </Button>
      </div>
    </li>
  );
}

export function LeaveTodayCard() {
  const today = useQuery({
    queryKey: ['leave-requests', 'today'],
    queryFn: () => api<LeaveToday>('/leave-requests/today'),
    retry: false,
  });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Ai nghỉ hôm nay{today.data && ` (${formatDate(today.data.date)})`}</CardTitle>
      </CardHeader>
      <CardContent>
        {today.isLoading ? (
          <p className="text-sm text-muted-foreground">Đang tải…</p>
        ) : today.isError ? (
          <p role="alert" className="text-sm text-destructive">
            Không tải được danh sách
          </p>
        ) : today.data!.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">Hôm nay không có ai nghỉ.</p>
        ) : (
          <ul className="divide-y text-sm">
            {today.data!.items.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="break-words">
                  {i.employee.fullName}{' '}
                  <span className="text-muted-foreground">
                    ({i.employee.employeeCode}
                    {i.employee.department && ` · ${i.employee.department.name}`})
                  </span>
                </span>
                <span className="rounded-full border px-2 py-0.5 text-xs">
                  {HALF_LABEL[i.halfDay]} · {i.type.name}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function LeaveApprovalsPage() {
  const { user } = useAuth();
  const pending = useQuery({
    queryKey: ['leave-requests', 'pending'],
    queryFn: () => api<PendingLeaveRequest[]>('/leave-requests/pending'),
    retry: false,
  });
  const canSeeToday = user?.role === 'ADMIN_HR' || user?.role === 'MANAGER';
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Duyệt nghỉ phép</h1>
      <Card>
        <CardHeader>
          <CardTitle>Đơn chờ tôi duyệt</CardTitle>
        </CardHeader>
        <CardContent>
          {pending.isLoading ? (
            <p className="text-sm text-muted-foreground">Đang tải…</p>
          ) : pending.isError ? (
            <p role="alert" className="text-sm text-destructive">
              Không tải được danh sách
            </p>
          ) : pending.data!.length === 0 ? (
            <p className="text-sm text-muted-foreground">Không có đơn nào đang chờ bạn duyệt.</p>
          ) : (
            <ul className="divide-y">
              {pending.data!.map((r) => (
                <PendingItem key={r.id} r={r} />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      {canSeeToday && <LeaveTodayCard />}
    </div>
  );
}

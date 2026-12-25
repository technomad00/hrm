import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { BalanceSummary } from '@/components/LeaveBalanceCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError, api } from '@/lib/api';
import { formatDate } from '@/lib/employees';
import {
  formatDays,
  HALF_LABEL,
  STATUS_LABEL,
  type HalfDay,
  type LeaveBalance,
  type LeavePreview,
  type LeaveRequest,
  type LeaveType,
} from '@/lib/leave';
import { FIELD } from '@/pages/AssetsPage';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function LeavePage() {
  const qc = useQueryClient();
  const [typeId, setTypeId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [halfDay, setHalfDay] = useState<HalfDay>('NONE');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [ok, setOk] = useState('');

  const types = useQuery({
    queryKey: ['leave-types'],
    queryFn: () => api<LeaveType[]>('/leave-types'),
  });
  const balance = useQuery({
    queryKey: ['leave-balance', 'me'],
    queryFn: () => api<LeaveBalance>('/leave-balances/me'),
    retry: false,
  });
  const mine = useQuery({
    queryKey: ['leave-requests', 'mine'],
    queryFn: () => api<LeaveRequest[]>('/leave-requests/mine'),
    retry: false,
  });

  const selectedType = typeId || types.data?.[0]?.id || '';
  const ready = ISO.test(fromDate) && ISO.test(toDate) && !!selectedType;
  const preview = useQuery({
    queryKey: ['leave-preview', selectedType, fromDate, toDate, halfDay],
    queryFn: () =>
      api<LeavePreview>('/leave-requests/preview', {
        method: 'POST',
        body: { typeId: selectedType, fromDate, toDate, halfDay },
      }),
    enabled: ready,
    retry: false,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['leave-balance'] });
    void qc.invalidateQueries({ queryKey: ['leave-requests'] });
  };
  const create = useMutation({
    mutationFn: () =>
      api('/leave-requests', {
        method: 'POST',
        body: { typeId: selectedType, fromDate, toDate, halfDay, reason },
      }),
    onSuccess: () => {
      setFromDate('');
      setToDate('');
      setHalfDay('NONE');
      setReason('');
      setError('');
      setOk('Đã gửi đơn nghỉ, đang chờ duyệt.');
      refresh();
    },
    onError: (e) => {
      setOk('');
      setError(e.message);
    },
  });
  const cancel = useMutation({
    mutationFn: (id: string) => api(`/leave-requests/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      setError('');
      setOk('Đã hủy đơn.');
      refresh();
    },
    onError: (e) => {
      setOk('');
      setError(e.message);
    },
  });

  function onFrom(v: string) {
    setFromDate(v);
    if (!toDate || toDate < v) setToDate(v);
  }
  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setOk('');
    if (!ready) return setError('Vui lòng chọn loại nghỉ, ngày bắt đầu và ngày kết thúc');
    if (preview.isError) return setError(preview.error.message);
    setError('');
    create.mutate();
  }

  const noEmployee =
    (balance.error instanceof ApiError && balance.error.status === 400) ||
    (mine.error instanceof ApiError && mine.error.status === 400);
  const p = preview.data;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-xl font-semibold">Nghỉ phép</h1>
      {noEmployee ? (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            Tài khoản này chưa gắn với hồ sơ nhân viên nên chưa dùng được chức năng nghỉ phép (ví dụ
            tài khoản quản trị). Nếu bạn là nhân viên, vui lòng liên hệ HR để được gắn hồ sơ.
          </CardContent>
        </Card>
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Phép năm còn lại</CardTitle>
            </CardHeader>
            <CardContent>
              {balance.data ? (
                <BalanceSummary b={balance.data} />
              ) : (
                <p className="text-sm text-muted-foreground">Đang tải…</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Tạo đơn nghỉ</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={onSubmit} noValidate className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="l-type">Loại nghỉ</Label>
                  <select
                    id="l-type"
                    className={FIELD}
                    value={selectedType}
                    onChange={(e) => setTypeId(e.target.value)}
                  >
                    {types.data?.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                        {t.deductsBalance ? '' : ' (không trừ phép)'}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="l-from">Từ ngày</Label>
                    <Input
                      id="l-from"
                      type="date"
                      value={fromDate}
                      onChange={(e) => onFrom(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="l-to">Đến ngày</Label>
                    <Input
                      id="l-to"
                      type="date"
                      min={fromDate || undefined}
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="l-half">Thời lượng (nửa ngày chỉ khi nghỉ trong 1 ngày)</Label>
                  <select
                    id="l-half"
                    className={FIELD}
                    value={halfDay}
                    onChange={(e) => setHalfDay(e.target.value as HalfDay)}
                  >
                    {(Object.keys(HALF_LABEL) as HalfDay[]).map((h) => (
                      <option key={h} value={h}>
                        {HALF_LABEL[h]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="l-reason">Lý do</Label>
                  <textarea
                    id="l-reason"
                    className={`${FIELD} h-auto`}
                    rows={2}
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </div>

                {ready && preview.isError && (
                  <p role="alert" className="text-sm text-destructive">
                    {preview.error.message}
                  </p>
                )}
                {p && (
                  <div className="space-y-1 rounded-md bg-muted p-3 text-sm" aria-live="polite">
                    <div>
                      Số ngày nghỉ: <strong>{formatDays(p.days)}</strong>
                      {p.deductsBalance && (
                        <>
                          {' '}
                          · Phép còn lại: <strong>{formatDays(p.balance.remainingDays)}</strong>
                        </>
                      )}
                    </div>
                    {p.exceedsBalance && (
                      <div className="flex items-start gap-1 text-destructive">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>
                          Đơn vượt phép còn lại {formatDays(p.exceedDays)} ngày. Bạn vẫn có thể gửi,
                          quản lý sẽ xem xét khi duyệt.
                        </span>
                      </div>
                    )}
                  </div>
                )}
                {error && (
                  <p
                    role="alert"
                    className="rounded-md bg-destructive/10 p-2 text-sm text-destructive"
                  >
                    {error}
                  </p>
                )}
                {ok && <p className="rounded-md bg-muted p-2 text-sm">{ok}</p>}
                <Button type="submit" disabled={create.isPending} className="w-full sm:w-auto">
                  {create.isPending ? 'Đang gửi…' : 'Gửi đơn'}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Đơn của tôi</CardTitle>
            </CardHeader>
            <CardContent>
              {mine.isLoading && <p className="text-sm text-muted-foreground">Đang tải…</p>}
              {mine.data?.length === 0 && (
                <p className="text-sm text-muted-foreground">Chưa có đơn nghỉ nào.</p>
              )}
              <ul className="divide-y">
                {mine.data?.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                    <div className="min-w-0 flex-1 space-y-0.5 text-sm">
                      <div className="font-medium">
                        {r.type.name} · {formatDays(r.days)} ngày
                        {r.halfDay !== 'NONE' && ` (${HALF_LABEL[r.halfDay].toLowerCase()})`}
                      </div>
                      <div className="text-muted-foreground">
                        {formatDate(r.fromDate)}
                        {r.toDate !== r.fromDate && ` → ${formatDate(r.toDate)}`}
                      </div>
                      {r.reason && (
                        <div className="break-words text-muted-foreground">{r.reason}</div>
                      )}
                      {r.approverNote && (
                        <div className="break-words text-muted-foreground">
                          Ghi chú: {r.approverNote}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full border px-2 py-0.5 text-xs">
                          {STATUS_LABEL[r.status]}
                        </span>
                        {r.exceedsBalance && (
                          <span className="text-xs text-destructive">
                            Vượt {formatDays(r.exceedDays)} ngày
                          </span>
                        )}
                      </div>
                    </div>
                    {r.status === 'PENDING' && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={cancel.isPending}
                        onClick={() => window.confirm('Hủy đơn nghỉ này?') && cancel.mutate(r.id)}
                      >
                        Hủy đơn
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

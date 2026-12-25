import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Pencil, Printer, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/auth/AuthContext';
import { canManageAssets } from '@/auth/permissions';
import { StatusBadge, WarrantyBadge } from '@/components/AssetBadges';
import { QrCode, useAssetUrl } from '@/components/QrCode';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiError, api } from '@/lib/api';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  RETURN_STATUSES,
  STATUS_LABEL,
  fmtDate,
  fmtDateTime,
  fmtMoney,
  type Asset,
  type AssetStatus,
  type Assignment,
  type EmployeeRef,
} from '@/lib/assets';
import { FIELD } from './AssetsPage';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 py-2 sm:grid-cols-3 sm:gap-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="break-words text-sm sm:col-span-2">{children || '—'}</dd>
    </div>
  );
}

export function AssetDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const canWrite = canManageAssets(user?.role);
  const nav = useNavigate();
  const qc = useQueryClient();
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'assign' | 'return' | null>(null);
  const [employeeId, setEmployeeId] = useState('');
  const [condition, setCondition] = useState('');
  const [note, setNote] = useState('');
  const [newStatus, setNewStatus] = useState<AssetStatus>('IN_STOCK');
  const urlOf = useAssetUrl();
  const q = useQuery({
    queryKey: ['asset', id],
    queryFn: () => api<Asset>(`/assets/${id}`),
    retry: false,
  });
  const history = useQuery({
    queryKey: ['asset-assignments', id],
    queryFn: () => api<Assignment[]>(`/assets/${id}/assignments`),
    enabled: canWrite,
  });
  const employees = useQuery({
    queryKey: ['employee-options'],
    queryFn: () => api<EmployeeRef[]>('/employees/options'),
    enabled: canWrite && mode === 'assign',
  });
  const done = (a: { assignment: Assignment }, type: 'assign' | 'return') => {
    void qc.invalidateQueries({ queryKey: ['asset', id] });
    void qc.invalidateQueries({ queryKey: ['asset-assignments', id] });
    void qc.invalidateQueries({ queryKey: ['assets'] });
    void qc.invalidateQueries({ queryKey: ['employee-assets'] });
    setMode(null);
    setCondition('');
    setNote('');
    setEmployeeId('');
    setError('');
    nav(`/assets/${id}/handover/${a.assignment.id}?type=${type}`);
  };
  const assign = useMutation({
    mutationFn: () =>
      api<{ assignment: Assignment }>(`/assets/${id}/assign`, {
        method: 'POST',
        body: { employeeId, conditionOnAssign: condition, note },
      }),
    onSuccess: (r) => done(r, 'assign'),
    onError: (e) => setError(e.message),
  });
  const giveBack = useMutation({
    mutationFn: () =>
      api<{ assignment: Assignment }>(`/assets/${id}/return`, {
        method: 'POST',
        body: { newStatus, conditionOnReturn: condition, returnNote: note },
      }),
    onSuccess: (r) => done(r, 'return'),
    onError: (e) => setError(e.message),
  });
  const remove = useMutation({
    mutationFn: () => api(`/assets/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['assets'] });
      nav('/assets');
    },
    onError: (e) => setError(e.message),
  });

  if (q.isLoading) return <p className="text-sm text-muted-foreground">Đang tải…</p>;
  if (q.isError) {
    const notFound = q.error instanceof ApiError && q.error.status === 404;
    return (
      <div className="space-y-2">
        <p className="text-sm text-destructive">
          {notFound ? 'Không tìm thấy tài sản.' : 'Không tải được tài sản.'}
        </p>
        <Link to="/assets" className="text-sm text-primary hover:underline">
          ← Về danh sách
        </Link>
      </div>
    );
  }
  const a = q.data!;
  return (
    <div className="space-y-4">
      <Link to="/assets" className="text-sm text-primary hover:underline">
        ← Danh sách tài sản
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="break-words text-xl font-semibold">{a.name}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm">{a.code}</span>
            <StatusBadge status={a.status} />
            <WarrantyBadge asset={a} />
          </div>
        </div>
        {canWrite && (
          <div className="flex flex-wrap gap-2">
            {a.status === 'IN_STOCK' && (
              <Button size="sm" onClick={() => setMode('assign')}>
                Cấp phát
              </Button>
            )}
            {a.status === 'IN_USE' && (
              <Button size="sm" onClick={() => setMode('return')}>
                Thu hồi
              </Button>
            )}
            <Button asChild variant="outline" size="sm">
              <Link to={`/assets/${a.id}/edit`}>
                <Pencil className="h-4 w-4" />
                Sửa
              </Link>
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={remove.isPending}
              onClick={() => window.confirm(`Xóa tài sản ${a.code}?`) && remove.mutate()}
            >
              <Trash2 className="h-4 w-4" />
              Xóa
            </Button>
          </div>
        )}
      </div>
      {error && (
        <p role="alert" className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
          {error}
        </p>
      )}
      {canWrite && mode && (
        <form
          noValidate
          className="space-y-3 rounded-md border bg-card p-3"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (mode === 'assign') {
              if (!employeeId) return setError('Chọn nhân viên nhận');
              assign.mutate();
            } else giveBack.mutate();
          }}
        >
          <h2 className="font-semibold">
            {mode === 'assign' ? 'Cấp phát tài sản' : 'Thu hồi tài sản'}
          </h2>
          {mode === 'assign' ? (
            <div className="space-y-1">
              <Label htmlFor="as-emp">Nhân viên nhận</Label>
              <select
                id="as-emp"
                className={FIELD}
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
              >
                <option value="">— Chọn nhân viên —</option>
                {employees.data?.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.employeeCode})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-1">
              <Label htmlFor="as-status">Trạng thái sau thu hồi</Label>
              <select
                id="as-status"
                className={FIELD}
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as AssetStatus)}
              >
                {RETURN_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="space-y-1">
            <Label htmlFor="as-cond">
              {mode === 'assign' ? 'Tình trạng khi cấp' : 'Tình trạng khi trả'}
            </Label>
            <Input id="as-cond" value={condition} onChange={(e) => setCondition(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="as-note">Ghi chú</Label>
            <Input id="as-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={assign.isPending || giveBack.isPending}>
              {mode === 'assign' ? 'Xác nhận cấp phát' : 'Xác nhận thu hồi'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setMode(null);
                setError('');
              }}
            >
              Hủy
            </Button>
          </div>
        </form>
      )}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Thông tin</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y">
            <Row label="Loại">{a.category.name}</Row>
            <Row label="Hãng">{a.brand}</Row>
            <Row label="Model">{a.model}</Row>
            <Row label="Số serial">{a.serial}</Row>
            <Row label="Cấu hình / ghi chú">
              <span className="whitespace-pre-wrap">{a.specs}</span>
            </Row>
            <Row label="Người đang giữ">
              {a.currentHolder && `${a.currentHolder.fullName} (${a.currentHolder.employeeCode})`}
            </Row>
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Mua sắm & bảo hành</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y">
            <Row label="Ngày mua">{a.purchaseDate && fmtDate(a.purchaseDate)}</Row>
            <Row label="Nhà cung cấp">{a.supplier}</Row>
            <Row label="Giá mua">{a.purchasePrice !== null && fmtMoney(a.purchasePrice)}</Row>
            <Row label="Hạn bảo hành">
              <span className="flex flex-wrap items-center gap-2">
                {a.warrantyUntil && fmtDate(a.warrantyUntil)}
                <WarrantyBadge asset={a} />
              </span>
            </Row>
          </dl>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Mã QR</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-4">
          <QrCode value={urlOf(a.id)} size={140} />
          <div className="min-w-0 space-y-2 text-sm">
            <p className="break-all text-muted-foreground">{urlOf(a.id)}</p>
            {canWrite && (
              <Button asChild variant="outline" size="sm">
                <Link to={`/assets/labels?ids=${a.id}`}>
                  <Printer className="h-4 w-4" />
                  In tem
                </Link>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
      {canWrite && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Lịch sử cấp phát / thu hồi</CardTitle>
          </CardHeader>
          <CardContent>
            {history.data?.length === 0 && (
              <p className="text-sm text-muted-foreground">Chưa có lịch sử.</p>
            )}
            <ul className="divide-y">
              {history.data?.map((h) => (
                <li key={h.id} className="space-y-1 py-3 text-sm">
                  <div>
                    <span className="font-medium">Cấp phát</span> cho {h.employee.fullName} (
                    {h.employee.employeeCode}) · {fmtDateTime(h.assignedAt)}
                  </div>
                  {(h.conditionOnAssign || h.note) && (
                    <div className="text-muted-foreground">
                      {[h.conditionOnAssign, h.note].filter(Boolean).join(' — ')}
                    </div>
                  )}
                  {h.returnedAt ? (
                    <div>
                      <span className="font-medium">Thu hồi</span> · {fmtDateTime(h.returnedAt)}
                      {(h.conditionOnReturn || h.returnNote) && (
                        <span className="text-muted-foreground">
                          {' '}
                          — {[h.conditionOnReturn, h.returnNote].filter(Boolean).join(' — ')}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="text-muted-foreground">Đang giữ</div>
                  )}
                  <div className="flex flex-wrap gap-3">
                    <Link
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                      to={`/assets/${a.id}/handover/${h.id}?type=assign`}
                    >
                      <FileText className="h-3.5 w-3.5" /> Biên bản cấp phát
                    </Link>
                    {h.returnedAt && (
                      <Link
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                        to={`/assets/${a.id}/handover/${h.id}?type=return`}
                      >
                        <FileText className="h-3.5 w-3.5" /> Biên bản thu hồi
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

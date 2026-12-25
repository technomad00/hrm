import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Pencil } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { canManageOrg } from '@/auth/permissions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError, api } from '@/lib/api';
import { StatusBadge as AssetStatusBadge } from '@/components/AssetBadges';
import type { Account } from '@/lib/accounts';
import type { HeldAsset } from '@/lib/assets';
import { formatDate, GENDER_LABEL, TYPE_LABEL, type Employee } from '@/lib/employees';
import { EmployeeLeaveBalance } from '@/components/LeaveBalanceCard';
import { EmployeeAccountCard } from '@/components/EmployeeAccountCard';
import { StatusBadge } from './EmployeesPage';

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words text-sm">{children || '—'}</dd>
    </div>
  );
}

export function EmployeeDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const canWrite = canManageOrg(user?.role);
  const qc = useQueryClient();
  const [terminating, setTerminating] = useState(false);
  const [date, setDate] = useState('');
  const [error, setError] = useState('');

  const q = useQuery({
    queryKey: ['employee', id],
    queryFn: () => api<Employee>(`/employees/${id}`),
    retry: false,
  });

  const held = useQuery({
    queryKey: ['employee-assets', id],
    queryFn: () => api<HeldAsset[]>(`/employees/${id}/assets`),
    retry: false,
  });

  const accountQ = useQuery({
    queryKey: ['account-of', id],
    queryFn: () => api<Account[]>(`/accounts?employeeId=${id}`),
    enabled: canWrite,
    retry: false,
  });

  const terminate = useMutation({
    mutationFn: (d: string) =>
      api<Employee>(`/employees/${id}/terminate`, { method: 'POST', body: { terminationDate: d } }),
    onSuccess: () => {
      setTerminating(false);
      setError('');
      void qc.invalidateQueries({ queryKey: ['employee', id] });
      void qc.invalidateQueries({ queryKey: ['employees'] });
      void qc.invalidateQueries({ queryKey: ['account-of', id] });
      void qc.invalidateQueries({ queryKey: ['accounts'] });
    },
    onError: (e) => setError(e.message),
  });

  if (q.isLoading) return <p className="text-sm">Đang tải…</p>;
  if (q.isError) {
    const notFound = q.error instanceof ApiError && q.error.status === 404;
    return (
      <div className="space-y-2">
        <p role="alert" className="text-sm text-destructive">
          {notFound
            ? 'Không tìm thấy nhân viên hoặc bạn không có quyền xem.'
            : 'Không tải được dữ liệu.'}
        </p>
        <Link to="/employees" className="text-sm underline">
          Quay lại danh sách
        </Link>
      </div>
    );
  }
  const e = q.data!;
  const showSensitive = 'nationalId' in e;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link
        to="/employees"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline"
      >
        <ArrowLeft className="h-4 w-4" /> Danh sách nhân viên
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="break-words text-xl font-semibold">{e.fullName}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span className="font-mono">{e.employeeCode}</span>
            <StatusBadge status={e.status} />
          </div>
        </div>
        {canWrite && (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to={`/employees/${e.id}/edit`}>
                <Pencil className="h-4 w-4" /> Sửa
              </Link>
            </Button>
            {e.status === 'DANG_LAM' && !terminating && (
              <Button variant="destructive" size="sm" onClick={() => setTerminating(true)}>
                Cho nghỉ việc
              </Button>
            )}
          </div>
        )}
      </div>

      {terminating && (
        <form
          noValidate
          className="space-y-3 rounded-md border p-3"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (!date) return setError('Chọn ngày nghỉ việc');
            setError('');
            terminate.mutate(date);
          }}
        >
          <div className="space-y-1">
            <Label htmlFor="termination-date">Ngày nghỉ việc</Label>
            <Input
              id="termination-date"
              type="date"
              value={date}
              onChange={(ev) => setDate(ev.target.value)}
            />
          </div>
          {held.data && held.data.length > 0 && (
            <div
              role="alert"
              className="space-y-1 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
            >
              <p className="font-medium">
                Nhân viên này đang giữ {held.data.length} tài sản chưa thu hồi:
              </p>
              <ul className="list-disc pl-5">
                {held.data.map((h) => (
                  <li key={h.assignmentId}>
                    <Link to={`/assets/${h.asset.id}`} className="underline">
                      {h.asset.code}
                    </Link>{' '}
                    – {h.asset.name}
                  </li>
                ))}
              </ul>
              <p>Bạn vẫn có thể xác nhận nghỉ việc; hãy thu hồi tài sản sau.</p>
            </div>
          )}
          {accountQ.data && accountQ.data.length > 0 && accountQ.data[0].isActive && (
            <p
              role="alert"
              className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"
            >
              Tài khoản đăng nhập của nhân viên sẽ bị khóa.
            </p>
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="destructive" disabled={terminate.isPending}>
              {terminate.isPending ? 'Đang lưu…' : 'Xác nhận nghỉ việc'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setTerminating(false);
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
          <CardTitle className="text-base">Thông tin chung</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Row label="Ngày sinh">{e.dateOfBirth ? formatDate(e.dateOfBirth) : ''}</Row>
            <Row label="Giới tính">{e.gender ? GENDER_LABEL[e.gender] : ''}</Row>
            {showSensitive && <Row label="CCCD">{e.nationalId}</Row>}
            <Row label="Số điện thoại">{e.phone}</Row>
            <Row label="Email">{e.email}</Row>
            <Row label="Địa chỉ">{e.address}</Row>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Công việc</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-3 sm:grid-cols-2">
            <Row label="Phòng ban">{e.department?.name}</Row>
            <Row label="Chức danh">{e.position?.name}</Row>
            <Row label="Quản lý trực tiếp">
              {e.manager && `${e.manager.fullName} (${e.manager.employeeCode})`}
            </Row>
            <Row label="Loại hình">{TYPE_LABEL[e.employmentType]}</Row>
            <Row label="Ngày vào làm">{e.startDate ? formatDate(e.startDate) : ''}</Row>
            {e.status === 'DA_NGHI' && (
              <Row label="Ngày nghỉ việc">
                {e.terminationDate ? formatDate(e.terminationDate) : ''}
              </Row>
            )}
            {showSensitive && <Row label="Tài khoản ngân hàng">{e.bankAccount}</Row>}
            <div className="sm:col-span-2">
              <Row label="Ghi chú">{e.note}</Row>
            </div>
          </dl>
        </CardContent>
      </Card>

      {canWrite && (
        <EmployeeAccountCard
          employeeId={e.id}
          email={e.email}
          canCreate={e.status === 'DANG_LAM'}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Thiết bị đang giữ</CardTitle>
          </CardHeader>
          <CardContent className="text-sm">
            {held.isLoading && <span className="text-muted-foreground">Đang tải…</span>}
            {held.isError && <span className="text-muted-foreground">Không tải được.</span>}
            {held.data?.length === 0 && (
              <span className="text-muted-foreground">Không giữ thiết bị nào.</span>
            )}
            <ul className="space-y-2">
              {held.data?.map((h) => (
                <li key={h.assignmentId} className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/assets/${h.asset.id}`}
                    className="font-mono text-primary hover:underline"
                  >
                    {h.asset.code}
                  </Link>
                  <span className="break-words">{h.asset.name}</span>
                  <AssetStatusBadge status={h.asset.status} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Ngày phép còn lại</CardTitle>
          </CardHeader>
          <CardContent>
            <EmployeeLeaveBalance employeeId={e.id} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

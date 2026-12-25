import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { StatusBadge } from '@/components/AssetBadges';
import { BalanceSummary } from '@/components/LeaveBalanceCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { fmtDate } from '@/lib/assets';
import { formatDate, GENDER_LABEL, TYPE_LABEL, type Employee } from '@/lib/employees';
import { QK_ME_OVERVIEW } from '@/lib/queryKeys';
import { contactSchema, type MeOverview } from '@/lib/me';

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between gap-3 py-1.5 text-sm">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words text-right">{value || '—'}</dd>
    </div>
  );
}

function ContactForm({ profile }: { profile: Employee }) {
  const qc = useQueryClient();
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [address, setAddress] = useState(profile.address ?? '');
  const [error, setError] = useState('');
  const [ok, setOk] = useState(false);
  useEffect(() => {
    setPhone(profile.phone ?? '');
    setAddress(profile.address ?? '');
  }, [profile.phone, profile.address]);
  const m = useMutation({
    mutationFn: () => api('/me/profile', { method: 'PATCH', body: { phone, address } }),
    onSuccess: () => {
      setOk(true);
      setError('');
      qc.invalidateQueries({ queryKey: [...QK_ME_OVERVIEW] });
    },
    onError: (e) => {
      setOk(false);
      setError(e.message);
    },
  });
  function submit(e: FormEvent) {
    e.preventDefault();
    const r = contactSchema.safeParse({ phone, address });
    if (!r.success) return setError(r.error.issues[0].message);
    setError('');
    setOk(false);
    m.mutate();
  }
  return (
    <form noValidate className="mt-4 space-y-3 border-t pt-4" onSubmit={submit}>
      <div className="space-y-1">
        <Label htmlFor="me-phone">Số điện thoại</Label>
        <Input
          id="me-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="me-address">Địa chỉ</Label>
        <Input
          id="me-address"
          autoComplete="street-address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {ok && <p className="text-sm text-emerald-700">Đã lưu thông tin liên hệ.</p>}
      <Button type="submit" className="w-full sm:w-auto" disabled={m.isPending}>
        {m.isPending ? 'Đang lưu…' : 'Lưu thay đổi'}
      </Button>
    </form>
  );
}

export function MePage() {
  const q = useQuery({ queryKey: [...QK_ME_OVERVIEW], queryFn: () => api<MeOverview>('/me') });
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Đang tải…</p>;
  if (q.isError || !q.data) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {q.error?.message ?? 'Không tải được dữ liệu.'}
      </p>
    );
  }
  const { profile: p, assets, leave } = q.data;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-xl font-semibold">Của tôi</h1>

      <Card>
        <CardHeader>
          <CardTitle>Hồ sơ</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="divide-y">
            <Row label="Họ tên" value={p.fullName} />
            <Row label="Mã nhân viên" value={p.employeeCode} />
            <Row label="Phòng ban" value={p.department?.name} />
            <Row label="Chức danh" value={p.position?.name} />
            <Row label="Quản lý trực tiếp" value={p.manager?.fullName} />
            <Row label="Loại hình" value={TYPE_LABEL[p.employmentType]} />
            <Row label="Ngày vào làm" value={p.startDate ? formatDate(p.startDate) : null} />
            <Row label="Ngày sinh" value={p.dateOfBirth ? formatDate(p.dateOfBirth) : null} />
            <Row label="Giới tính" value={p.gender ? GENDER_LABEL[p.gender] : null} />
            <Row label="Email" value={p.email} />
            <Row label="CCCD" value={p.nationalId} />
            <Row label="Tài khoản ngân hàng" value={p.bankAccount} />
          </dl>
          <ContactForm profile={p} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Thiết bị đang giữ</CardTitle>
        </CardHeader>
        <CardContent>
          {assets.length === 0 ? (
            <p className="text-sm text-muted-foreground">Bạn chưa được cấp thiết bị nào.</p>
          ) : (
            <ul className="divide-y">
              {assets.map((a) => (
                <li key={a.id} className="space-y-1 py-2 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 break-words font-medium">{a.name}</span>
                    <StatusBadge status={a.status} />
                  </div>
                  <div className="text-muted-foreground">
                    {a.code} · {a.category.name}
                    {a.serial && ` · SN ${a.serial}`}
                  </div>
                  {a.warrantyUntil && (
                    <div className="text-muted-foreground">
                      Bảo hành đến {fmtDate(a.warrantyUntil)}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Nghỉ phép</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <BalanceSummary b={leave.balance} />
          {leave.pendingRequests > 0 && (
            <p className="text-sm">Bạn có {leave.pendingRequests} đơn đang chờ duyệt.</p>
          )}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button asChild className="w-full sm:w-auto">
              <Link to="/leave">Tạo / xem / hủy đơn nghỉ</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

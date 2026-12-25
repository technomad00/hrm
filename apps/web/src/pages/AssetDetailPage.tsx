import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '@/auth/AuthContext';
import { canManageAssets } from '@/auth/permissions';
import { StatusBadge, WarrantyBadge } from '@/components/AssetBadges';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ApiError, api } from '@/lib/api';
import { fmtDate, fmtMoney, type Asset } from '@/lib/assets';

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
  const q = useQuery({
    queryKey: ['asset', id],
    queryFn: () => api<Asset>(`/assets/${id}`),
    retry: false,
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
          <div className="flex gap-2">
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
    </div>
  );
}

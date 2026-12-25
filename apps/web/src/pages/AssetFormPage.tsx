import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { canManageAssets } from '@/auth/permissions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import {
  MANUAL_STATUSES,
  STATUS_LABEL,
  toDateInput,
  type Asset,
  type AssetCategory,
  type AssetStatus,
} from '@/lib/assets';
import { FIELD } from '@/pages/AssetsPage';

interface Form {
  code: string;
  name: string;
  categoryId: string;
  brand: string;
  model: string;
  serial: string;
  specs: string;
  purchaseDate: string;
  supplier: string;
  purchasePrice: string;
  warrantyUntil: string;
  status: AssetStatus;
}
const EMPTY: Form = {
  code: '',
  name: '',
  categoryId: '',
  brand: '',
  model: '',
  serial: '',
  specs: '',
  purchaseDate: '',
  supplier: '',
  purchasePrice: '',
  warrantyUntil: '',
  status: 'IN_STOCK',
};

export function AssetFormPage() {
  const { id } = useParams();
  const editing = !!id;
  const { user } = useAuth();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [f, setF] = useState<Form>(EMPTY);
  const [error, setError] = useState('');

  const categories = useQuery({
    queryKey: ['asset-categories'],
    queryFn: () => api<AssetCategory[]>('/asset-categories'),
  });
  const existing = useQuery({
    queryKey: ['asset', id],
    queryFn: () => api<Asset>(`/assets/${id}`),
    enabled: editing,
  });
  useEffect(() => {
    const a = existing.data;
    if (!a) return;
    setF({
      code: a.code,
      name: a.name,
      categoryId: a.categoryId,
      brand: a.brand ?? '',
      model: a.model ?? '',
      serial: a.serial ?? '',
      specs: a.specs ?? '',
      purchaseDate: toDateInput(a.purchaseDate),
      supplier: a.supplier ?? '',
      purchasePrice: a.purchasePrice === null ? '' : String(a.purchasePrice),
      warrantyUntil: toDateInput(a.warrantyUntil),
      status: a.status,
    });
  }, [existing.data]);

  const save = useMutation({
    mutationFn: (x: Form) => {
      const body: Record<string, unknown> = {
        name: x.name,
        categoryId: x.categoryId,
        brand: x.brand,
        model: x.model,
        serial: x.serial,
        specs: x.specs,
        supplier: x.supplier,
        status: x.status,
        purchaseDate: x.purchaseDate || null,
        warrantyUntil: x.warrantyUntil || null,
        purchasePrice: x.purchasePrice === '' ? null : Number(x.purchasePrice),
      };
      if (editing) body.code = x.code;
      else if (x.code.trim()) body.code = x.code.trim();
      return editing
        ? api<Asset>(`/assets/${id}`, { method: 'PATCH', body })
        : api<Asset>('/assets', { method: 'POST', body });
    },
    onSuccess: (a) => {
      void qc.invalidateQueries({ queryKey: ['assets'] });
      void qc.invalidateQueries({ queryKey: ['asset', a.id] });
      nav(`/assets/${a.id}`);
    },
    onError: (e) => setError(e.message),
  });

  if (!canManageAssets(user?.role)) return <Navigate to="/assets" replace />;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));
  const text = (k: keyof Form, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="space-y-1">
      <Label htmlFor={`a-${k}`}>{label}</Label>
      <Input
        id={`a-${k}`}
        value={f[k]}
        onChange={(e) => set(k, e.target.value as never)}
        {...props}
      />
    </div>
  );

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return setError('Tên không được để trống');
    if (!f.categoryId) return setError('Vui lòng chọn loại tài sản');
    if (f.purchasePrice !== '' && !/^\d+$/.test(f.purchasePrice)) {
      return setError('Giá mua phải là số nguyên (VND)');
    }
    setError('');
    save.mutate(f);
  }

  // Tài sản đang IN_USE chỉ được giữ nguyên trạng thái đó (đổi qua cấp phát/thu hồi ở T9).
  const statusOptions =
    existing.data?.status === 'IN_USE'
      ? (['IN_USE', ...MANUAL_STATUSES] as AssetStatus[])
      : MANUAL_STATUSES;

  return (
    <div className="space-y-4">
      <Link
        to={editing ? `/assets/${id}` : '/assets'}
        className="text-sm text-primary hover:underline"
      >
        ← Quay lại
      </Link>
      <h1 className="text-xl font-semibold">{editing ? 'Sửa tài sản' : 'Thêm tài sản'}</h1>
      {editing && existing.isLoading && <p className="text-sm text-muted-foreground">Đang tải…</p>}
      <Card>
        <CardContent className="pt-6">
          <form onSubmit={onSubmit} noValidate className="grid gap-3 sm:grid-cols-2">
            {error && (
              <p
                role="alert"
                className="rounded-md bg-destructive/10 p-2 text-sm text-destructive sm:col-span-2"
              >
                {error}
              </p>
            )}
            {text('code', 'Mã tài sản', {
              maxLength: 30,
              placeholder: editing ? undefined : 'Để trống để tự sinh (TS-0001…)',
            })}
            {text('name', 'Tên tài sản', { maxLength: 200 })}
            <div className="space-y-1">
              <Label htmlFor="a-categoryId">Loại</Label>
              <select
                id="a-categoryId"
                className={FIELD}
                value={f.categoryId}
                onChange={(e) => set('categoryId', e.target.value)}
              >
                <option value="">— Chọn loại —</option>
                {categories.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="a-status">Trạng thái</Label>
              <select
                id="a-status"
                className={FIELD}
                value={f.status}
                onChange={(e) => set('status', e.target.value as AssetStatus)}
              >
                {statusOptions.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
            {text('brand', 'Hãng', { maxLength: 100 })}
            {text('model', 'Model', { maxLength: 100 })}
            {text('serial', 'Số serial', { maxLength: 100 })}
            {text('supplier', 'Nhà cung cấp', { maxLength: 200 })}
            {text('purchaseDate', 'Ngày mua', { type: 'date' })}
            {text('warrantyUntil', 'Hạn bảo hành', { type: 'date' })}
            {text('purchasePrice', 'Giá mua (VND)', { inputMode: 'numeric' })}
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="a-specs">Cấu hình / ghi chú</Label>
              <textarea
                id="a-specs"
                className={`${FIELD} h-auto`}
                rows={3}
                maxLength={2000}
                value={f.specs}
                onChange={(e) => set('specs', e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? 'Đang lưu…' : 'Lưu'}
              </Button>
              <Button type="button" variant="outline" onClick={() => nav(-1)}>
                Hủy
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, QrCode } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { canManageAssets } from '@/auth/permissions';
import { StatusBadge, WarrantyBadge } from '@/components/AssetBadges';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { STATUSES, STATUS_LABEL, fmtDate, type Asset, type AssetCategory } from '@/lib/assets';

export const FIELD =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm';

export function AssetsPage() {
  const { user } = useAuth();
  const canWrite = canManageAssets(user?.role);
  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState('');
  const [holderId, setHolderId] = useState('');
  const [expiringSoon, setExpiringSoon] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const nav = useNavigate();
  const toggle = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (!n.delete(id)) n.add(id);
      return n;
    });

  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (categoryId) params.set('categoryId', categoryId);
  if (status) params.set('status', status);
  if (holderId) params.set('holderId', holderId);
  if (expiringSoon) params.set('expiringSoon', 'true');
  const qs = params.toString();

  const list = useQuery({
    queryKey: ['assets', qs],
    queryFn: () => api<Asset[]>(`/assets${qs ? `?${qs}` : ''}`),
  });
  const categories = useQuery({
    queryKey: ['asset-categories'],
    queryFn: () => api<AssetCategory[]>('/asset-categories'),
  });
  // Danh sách người giữ lấy từ toàn bộ tài sản (không cần quyền xem nhân viên).
  const all = useQuery({ queryKey: ['assets', ''], queryFn: () => api<Asset[]>('/assets') });
  const holders = new Map<string, string>();
  all.data?.forEach(
    (a) => a.currentHolder && holders.set(a.currentHolder.id, a.currentHolder.fullName),
  );

  const filtered = !!qs;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Tài sản</h1>
        <div className="flex flex-wrap gap-2">
          {canWrite && (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={picked.size === 0}
                onClick={() => nav(`/assets/labels?ids=${[...picked].join(',')}`)}
              >
                <QrCode className="h-4 w-4" />
                In tem QR ({picked.size})
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/assets/categories">Loại tài sản</Link>
              </Button>
              <Button asChild size="sm">
                <Link to="/assets/new">
                  <Plus className="h-4 w-4" />
                  Thêm tài sản
                </Link>
              </Button>
            </>
          )}
        </div>
      </div>

      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1 sm:col-span-2 lg:col-span-4">
            <Label htmlFor="f-q">Tìm theo mã / serial / tên</Label>
            <Input
              id="f-q"
              type="search"
              value={q}
              placeholder="VD: TS-0001, SN123, MacBook"
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="f-cat">Loại</Label>
            <select
              id="f-cat"
              className={FIELD}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">Tất cả</option>
              {categories.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="f-status">Trạng thái</Label>
            <select
              id="f-status"
              className={FIELD}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">Tất cả</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="f-holder">Người giữ</Label>
            <select
              id="f-holder"
              className={FIELD}
              value={holderId}
              onChange={(e) => setHolderId(e.target.value)}
            >
              <option value="">Tất cả</option>
              {[...holders].map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <Button
              type="button"
              variant={expiringSoon ? 'default' : 'outline'}
              aria-pressed={expiringSoon}
              className="w-full"
              onClick={() => setExpiringSoon((v) => !v)}
            >
              Sắp hết bảo hành
            </Button>
          </div>
        </CardContent>
      </Card>

      {list.isLoading && <p className="text-sm text-muted-foreground">Đang tải…</p>}
      {list.isError && (
        <p className="text-sm text-destructive">Không tải được danh sách. Vui lòng thử lại.</p>
      )}
      {list.data && list.data.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {filtered ? 'Không có tài sản phù hợp bộ lọc.' : 'Chưa có tài sản nào.'}
        </p>
      )}
      {list.data && list.data.length > 0 && (
        <p className="text-sm text-muted-foreground">{list.data.length} tài sản</p>
      )}
      <ul className="grid gap-3 md:hidden">
        {list.data?.map((a) => (
          <li key={a.id} className="rounded-md border bg-card p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {canWrite && (
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  aria-label={`Chọn ${a.code} để in tem`}
                  checked={picked.has(a.id)}
                  onChange={() => toggle(a.id)}
                />
              )}
              <Link
                to={`/assets/${a.id}`}
                className="font-mono text-sm font-semibold text-primary underline-offset-2 hover:underline"
              >
                {a.code}
              </Link>
              <StatusBadge status={a.status} />
            </div>
            <div className="mt-1 break-words font-medium">{a.name}</div>
            <div className="text-sm text-muted-foreground">
              {a.category.name}
              {a.serial && ` · ${a.serial}`}
            </div>
            <div className="text-sm text-muted-foreground">
              Người giữ: {a.currentHolder?.fullName ?? '—'}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              BH đến: {fmtDate(a.warrantyUntil)}
              <WarrantyBadge asset={a} />
            </div>
          </li>
        ))}
      </ul>
      {list.data && list.data.length > 0 && (
        <div className="hidden overflow-x-auto rounded-md border bg-card md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                {canWrite && (
                  <th className="px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả"
                      checked={picked.size > 0 && picked.size === list.data.length}
                      onChange={(e) =>
                        setPicked(
                          e.target.checked ? new Set(list.data.map((a) => a.id)) : new Set(),
                        )
                      }
                    />
                  </th>
                )}
                <th className="px-3 py-2">Mã</th>
                <th className="px-3 py-2">Tên</th>
                <th className="px-3 py-2">Loại</th>
                <th className="px-3 py-2">Serial</th>
                <th className="px-3 py-2">Trạng thái</th>
                <th className="px-3 py-2">Người giữ</th>
                <th className="px-3 py-2">Hạn BH</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {list.data.map((a) => (
                <tr key={a.id}>
                  {canWrite && (
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        aria-label={`Chọn ${a.code} để in tem`}
                        checked={picked.has(a.id)}
                        onChange={() => toggle(a.id)}
                      />
                    </td>
                  )}
                  <td className="px-3 py-2 font-mono">
                    <Link to={`/assets/${a.id}`} className="text-primary hover:underline">
                      {a.code}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{a.name}</td>
                  <td className="px-3 py-2">{a.category.name}</td>
                  <td className="px-3 py-2">{a.serial ?? '—'}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={a.status} />
                  </td>
                  <td className="px-3 py-2">{a.currentHolder?.fullName ?? '—'}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {fmtDate(a.warrantyUntil)}
                      <WarrantyBadge asset={a} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

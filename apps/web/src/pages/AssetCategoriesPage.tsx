import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { canManageAssets } from '@/auth/permissions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import type { AssetCategory } from '@/lib/assets';
import { FIELD } from '@/pages/AssetsPage';

interface FormState {
  id?: string;
  name: string;
  description: string;
}

export function AssetCategoriesPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState('');
  const list = useQuery({
    queryKey: ['asset-categories'],
    queryFn: () => api<AssetCategory[]>('/asset-categories'),
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['asset-categories'] });
    void qc.invalidateQueries({ queryKey: ['assets'] });
  };
  const save = useMutation({
    mutationFn: (f: FormState) => {
      const body = { name: f.name, description: f.description };
      return f.id
        ? api(`/asset-categories/${f.id}`, { method: 'PATCH', body })
        : api('/asset-categories', { method: 'POST', body });
    },
    onSuccess: () => {
      setForm(null);
      setError('');
      refresh();
    },
    onError: (e) => setError(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/asset-categories/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setError('');
      refresh();
    },
    onError: (e) => setError(e.message),
  });

  if (!canManageAssets(user?.role)) return <Navigate to="/assets" replace />;

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    if (!form.name.trim()) return setError('Tên không được để trống');
    setError('');
    save.mutate(form);
  }

  return (
    <div className="space-y-4">
      <Link to="/assets" className="text-sm text-primary hover:underline">
        ← Danh sách tài sản
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Loại tài sản</h1>
        {!form && (
          <Button
            size="sm"
            onClick={() => {
              setError('');
              setForm({ name: '', description: '' });
            }}
          >
            <Plus className="h-4 w-4" />
            Thêm loại
          </Button>
        )}
      </div>
      <Card>
        <CardContent className="space-y-4 pt-6">
          {error && (
            <p role="alert" className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
              {error}
            </p>
          )}
          {form && (
            <form onSubmit={onSubmit} noValidate className="space-y-3 rounded-md border p-3">
              <div className="space-y-1">
                <Label htmlFor="c-name">Tên</Label>
                <Input
                  id="c-name"
                  maxLength={100}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="c-desc">Mô tả</Label>
                <textarea
                  id="c-desc"
                  className={`${FIELD} h-auto`}
                  rows={2}
                  maxLength={500}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={save.isPending}>
                  {save.isPending ? 'Đang lưu…' : 'Lưu'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setForm(null);
                    setError('');
                  }}
                >
                  Hủy
                </Button>
              </div>
            </form>
          )}
          {list.isLoading && <p className="text-sm text-muted-foreground">Đang tải…</p>}
          {list.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">Chưa có loại nào.</p>
          )}
          <ul className="divide-y">
            {list.data?.map((c) => (
              <li key={c.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <div className="break-words font-medium">{c.name}</div>
                  {c.description && (
                    <div className="break-words text-sm text-muted-foreground">{c.description}</div>
                  )}
                  <div className="text-xs text-muted-foreground">{c._count.assets} tài sản</div>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Sửa ${c.name}`}
                    onClick={() => {
                      setError('');
                      setForm({ id: c.id, name: c.name, description: c.description ?? '' });
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Xóa ${c.name}`}
                    disabled={remove.isPending}
                    onClick={() => window.confirm(`Xóa loại "${c.name}"?`) && remove.mutate(c.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

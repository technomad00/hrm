import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import type { LeaveType } from '@/lib/leave';

interface FormState {
  id?: string;
  name: string;
  deductsBalance: boolean;
}

export function LeaveTypesPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState('');
  const list = useQuery({
    queryKey: ['leave-types'],
    queryFn: () => api<LeaveType[]>('/leave-types'),
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['leave-types'] });
  const save = useMutation({
    mutationFn: (f: FormState) => {
      const body = { name: f.name, deductsBalance: f.deductsBalance };
      return f.id
        ? api(`/leave-types/${f.id}`, { method: 'PATCH', body })
        : api('/leave-types', { method: 'POST', body });
    },
    onSuccess: () => {
      setForm(null);
      setError('');
      refresh();
    },
    onError: (e) => setError(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/leave-types/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setError('');
      refresh();
    },
    onError: (e) => setError(e.message),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    if (!form.name.trim()) return setError('Tên loại nghỉ không được để trống');
    setError('');
    save.mutate(form);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Loại nghỉ</h1>
        {!form && (
          <Button size="sm" onClick={() => setForm({ name: '', deductsBalance: false })}>
            <Plus className="h-4 w-4" />
            Thêm loại nghỉ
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
                <Label htmlFor="t-name">Tên</Label>
                <Input
                  id="t-name"
                  maxLength={100}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={form.deductsBalance}
                  onChange={(e) => setForm({ ...form, deductsBalance: e.target.checked })}
                />
                Trừ vào quỹ phép năm
              </label>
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
          <ul className="divide-y">
            {list.data?.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <div className="break-words font-medium">{t.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {t.deductsBalance ? 'Trừ quỹ phép' : 'Không trừ quỹ phép'}
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Sửa ${t.name}`}
                    onClick={() => {
                      setError('');
                      setForm({ id: t.id, name: t.name, deductsBalance: t.deductsBalance });
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Xóa ${t.name}`}
                    disabled={remove.isPending}
                    onClick={() =>
                      window.confirm(`Xóa loại nghỉ "${t.name}"?`) && remove.mutate(t.id)
                    }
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

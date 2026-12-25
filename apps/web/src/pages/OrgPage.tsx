import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { canManageOrg } from '@/auth/permissions';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';

interface EmployeeOption {
  id: string;
  employeeCode: string;
  fullName: string;
}
interface Item {
  id: string;
  name: string;
  description: string | null;
  head?: EmployeeOption | null;
  _count: { employees: number };
}
interface FormState {
  id?: string;
  name: string;
  description: string;
  headId: string;
}

const FIELD =
  'flex w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm';

function OrgSection({
  title,
  path,
  noun,
  withHead,
}: {
  title: string;
  path: 'departments' | 'positions';
  noun: string;
  withHead?: boolean;
}) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const canWrite = canManageOrg(user?.role);
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState('');

  const list = useQuery({ queryKey: [path], queryFn: () => api<Item[]>(`/${path}`) });
  const employees = useQuery({
    queryKey: ['employee-options'],
    queryFn: () => api<EmployeeOption[]>('/employees/options'),
    enabled: !!withHead && canWrite,
  });

  const save = useMutation({
    mutationFn: (f: FormState) => {
      const body: Record<string, unknown> = { name: f.name, description: f.description };
      if (withHead) body.headId = f.headId || null;
      return f.id
        ? api(`/${path}/${f.id}`, { method: 'PATCH', body })
        : api(`/${path}`, { method: 'POST', body });
    },
    onSuccess: () => {
      setForm(null);
      setError('');
      void qc.invalidateQueries({ queryKey: [path] });
    },
    onError: (e) => setError(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api(`/${path}/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      setError('');
      void qc.invalidateQueries({ queryKey: [path] });
    },
    onError: (e) => setError(e.message),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    if (!form.name.trim()) return setError('Tên không được để trống');
    setError('');
    save.mutate(form);
  }

  function onDelete(it: Item) {
    if (window.confirm(`Xóa ${noun} "${it.name}"?`)) remove.mutate(it.id);
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-lg">{title}</CardTitle>
        {canWrite && !form && (
          <Button
            size="sm"
            onClick={() => {
              setError('');
              setForm({ name: '', description: '', headId: '' });
            }}
          >
            <Plus className="h-4 w-4" />
            Thêm {noun}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <p role="alert" className="rounded-md bg-destructive/10 p-2 text-sm text-destructive">
            {error}
          </p>
        )}

        {form && (
          <form onSubmit={onSubmit} className="space-y-3 rounded-md border p-3" noValidate>
            <h3 className="text-sm font-medium">{form.id ? `Sửa ${noun}` : `Thêm ${noun}`}</h3>
            <div className="space-y-1">
              <Label htmlFor={`${path}-name`}>Tên</Label>
              <Input
                id={`${path}-name`}
                value={form.name}
                maxLength={100}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`${path}-desc`}>Mô tả</Label>
              <textarea
                id={`${path}-desc`}
                className={FIELD}
                rows={2}
                maxLength={500}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            {withHead && (
              <div className="space-y-1">
                <Label htmlFor={`${path}-head`}>Trưởng phòng</Label>
                <select
                  id={`${path}-head`}
                  className={`${FIELD} h-10`}
                  value={form.headId}
                  onChange={(e) => setForm({ ...form, headId: e.target.value })}
                >
                  <option value="">— Chưa có —</option>
                  {employees.data?.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({e.employeeCode})
                    </option>
                  ))}
                </select>
              </div>
            )}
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
        {list.isError && (
          <p className="text-sm text-destructive">Không tải được danh sách. Vui lòng thử lại.</p>
        )}
        {list.data && list.data.length === 0 && (
          <p className="text-sm text-muted-foreground">Chưa có {noun} nào.</p>
        )}
        <ul className="divide-y">
          {list.data?.map((it) => (
            <li key={it.id} className="flex flex-wrap items-start justify-between gap-2 py-3">
              <div className="min-w-0 flex-1">
                <div className="break-words font-medium">{it.name}</div>
                {it.description && (
                  <div className="break-words text-sm text-muted-foreground">{it.description}</div>
                )}
                <div className="text-xs text-muted-foreground">
                  {withHead && <>Trưởng phòng: {it.head?.fullName ?? 'Chưa có'} · </>}
                  {it._count.employees} nhân viên
                </div>
              </div>
              {canWrite && (
                <div className="flex gap-1">
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Sửa ${it.name}`}
                    onClick={() => {
                      setError('');
                      setForm({
                        id: it.id,
                        name: it.name,
                        description: it.description ?? '',
                        headId: it.head?.id ?? '',
                      });
                    }}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label={`Xóa ${it.name}`}
                    disabled={remove.isPending}
                    onClick={() => onDelete(it)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export function OrgPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Phòng ban & chức danh</h1>
      <div className="grid gap-4 lg:grid-cols-2">
        <OrgSection title="Phòng ban" path="departments" noun="phòng ban" withHead />
        <OrgSection title="Chức danh" path="positions" noun="chức danh" />
      </div>
    </div>
  );
}

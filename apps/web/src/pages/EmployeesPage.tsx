import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { canManageOrg } from '@/auth/permissions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import {
  STATUS_LABEL,
  TYPE_LABEL,
  type Employee,
  type EmployeeStatus,
  type Paged,
} from '@/lib/employees';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 10;
export const SELECT =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm';

export function StatusBadge({ status }: { status: EmployeeStatus }) {
  return (
    <span
      className={cn(
        'inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium',
        status === 'DANG_LAM' ? 'bg-green-100 text-green-800' : 'bg-muted text-muted-foreground',
      )}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

export function EmployeesPage() {
  const { user } = useAuth();
  const canWrite = canManageOrg(user?.role);
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const departmentId = params.get('departmentId') ?? '';
  const status = params.get('status') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);

  // Ô tìm kiếm có trạng thái riêng, debounce rồi mới đẩy lên URL.
  const [search, setSearch] = useState(q);
  useEffect(() => {
    if (search === q) return;
    const t = setTimeout(() => update({ q: search }), 300);
    return () => clearTimeout(t);
  }, [search]);

  function update(patch: Record<string, string>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  }

  const departments = useQuery({
    queryKey: ['departments'],
    queryFn: () => api<{ id: string; name: string }[]>('/departments'),
  });
  const list = useQuery({
    queryKey: ['employees', { q, departmentId, status, page }],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
      if (q) qs.set('q', q);
      if (departmentId) qs.set('departmentId', departmentId);
      if (status) qs.set('status', status);
      return api<Paged<Employee>>(`/employees?${qs}`);
    },
    placeholderData: (prev) => prev,
  });

  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Nhân viên</h1>
        {canWrite && (
          <Button asChild size="sm">
            <Link to="/employees/new">
              <Plus className="h-4 w-4" />
              Thêm nhân viên
            </Link>
          </Button>
        )}
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Input
          type="search"
          placeholder="Tìm mã, họ tên, SĐT, email"
          aria-label="Tìm kiếm"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className={SELECT}
          aria-label="Lọc phòng ban"
          value={departmentId}
          onChange={(e) => update({ departmentId: e.target.value })}
        >
          <option value="">Tất cả phòng ban</option>
          {departments.data?.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <select
          className={SELECT}
          aria-label="Lọc trạng thái"
          value={status}
          onChange={(e) => update({ status: e.target.value })}
        >
          <option value="">Mọi trạng thái</option>
          <option value="DANG_LAM">Đang làm</option>
          <option value="DA_NGHI">Đã nghỉ</option>
        </select>
      </div>

      {list.isLoading && <p className="text-sm text-muted-foreground">Đang tải…</p>}
      {list.isError && (
        <p role="alert" className="text-sm text-destructive">
          Không tải được danh sách. Vui lòng thử lại.
        </p>
      )}
      {list.data && list.data.items.length === 0 && (
        <p className="text-sm text-muted-foreground">Không có nhân viên nào phù hợp.</p>
      )}

      {list.data && list.data.items.length > 0 && (
        <>
          {/* Desktop: bảng */}
          <div className="hidden overflow-x-auto rounded-md border md:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="p-3 font-medium">Mã NV</th>
                  <th className="p-3 font-medium">Họ tên</th>
                  <th className="p-3 font-medium">Phòng ban</th>
                  <th className="p-3 font-medium">Chức danh</th>
                  <th className="p-3 font-medium">Loại hình</th>
                  <th className="p-3 font-medium">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {list.data.items.map((e) => (
                  <tr key={e.id} className="hover:bg-accent/50">
                    <td className="p-3 font-mono">{e.employeeCode}</td>
                    <td className="p-3">
                      <Link className="font-medium hover:underline" to={`/employees/${e.id}`}>
                        {e.fullName}
                      </Link>
                    </td>
                    <td className="p-3">{e.department?.name ?? '—'}</td>
                    <td className="p-3">{e.position?.name ?? '—'}</td>
                    <td className="p-3">{TYPE_LABEL[e.employmentType]}</td>
                    <td className="p-3">
                      <StatusBadge status={e.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile: thẻ */}
          <ul className="space-y-2 md:hidden">
            {list.data.items.map((e) => (
              <li key={e.id}>
                <Card>
                  <CardContent className="space-y-1 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/employees/${e.id}`}
                        className="min-w-0 break-words font-medium hover:underline"
                      >
                        {e.fullName}
                      </Link>
                      <StatusBadge status={e.status} />
                    </div>
                    <div className="text-sm text-muted-foreground">
                      <span className="font-mono">{e.employeeCode}</span> ·{' '}
                      {TYPE_LABEL[e.employmentType]}
                    </div>
                    <div className="break-words text-sm">
                      {[e.department?.name, e.position?.name].filter(Boolean).join(' · ') || '—'}
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">{total} nhân viên</span>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => update({ page: String(page - 1) })}
          >
            Trước
          </Button>
          <span>
            Trang {page}/{pages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pages}
            onClick={() => update({ page: String(page + 1) })}
          >
            Sau
          </Button>
        </div>
      </div>
    </div>
  );
}

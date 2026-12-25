import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileDown, Plus, Upload } from 'lucide-react';
import { useAuth } from '@/auth/AuthContext';
import { canManageOrg } from '@/auth/permissions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ApiError, ImportError, api, downloadFile, uploadFile, type RowError } from '@/lib/api';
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

  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{
    ok: boolean;
    text: string;
    errors?: RowError[];
    error?: boolean;
  } | null>(null);

  // Xuất theo đúng bộ lọc đang áp dụng (không phân trang).
  const filterQs = new URLSearchParams(
    Object.entries({ q, departmentId, status }).filter(([, v]) => v),
  ).toString();

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setNotice({
        ok: false,
        error: true,
        text: e instanceof ApiError ? e.message : 'Đã xảy ra lỗi.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function onFile(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    await run(async () => {
      try {
        const r = await uploadFile<{ created: number }>('/employees/import', file);
        setNotice({ ok: true, text: `Đã nhập thành công ${r.created} nhân viên.` });
        await qc.invalidateQueries({ queryKey: ['employees'] });
      } catch (e) {
        if (e instanceof ImportError) {
          setNotice({ ok: false, text: e.message, errors: e.errors });
          return;
        }
        throw e;
      }
    });
  }

  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Nhân viên</h1>
        {canWrite && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() =>
                run(() => downloadFile('/employees/import-template', 'mau-nhap-nhan-vien.xlsx'))
              }
            >
              <FileDown className="h-4 w-4" />
              Tải mẫu
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="h-4 w-4" />
              Nhập Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() =>
                run(() => downloadFile(`/employees/export?${filterQs}`, 'danh-sach-nhan-vien.xlsx'))
              }
            >
              <Download className="h-4 w-4" />
              Xuất Excel
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              aria-label="Chọn file Excel để nhập"
              onChange={onFile}
            />
            <Button asChild size="sm">
              <Link to="/employees/new">
                <Plus className="h-4 w-4" />
                Thêm nhân viên
              </Link>
            </Button>
          </div>
        )}
      </div>

      {notice && (
        <div
          role={notice.errors?.length || notice.error ? 'alert' : 'status'}
          className={cn(
            'rounded-md border p-3 text-sm',
            notice.ok
              ? 'border-green-300 bg-green-50 text-green-900'
              : 'border-destructive/50 bg-destructive/5 text-destructive',
          )}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-medium">{notice.text}</p>
            <button type="button" className="text-xs underline" onClick={() => setNotice(null)}>
              Đóng
            </button>
          </div>
          {notice.errors && (
            <ul className="mt-2 max-h-60 list-disc space-y-1 overflow-y-auto pl-5 text-foreground">
              {notice.errors.map((e, i) => (
                <li key={i}>
                  <b>Dòng {e.row}:</b> {e.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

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

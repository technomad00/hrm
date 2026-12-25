import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import {
  emptyForm,
  employeeSchema,
  toForm,
  TYPE_LABEL,
  type Employee,
  type EmployeeForm,
} from '@/lib/employees';
import { SELECT } from './EmployeesPage';

function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <Label>{label}</Label>
      {children}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

// Chuỗi rỗng → null để server xóa trường tùy chọn.
function toBody(f: EmployeeForm) {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(f)) out[k] = v === '' ? null : v;
  out.employeeCode = f.employeeCode;
  out.fullName = f.fullName;
  return out;
}

export function EmployeeFormPage() {
  const { id } = useParams();
  const editing = !!id;
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [error, setError] = useState('');

  const existing = useQuery({
    queryKey: ['employee', id],
    queryFn: () => api<Employee>(`/employees/${id}`),
    enabled: editing,
  });
  const departments = useQuery({
    queryKey: ['departments'],
    queryFn: () => api<{ id: string; name: string }[]>('/departments'),
  });
  const positions = useQuery({
    queryKey: ['positions'],
    queryFn: () => api<{ id: string; name: string }[]>('/positions'),
  });
  const managers = useQuery({
    queryKey: ['employee-options'],
    queryFn: () =>
      api<{ id: string; employeeCode: string; fullName: string }[]>('/employees/options'),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<EmployeeForm>({ resolver: zodResolver(employeeSchema), defaultValues: emptyForm });

  useEffect(() => {
    if (existing.data) reset(toForm(existing.data));
  }, [existing.data, reset]);

  const save = useMutation({
    mutationFn: (f: EmployeeForm) =>
      editing
        ? api<Employee>(`/employees/${id}`, { method: 'PATCH', body: toBody(f) })
        : api<Employee>('/employees', { method: 'POST', body: toBody(f) }),
    onSuccess: (e) => {
      void qc.invalidateQueries({ queryKey: ['employees'] });
      void qc.invalidateQueries({ queryKey: ['employee', e.id] });
      void qc.invalidateQueries({ queryKey: ['employee-options'] });
      navigate(`/employees/${e.id}`);
    },
    onError: (e) => setError(e.message),
  });

  if (editing && existing.isLoading) return <p className="text-sm">Đang tải…</p>;
  if (editing && existing.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Không tải được nhân viên.
      </p>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-xl font-semibold">{editing ? 'Sửa nhân viên' : 'Thêm nhân viên'}</h1>
      <form
        noValidate
        onSubmit={handleSubmit((f) => {
          setError('');
          save.mutate(f);
        })}
      >
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Thông tin chung</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Mã nhân viên *" error={errors.employeeCode?.message}>
              <Input maxLength={30} {...register('employeeCode')} />
            </Field>
            <Field label="Họ tên *" error={errors.fullName?.message}>
              <Input maxLength={100} {...register('fullName')} />
            </Field>
            <Field label="Ngày sinh" error={errors.dateOfBirth?.message}>
              <Input type="date" {...register('dateOfBirth')} />
            </Field>
            <Field label="Giới tính">
              <select className={SELECT} {...register('gender')}>
                <option value="">—</option>
                <option value="NAM">Nam</option>
                <option value="NU">Nữ</option>
                <option value="KHAC">Khác</option>
              </select>
            </Field>
            <Field label="CCCD" error={errors.nationalId?.message}>
              <Input maxLength={20} {...register('nationalId')} />
            </Field>
            <Field label="Số điện thoại" error={errors.phone?.message}>
              <Input type="tel" maxLength={20} {...register('phone')} />
            </Field>
            <Field label="Email" error={errors.email?.message}>
              <Input type="email" {...register('email')} />
            </Field>
            <Field label="Địa chỉ" error={errors.address?.message}>
              <Input maxLength={300} {...register('address')} />
            </Field>
          </CardContent>
        </Card>

        <Card className="mt-4">
          <CardHeader>
            <CardTitle className="text-base">Công việc</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Phòng ban">
              <select className={SELECT} {...register('departmentId')}>
                <option value="">—</option>
                {departments.data?.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Chức danh">
              <select className={SELECT} {...register('positionId')}>
                <option value="">—</option>
                {positions.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Quản lý trực tiếp">
              <select className={SELECT} {...register('managerId')}>
                <option value="">—</option>
                {managers.data
                  ?.filter((m) => m.id !== id)
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.employeeCode})
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Loại hình">
              <select className={SELECT} {...register('employmentType')}>
                {Object.entries(TYPE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Ngày vào làm" error={errors.startDate?.message}>
              <Input type="date" {...register('startDate')} />
            </Field>
            <Field label="Tài khoản ngân hàng" error={errors.bankAccount?.message}>
              <Input maxLength={100} {...register('bankAccount')} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Ghi chú" error={errors.note?.message}>
                <textarea
                  rows={3}
                  maxLength={1000}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:text-sm"
                  {...register('note')}
                />
              </Field>
            </div>
          </CardContent>
        </Card>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-md bg-destructive/10 p-2 text-sm text-destructive"
          >
            {error}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Đang lưu…' : 'Lưu'}
          </Button>
          <Button asChild variant="outline">
            <Link to={editing ? `/employees/${id}` : '/employees'}>Hủy</Link>
          </Button>
        </div>
      </form>
    </div>
  );
}

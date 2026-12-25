import { z } from 'zod';

export type Gender = 'NAM' | 'NU' | 'KHAC';
export type EmploymentType = 'CHINH_THUC' | 'THU_VIEC' | 'CTV' | 'THUC_TAP';
export type EmployeeStatus = 'DANG_LAM' | 'DA_NGHI';

export interface Employee {
  id: string;
  employeeCode: string;
  fullName: string;
  dateOfBirth: string | null;
  gender: Gender | null;
  // Chỉ có khi là ADMIN_HR hoặc chính nhân viên đó.
  nationalId?: string | null;
  bankAccount?: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  startDate: string | null;
  terminationDate: string | null;
  note: string | null;
  department: { id: string; name: string } | null;
  position: { id: string; name: string } | null;
  manager: { id: string; employeeCode: string; fullName: string } | null;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export const GENDER_LABEL: Record<Gender, string> = { NAM: 'Nam', NU: 'Nữ', KHAC: 'Khác' };
export const TYPE_LABEL: Record<EmploymentType, string> = {
  CHINH_THUC: 'Chính thức',
  THU_VIEC: 'Thử việc',
  CTV: 'Cộng tác viên',
  THUC_TAP: 'Thực tập',
};
export const STATUS_LABEL: Record<EmployeeStatus, string> = {
  DANG_LAM: 'Đang làm',
  DA_NGHI: 'Đã nghỉ',
};

export function formatDate(d: string | null | undefined): string {
  if (!d) return '—';
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

const optional = (max: number, label: string) =>
  z.string().trim().max(max, `${label} tối đa ${max} ký tự`);
const date = z
  .string()
  .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Ngày không hợp lệ');

export const employeeSchema = z.object({
  employeeCode: z.string().trim().min(1, 'Nhập mã nhân viên').max(30, 'Mã tối đa 30 ký tự'),
  fullName: z.string().trim().min(1, 'Nhập họ tên').max(100, 'Họ tên tối đa 100 ký tự'),
  dateOfBirth: date,
  gender: z.enum(['', 'NAM', 'NU', 'KHAC']),
  nationalId: optional(20, 'CCCD'),
  phone: optional(20, 'Số điện thoại'),
  email: z
    .string()
    .trim()
    .max(200)
    .refine((v) => v === '' || z.string().email().safeParse(v).success, 'Email không hợp lệ'),
  address: optional(300, 'Địa chỉ'),
  departmentId: z.string(),
  positionId: z.string(),
  managerId: z.string(),
  startDate: date,
  employmentType: z.enum(['CHINH_THUC', 'THU_VIEC', 'CTV', 'THUC_TAP']),
  bankAccount: optional(100, 'Tài khoản ngân hàng'),
  note: optional(1000, 'Ghi chú'),
});
export type EmployeeForm = z.infer<typeof employeeSchema>;

export const emptyForm: EmployeeForm = {
  employeeCode: '',
  fullName: '',
  dateOfBirth: '',
  gender: '',
  nationalId: '',
  phone: '',
  email: '',
  address: '',
  departmentId: '',
  positionId: '',
  managerId: '',
  startDate: '',
  employmentType: 'CHINH_THUC',
  bankAccount: '',
  note: '',
};

export function toForm(e: Employee): EmployeeForm {
  return {
    employeeCode: e.employeeCode,
    fullName: e.fullName,
    dateOfBirth: e.dateOfBirth ?? '',
    gender: e.gender ?? '',
    nationalId: e.nationalId ?? '',
    phone: e.phone ?? '',
    email: e.email ?? '',
    address: e.address ?? '',
    departmentId: e.department?.id ?? '',
    positionId: e.position?.id ?? '',
    managerId: e.manager?.id ?? '',
    startDate: e.startDate ?? '',
    employmentType: e.employmentType,
    bankAccount: e.bankAccount ?? '',
    note: e.note ?? '',
  };
}

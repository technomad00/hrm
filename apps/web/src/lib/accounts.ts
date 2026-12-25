import { z } from 'zod';
import type { Role } from '@/auth/AuthContext';

export interface Account {
  id: string;
  email: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
  employee: { id: string; employeeCode: string; fullName: string; status: string } | null;
}

export const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: 'ADMIN_HR', label: 'Admin / HR' },
  { value: 'MANAGER', label: 'Quản lý' },
  { value: 'EMPLOYEE', label: 'Nhân viên' },
];

export const SELECT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

const password = z
  .string()
  .min(8, 'Mật khẩu phải có ít nhất 8 ký tự')
  .max(72, 'Mật khẩu tối đa 72 ký tự');

export const createAccountSchema = z.object({
  role: z.enum(['ADMIN_HR', 'MANAGER', 'EMPLOYEE']),
  password,
});

export const createAccountFromPageSchema = createAccountSchema.extend({
  employeeId: z.string().min(1, 'Chọn nhân viên'),
});

// Nhân viên chưa có tài khoản = không nằm trong tập employeeId của các tài khoản hiện có.
export function withoutAccount<T extends { id: string }>(employees: T[], accounts: Account[]): T[] {
  const taken = new Set(accounts.map((a) => a.employee?.id).filter(Boolean));
  return employees.filter((e) => !taken.has(e.id));
}

export const changePasswordSchema = z
  .object({
    oldPassword: z.string().min(1, 'Nhập mật khẩu cũ'),
    newPassword: password,
    confirm: z.string(),
  })
  .refine((v) => v.newPassword === v.confirm, {
    path: ['confirm'],
    message: 'Mật khẩu nhập lại không khớp',
  })
  .refine((v) => v.newPassword !== v.oldPassword, {
    path: ['newPassword'],
    message: 'Mật khẩu mới phải khác mật khẩu cũ',
  });

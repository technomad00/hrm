import { z } from 'zod';
import type { Employee } from '@/lib/employees';
import type { AssetStatus } from '@/lib/assets';
import type { LeaveBalance, LeaveToday } from '@/lib/leave';

export interface MyAsset {
  id: string;
  code: string;
  name: string;
  category: { id: string; name: string };
  brand: string | null;
  model: string | null;
  serial: string | null;
  status: AssetStatus;
  warrantyUntil: string | null;
}

export interface MeOverview {
  profile: Employee;
  assets: MyAsset[];
  leave: { balance: LeaveBalance; pendingRequests: number };
}

export const contactSchema = z.object({
  phone: z.string().trim().max(20, 'Số điện thoại tối đa 20 ký tự'),
  address: z.string().trim().max(300, 'Địa chỉ tối đa 300 ký tự'),
});

export interface Dashboard {
  date: string;
  employees: {
    active: number;
    byDepartment: { departmentId: string | null; name: string; count: number }[];
    month: string;
    joinedThisMonth: number;
    leftThisMonth: number;
  };
  assets: {
    total: number;
    byStatus: { status: AssetStatus; count: number }[];
    totalValue: number;
    warrantyExpiringSoon: number;
  };
  leave: { pendingRequests: number; onLeaveToday: LeaveToday['items'] };
}

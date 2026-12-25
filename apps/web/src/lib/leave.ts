export type HalfDay = 'NONE' | 'MORNING' | 'AFTERNOON';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface LeaveType {
  id: string;
  name: string;
  deductsBalance: boolean;
}

export interface LeaveBalance {
  employeeId: string;
  year: number;
  totalDays: number;
  usedDays: number;
  pendingDays: number;
  remainingDays: number;
}

export interface LeaveRequest {
  id: string;
  type: LeaveType;
  fromDate: string;
  toDate: string;
  halfDay: HalfDay;
  reason: string | null;
  status: LeaveStatus;
  days: number;
  approverNote: string | null;
  exceedsBalance: boolean;
  exceedDays: number;
}

export interface PendingLeaveRequest extends LeaveRequest {
  employee: {
    id: string;
    employeeCode: string;
    fullName: string;
    department: { id: string; name: string } | null;
  };
}

export interface LeaveToday {
  date: string;
  items: {
    id: string;
    employee: PendingLeaveRequest['employee'];
    type: { id: string; name: string };
    fromDate: string;
    toDate: string;
    halfDay: HalfDay;
    days: number;
  }[];
}

export interface LeavePreview {
  days: number;
  year: number;
  deductsBalance: boolean;
  balance: LeaveBalance;
  exceedsBalance: boolean;
  exceedDays: number;
}

export const STATUS_LABEL: Record<LeaveStatus, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  CANCELLED: 'Đã hủy',
};

export const HALF_LABEL: Record<HalfDay, string> = {
  NONE: 'Cả ngày',
  MORNING: 'Nửa ngày sáng',
  AFTERNOON: 'Nửa ngày chiều',
};

// 0.5 → "0,5"; 2 → "2"; -1.5 → "-1,5"
export function formatDays(n: number): string {
  return String(Math.round(n * 10) / 10).replace('.', ',');
}

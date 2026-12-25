export type AssetStatus = 'IN_STOCK' | 'IN_USE' | 'REPAIRING' | 'BROKEN' | 'DISPOSED' | 'LOST';

export const STATUS_LABEL: Record<AssetStatus, string> = {
  IN_STOCK: 'Trong kho',
  IN_USE: 'Đang sử dụng',
  REPAIRING: 'Đang sửa',
  BROKEN: 'Hỏng',
  DISPOSED: 'Thanh lý',
  LOST: 'Mất',
};
export const STATUSES = Object.keys(STATUS_LABEL) as AssetStatus[];
// Không cho đặt tay "Đang sử dụng" (chỉ qua cấp phát ở T9).
export const MANUAL_STATUSES = STATUSES.filter((s) => s !== 'IN_USE');

export interface EmployeeRef {
  id: string;
  employeeCode: string;
  fullName: string;
}
export interface AssetCategory {
  id: string;
  name: string;
  description: string | null;
  _count: { assets: number };
}
export interface Asset {
  id: string;
  code: string;
  name: string;
  categoryId: string;
  category: { id: string; name: string };
  brand: string | null;
  model: string | null;
  serial: string | null;
  specs: string | null;
  supplier: string | null;
  purchaseDate: string | null;
  purchasePrice: number | null;
  warrantyUntil: string | null;
  status: AssetStatus;
  currentHolder: EmployeeRef | null;
  warrantyDaysLeft: number | null;
  warrantyExpiringSoon: boolean;
}

export const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'UTC' }) : '—';
export const fmtMoney = (n: number | null) => (n === null ? '—' : `${n.toLocaleString('vi-VN')} ₫`);
export const toDateInput = (iso: string | null) => (iso ? iso.slice(0, 10) : '');

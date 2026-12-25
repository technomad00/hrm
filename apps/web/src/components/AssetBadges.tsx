import { cn } from '@/lib/utils';
import { STATUS_LABEL, type Asset, type AssetStatus } from '@/lib/assets';

const STATUS_STYLE: Record<AssetStatus, string> = {
  IN_STOCK: 'bg-emerald-100 text-emerald-800',
  IN_USE: 'bg-blue-100 text-blue-800',
  REPAIRING: 'bg-amber-100 text-amber-800',
  BROKEN: 'bg-red-100 text-red-800',
  DISPOSED: 'bg-gray-200 text-gray-700',
  LOST: 'bg-gray-200 text-gray-700',
};
const BASE = 'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium';

export function StatusBadge({ status }: { status: AssetStatus }) {
  return <span className={cn(BASE, STATUS_STYLE[status])}>{STATUS_LABEL[status]}</span>;
}

export function WarrantyBadge({ asset }: { asset: Asset }) {
  if (!asset.warrantyExpiringSoon) return null;
  const d = asset.warrantyDaysLeft;
  return (
    <span className={cn(BASE, 'bg-orange-100 text-orange-800')}>
      Sắp hết BH{d !== null && ` (còn ${d} ngày)`}
    </span>
  );
}

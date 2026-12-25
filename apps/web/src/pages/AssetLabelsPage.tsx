import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { QrCode, useAssetUrl } from '@/components/QrCode';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import type { Asset } from '@/lib/assets';

// Trang in tem QR cho các tài sản chọn (?ids=a,b,c).
export function AssetLabelsPage() {
  const [sp] = useSearchParams();
  const ids = (sp.get('ids') ?? '').split(',').filter(Boolean);
  const urlOf = useAssetUrl();
  const list = useQuery({ queryKey: ['assets', ''], queryFn: () => api<Asset[]>('/assets') });
  const items = (list.data ?? []).filter((a) => ids.includes(a.id));
  return (
    <div className="space-y-3 bg-white p-4 text-black print:p-0">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Button size="sm" onClick={() => window.print()} disabled={items.length === 0}>
          <Printer className="h-4 w-4" /> In tem ({items.length})
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link to="/assets">← Danh sách tài sản</Link>
        </Button>
      </div>
      {list.isLoading && <p className="text-sm">Đang tải…</p>}
      {list.data && items.length === 0 && <p className="text-sm">Chưa chọn tài sản nào.</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 print:grid-cols-3">
        {items.map((a) => (
          <div
            key={a.id}
            className="flex break-inside-avoid flex-col items-center rounded border border-gray-400 p-2 text-center"
          >
            <QrCode value={urlOf(a.id)} size={120} />
            <div className="font-mono text-sm font-bold">{a.code}</div>
            <div className="line-clamp-2 text-xs">{a.name}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

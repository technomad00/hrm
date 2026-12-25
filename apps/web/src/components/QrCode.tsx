import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { api } from '@/lib/api';

// URL gốc của web lấy từ PUBLIC_WEB_URL (API); chưa cấu hình thì dùng origin đang mở.
export function useAssetUrl() {
  const cfg = useQuery({
    queryKey: ['assets-config'],
    queryFn: () => api<{ publicWebUrl: string | null }>('/assets/config'),
    staleTime: Infinity,
  });
  const base = cfg.data ? (cfg.data.publicWebUrl ?? window.location.origin) : null;
  return (id: string) => (base === null ? null : `${base}/assets/${id}`);
}

export function QrCode({ value, size = 160 }: { value: string | null; size?: number }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!value) return;
    let alive = true;
    QRCode.toDataURL(value, { width: size * 2, margin: 1, errorCorrectionLevel: 'M' }).then(
      (u) => alive && setSrc(u),
    );
    return () => {
      alive = false;
    };
  }, [value, size]);
  if (!src) return <div style={{ width: size, height: size }} aria-hidden />;
  return <img src={src} width={size} height={size} alt={`Mã QR ${value}`} />;
}

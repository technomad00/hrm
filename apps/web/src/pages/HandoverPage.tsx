import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { STATUS_LABEL, fmtDateTime, type AssetStatus } from '@/lib/assets';

interface Doc {
  id: string;
  assignedAt: string;
  conditionOnAssign: string | null;
  note: string | null;
  returnedAt: string | null;
  conditionOnReturn: string | null;
  returnNote: string | null;
  statusOnReturn: AssetStatus | null;
  asset: {
    id: string;
    code: string;
    name: string;
    brand: string | null;
    model: string | null;
    serial: string | null;
    status: AssetStatus;
    category: { name: string };
  };
  employee: {
    employeeCode: string;
    fullName: string;
    department: { name: string } | null;
    position: { name: string } | null;
  };
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <tr>
      <td className="w-40 py-1 pr-2 align-top text-gray-600">{label}</td>
      <td className="py-1 align-top">{children || '—'}</td>
    </tr>
  );
}

// Trang in được (A4). ?type=return cho biên bản thu hồi, mặc định là cấp phát.
export function HandoverPage() {
  const { assignmentId } = useParams();
  const [sp] = useSearchParams();
  const isReturn = sp.get('type') === 'return';
  const q = useQuery({
    queryKey: ['assignment-doc', assignmentId],
    queryFn: () => api<Doc>(`/asset-assignments/${assignmentId}`),
    retry: false,
  });
  if (q.isLoading) return <p className="p-4 text-sm">Đang tải…</p>;
  if (q.isError || !q.data) {
    return (
      <p role="alert" className="p-4 text-sm text-destructive">
        Không tải được biên bản (cần quyền Admin / HR).
      </p>
    );
  }
  const d = q.data;
  if (isReturn && !d.returnedAt) {
    return <p className="p-4 text-sm">Tài sản này chưa được thu hồi.</p>;
  }
  const when = isReturn ? d.returnedAt : d.assignedAt;
  return (
    <div className="mx-auto max-w-[190mm] bg-white p-4 text-[13px] leading-snug text-black print:p-0">
      <div className="mb-3 flex flex-wrap gap-2 print:hidden">
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> In biên bản
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link to={`/assets/${d.asset.id}`}>← Về tài sản</Link>
        </Button>
      </div>
      <h1 className="text-center text-lg font-bold uppercase">
        Biên bản bàn giao tài sản {isReturn ? '(thu hồi)' : '(cấp phát)'}
      </h1>
      <p className="mb-3 text-center">Thời điểm: {fmtDateTime(when)}</p>

      <h2 className="mt-3 border-b font-semibold">I. Thông tin tài sản</h2>
      <table className="w-full">
        <tbody>
          <Line label="Mã tài sản">{d.asset.code}</Line>
          <Line label="Tên tài sản">{d.asset.name}</Line>
          <Line label="Loại">{d.asset.category.name}</Line>
          <Line label="Hãng / Model">
            {[d.asset.brand, d.asset.model].filter(Boolean).join(' / ')}
          </Line>
          <Line label="Số serial">{d.asset.serial}</Line>
        </tbody>
      </table>

      <h2 className="mt-3 border-b font-semibold">II. {isReturn ? 'Người trả' : 'Người nhận'}</h2>
      <table className="w-full">
        <tbody>
          <Line label="Họ tên">{d.employee.fullName}</Line>
          <Line label="Mã nhân viên">{d.employee.employeeCode}</Line>
          <Line label="Phòng ban">{d.employee.department?.name}</Line>
          <Line label="Chức danh">{d.employee.position?.name}</Line>
        </tbody>
      </table>

      <h2 className="mt-3 border-b font-semibold">III. Tình trạng bàn giao</h2>
      <table className="w-full">
        <tbody>
          {isReturn ? (
            <>
              <Line label="Tình trạng khi trả">{d.conditionOnReturn}</Line>
              <Line label="Ghi chú">{d.returnNote}</Line>
              <Line label="Trạng thái sau thu hồi">
                {d.statusOnReturn ? STATUS_LABEL[d.statusOnReturn] : ''}
              </Line>
              <Line label="Đã cấp phát lúc">{fmtDateTime(d.assignedAt)}</Line>
            </>
          ) : (
            <>
              <Line label="Tình trạng khi cấp">{d.conditionOnAssign}</Line>
              <Line label="Ghi chú">{d.note}</Line>
            </>
          )}
        </tbody>
      </table>

      <p className="mt-3">
        {isReturn
          ? 'Hai bên xác nhận đã bàn giao lại tài sản nêu trên cho công ty.'
          : 'Người nhận cam kết giữ gìn, sử dụng đúng mục đích và hoàn trả khi có yêu cầu hoặc khi nghỉ việc.'}
      </p>

      <div className="mt-6 grid grid-cols-2 gap-6 text-center">
        <div>
          <div className="font-semibold">{isReturn ? 'Người trả' : 'Người nhận'}</div>
          <div className="text-xs italic text-gray-600">(Ký, ghi rõ họ tên)</div>
          <div className="h-20" />
          <div>{d.employee.fullName}</div>
        </div>
        <div>
          <div className="font-semibold">Người bàn giao (Admin / HR)</div>
          <div className="text-xs italic text-gray-600">(Ký, ghi rõ họ tên)</div>
          <div className="h-20" />
        </div>
      </div>
    </div>
  );
}

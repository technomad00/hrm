export type HalfDayValue = 'NONE' | 'MORNING' | 'AFTERNOON';

export class LeaveDaysError extends Error {}

const parse = (s: string) => {
  const d = new Date(`${s}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(s) ||
    Number.isNaN(d.getTime()) ||
    d.toISOString().slice(0, 10) !== s
  ) {
    throw new LeaveDaysError('Ngày không hợp lệ');
  }
  return d;
};

// Số ngày nghỉ giữa from..to (YYYY-MM-DD, gồm cả hai đầu), bỏ Thứ 7/Chủ nhật (không quản lý ngày lễ).
// Nửa ngày chỉ hợp lệ khi from = to và tính 0,5 (0 nếu rơi vào cuối tuần).
// Trả 0 khi khoảng chỉ có T7/CN; việc từ chối đơn 0 ngày do tầng gọi quyết định.
export function countLeaveDays(from: string, to: string, halfDay: HalfDayValue = 'NONE'): number {
  const start = parse(from);
  const end = parse(to);
  if (end < start) throw new LeaveDaysError('Ngày kết thúc phải từ ngày bắt đầu trở đi');
  if (halfDay !== 'NONE' && from !== to) {
    throw new LeaveDaysError('Nghỉ nửa ngày chỉ áp dụng khi nghỉ trong một ngày');
  }
  let days = 0;
  for (let t = start.getTime(); t <= end.getTime(); t += 86_400_000) {
    const dow = new Date(t).getUTCDay();
    if (dow !== 0 && dow !== 6) days += 1;
  }
  return halfDay === 'NONE' ? days : days * 0.5;
}

import { countLeaveDays, LeaveDaysError } from './count-days';

describe('countLeaveDays', () => {
  it('T6 → T2 tuần sau = 2 (bỏ T7/CN)', () => {
    expect(countLeaveDays('2026-12-25', '2026-12-28')).toBe(2);
  });
  it('1 ngày nửa sáng = 0,5', () => {
    expect(countLeaveDays('2026-12-23', '2026-12-23', 'MORNING')).toBe(0.5);
    expect(countLeaveDays('2026-12-23', '2026-12-23', 'AFTERNOON')).toBe(0.5);
  });
  it('khoảng chỉ T7–CN = 0', () => {
    expect(countLeaveDays('2026-12-26', '2026-12-27')).toBe(0);
  });
  it('cả tuần làm việc = 5; qua cuối tuần bỏ 2 ngày', () => {
    expect(countLeaveDays('2026-12-21', '2026-12-25')).toBe(5);
    expect(countLeaveDays('2026-12-21', '2027-01-03')).toBe(10);
  });
  it('nửa ngày khi from ≠ to → lỗi; to < from → lỗi; ngày sai → lỗi', () => {
    expect(() => countLeaveDays('2026-12-23', '2026-12-24', 'MORNING')).toThrow(LeaveDaysError);
    expect(() => countLeaveDays('2026-12-24', '2026-12-23')).toThrow(LeaveDaysError);
    expect(() => countLeaveDays('2026-02-30', '2026-03-01')).toThrow(LeaveDaysError);
  });
  it('nửa ngày rơi vào cuối tuần = 0', () => {
    expect(countLeaveDays('2026-12-26', '2026-12-26', 'MORNING')).toBe(0);
  });
});

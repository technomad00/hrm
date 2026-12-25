import { describe, expect, it } from 'vitest';
import { emptyForm, employeeSchema, formatDate } from './employees';

describe('employeeSchema', () => {
  it('yêu cầu mã và họ tên', () => {
    const r = employeeSchema.safeParse(emptyForm);
    expect(r.success).toBe(false);
  });
  it('chấp nhận dữ liệu hợp lệ, từ chối email sai', () => {
    const ok = { ...emptyForm, employeeCode: 'NV1', fullName: 'An', email: 'a@b.vn' };
    expect(employeeSchema.safeParse(ok).success).toBe(true);
    expect(employeeSchema.safeParse({ ...ok, email: 'sai' }).success).toBe(false);
  });
});

describe('formatDate', () => {
  it('đổi YYYY-MM-DD sang DD/MM/YYYY', () => {
    expect(formatDate('2026-12-05')).toBe('05/12/2026');
    expect(formatDate(null)).toBe('—');
  });
});

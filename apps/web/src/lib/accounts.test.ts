import { describe, expect, it } from 'vitest';
import {
  changePasswordSchema,
  createAccountFromPageSchema,
  createAccountSchema,
  withoutAccount,
  type Account,
} from './accounts';

describe('createAccountSchema', () => {
  it('từ chối mật khẩu ngắn', () => {
    expect(createAccountSchema.safeParse({ role: 'EMPLOYEE', password: '1234567' }).success).toBe(
      false,
    );
    expect(createAccountSchema.safeParse({ role: 'EMPLOYEE', password: '12345678' }).success).toBe(
      true,
    );
  });
});

describe('changePasswordSchema', () => {
  const ok = { oldPassword: 'cu-cu-cu-1', newPassword: 'moi-moi-moi', confirm: 'moi-moi-moi' };
  it('hợp lệ', () => expect(changePasswordSchema.safeParse(ok).success).toBe(true));
  it('nhập lại không khớp', () =>
    expect(changePasswordSchema.safeParse({ ...ok, confirm: 'khac-khac' }).success).toBe(false));
  it('mật khẩu mới trùng cũ', () =>
    expect(
      changePasswordSchema.safeParse({
        ...ok,
        newPassword: ok.oldPassword,
        confirm: ok.oldPassword,
      }).success,
    ).toBe(false));
});

describe('createAccountFromPageSchema', () => {
  it('bắt buộc chọn nhân viên', () => {
    const base = { role: 'EMPLOYEE', password: '12345678' };
    expect(createAccountFromPageSchema.safeParse({ ...base, employeeId: '' }).success).toBe(false);
    expect(createAccountFromPageSchema.safeParse({ ...base, employeeId: 'e1' }).success).toBe(true);
  });
});

describe('withoutAccount', () => {
  it('bỏ nhân viên đã có tài khoản', () => {
    const accounts = [
      { id: 'u1', employee: { id: 'e1' } },
      { id: 'u0', employee: null },
    ] as unknown as Account[];
    const out = withoutAccount([{ id: 'e1' }, { id: 'e2' }], accounts);
    expect(out).toEqual([{ id: 'e2' }]);
  });
});

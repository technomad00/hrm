import { describe, expect, it } from 'vitest';
import { contactSchema } from './me';

describe('contactSchema', () => {
  it('chấp nhận SĐT và địa chỉ hợp lệ hoặc rỗng', () => {
    expect(contactSchema.safeParse({ phone: '0901234567', address: '1 Lê Lợi' }).success).toBe(
      true,
    );
    expect(contactSchema.safeParse({ phone: '', address: '' }).success).toBe(true);
  });
  it('từ chối SĐT quá 20 ký tự', () => {
    expect(contactSchema.safeParse({ phone: '1'.repeat(21), address: '' }).success).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import { QK_AUTH_ME, QK_ME_OVERVIEW } from './queryKeys';

describe('queryKeys', () => {
  it('khóa tài khoản và khóa tổng quan "Của tôi" không được trùng nhau', () => {
    expect(JSON.stringify(QK_AUTH_ME)).not.toBe(JSON.stringify(QK_ME_OVERVIEW));
  });
});

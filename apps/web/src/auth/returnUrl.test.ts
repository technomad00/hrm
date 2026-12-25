import { describe, expect, it } from 'vitest';
import { loginPath, safeReturnUrl } from './returnUrl';

describe('returnUrl', () => {
  it('chặn URL ngoài', () => {
    expect(safeReturnUrl('//evil.com')).toBe('/');
    expect(safeReturnUrl('https://evil.com')).toBe('/');
    expect(safeReturnUrl('/\\evil.com')).toBe('/');
    expect(safeReturnUrl('\\evil.com')).toBe('/');
    expect(safeReturnUrl('/\\/evil.com')).toBe('/');
    expect(safeReturnUrl(null)).toBe('/');
  });
  it('giữ đường dẫn nội bộ', () => {
    expect(safeReturnUrl('/employees?page=2')).toBe('/employees?page=2');
  });
  it('tạo link đăng nhập', () => {
    expect(loginPath('/employees?page=2')).toBe('/login?returnUrl=%2Femployees%3Fpage%3D2');
    expect(loginPath('/')).toBe('/login');
  });
});

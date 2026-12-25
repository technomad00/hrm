import { describe, expect, it } from 'vitest';
import { formatDays } from './leave';

describe('formatDays', () => {
  it('dùng dấu phẩy thập phân', () => {
    expect(formatDays(0.5)).toBe('0,5');
    expect(formatDays(2)).toBe('2');
    expect(formatDays(-1.5)).toBe('-1,5');
    expect(formatDays(0.1 + 0.2)).toBe('0,3');
  });
});

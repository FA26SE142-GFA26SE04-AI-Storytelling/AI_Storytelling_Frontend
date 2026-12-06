import { afterEach, describe, expect, it, vi } from 'vitest';
import { fadePage, magnetOffset } from '@/app/lib/motion';

describe('fadePage', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = (reduce: boolean) => {
    vi.stubGlobal('window', { matchMedia: () => ({ matches: reduce }) });
    vi.stubGlobal('document', { querySelectorAll: () => [] });
  };
  it('bật giảm chuyển động thì đổi trang ngay', () => {
    stub(true);
    const update = vi.fn();
    fadePage(update);
    expect(update).toHaveBeenCalledTimes(1);
  });
  it('không có tranh/chữ để làm mờ thì đổi trang ngay', () => {
    stub(false);
    const update = vi.fn();
    fadePage(update);
    expect(update).toHaveBeenCalledTimes(1);
  });
});

describe('magnetOffset', () => {
  it('bằng 0 khi con trỏ ở tâm', () => {
    expect(magnetOffset(100, 100)).toBe(0);
  });
  it('lệch 20px thì hút 5px', () => {
    expect(magnetOffset(120, 100)).toBe(5);
  });
  it('lệch rất xa thì kẹp ở 10px', () => {
    expect(magnetOffset(1100, 100)).toBe(10);
  });
  it('lệch âm rất xa thì kẹp ở -10px', () => {
    expect(magnetOffset(-900, 100)).toBe(-10);
  });
});

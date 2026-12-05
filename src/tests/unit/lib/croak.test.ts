import { describe, expect, it } from 'vitest';
import { CROAKS, pickCroak } from '@/app/lib/croak';

describe('pickCroak', () => {
  it('có ít nhất 3 kiểu kêu', () => {
    expect(CROAKS.length).toBeGreaterThanOrEqual(3);
  });

  it('không lặp lại kiểu vừa kêu và chọn được mọi kiểu khác', () => {
    for (let prev = 0; prev < CROAKS.length; prev++) {
      const got = new Set<number>();
      for (let k = 0; k < CROAKS.length - 1; k++) got.add(pickCroak(prev, () => k / (CROAKS.length - 1)));
      expect(got.has(prev)).toBe(false);
      expect(got.size).toBe(CROAKS.length - 1);
    }
  });

  it('lần đầu chọn được cả kiểu cuối', () => {
    expect(pickCroak(-1, () => 0.999)).toBe(CROAKS.length - 1);
  });
});

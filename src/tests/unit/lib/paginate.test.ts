import { describe, expect, it } from 'vitest';
import { paginate } from '@/app/lib/paginate';

const list = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('paginate', () => {
  it('cuts the list into pages and always has at least one page', () => {
    expect(paginate([], 1, 10)).toEqual({ items: [], page: 1, totalPages: 1, offset: 0 });
    expect(paginate(list(10), 1, 10)).toEqual({ items: list(10), page: 1, totalPages: 1, offset: 0 });
    expect(paginate(list(11), 2, 10)).toEqual({ items: [11], page: 2, totalPages: 2, offset: 10 });
  });

  it('clamps pages outside the available range', () => {
    expect(paginate(list(15), 9, 10)).toMatchObject({ page: 2, offset: 10 });
    expect(paginate(list(15), 0, 10)).toMatchObject({ page: 1, offset: 0 });
  });
});

import { describe, expect, it } from 'vitest';
import { queryId } from '@/app/lib/urlQuery';

describe('queryId đọc id trên URL', () => {
  it('chỉ nhận số nguyên dương, còn lại null', () => {
    const q = new URLSearchParams('childId=3&bad=abc&zero=0&neg=-2&float=1.5&big=99999999999999999999');
    expect(queryId(q, 'childId')).toBe(3);
    for (const key of ['bad', 'zero', 'neg', 'float', 'big', 'missing']) expect(queryId(q, key)).toBeNull();
  });
});

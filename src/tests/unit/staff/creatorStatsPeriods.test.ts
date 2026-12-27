import { describe, expect, it } from 'vitest';
import { customPeriod, presetPeriod, type PeriodPreset } from '@/app/lib/monthPeriods';
import { chartPeriodNote, periodMonthKey, metric, previousPeriod, rateMetric } from '@/app/features/staff/creator-statistics/creatorStatsPeriods';

describe('previousPeriod', () => {
  it.each([
    ['thisMonth', 2026, 11, 3, '2026-11-01', '2026-11-03', 'cùng kỳ tháng trước (01/11–03/11)'],
    ['thisMonth', 2026, 2, 31, '2026-02-01', '2026-02-28', 'cùng kỳ tháng trước (01/02–28/02)'],
    ['thisMonth', 2026, 0, 15, '2025-12-01', '2025-12-15', 'cùng kỳ tháng trước (01/12–15/12)'],
    ['lastMonth', 2026, 11, 3, '2026-10-01', '2026-10-31', 'tháng trước đó (T10/2026)'],
    ['last3Months', 2026, 11, 3, '2026-07-01', '2026-09-03', 'cùng kỳ 3 tháng trước (01/07–03/09)'],
    ['last3Months', 2028, 4, 31, '2027-12-01', '2028-02-29', 'cùng kỳ 3 tháng trước (01/12–29/02)'],
  ] as const)('compares %s ending on %i/%i/%i', (preset, year, month, day, start, end, label) => {
    const today = new Date(year, month, day);
    expect(previousPeriod(presetPeriod(preset satisfies Exclude<PeriodPreset, 'custom'>, today), today))
      .toEqual({ start, end, label });
  });

  it.each([
    ['2026-11-19', new Date(2026, 11, 3)],
    ['2026-12-20', new Date(2026, 10, 19)],
  ])('compares the elapsed portion through %s', (end, today) => {
    expect(previousPeriod(customPeriod('2026-11-10', end), today)).toEqual({
      start: '2026-10-31', end: '2026-11-09', label: 'kỳ liền trước (31/10–09/11)',
    });
  });

  it('skips a wholly future period', () => {
    expect(previousPeriod(customPeriod('2026-12-10', '2026-12-19'), new Date(2026, 11, 3))).toBeNull();
  });
});

it.each([[15, 10, 50], [5, 10, -50], [10, 10, 0], [10, 0, null], [10, null, null]])(
  'compares %s against %s', (value, previous, changePercent) => {
    expect(metric(value, previous)).toEqual({ value, previous, changePercent });
  },
);

describe('rateMetric', () => {
  it('đổi tỉ lệ 0..1 sang thang 0..100', () => {
    const { value, previous } = rateMetric(0.6, 0.5);
    expect(value).toBeCloseTo(60);
    expect(previous).toBeCloseTo(50);
  });

  it('giữ trường hợp không có kỳ trước và kỳ trước bằng 0', () => {
    expect(rateMetric(0.5, null)).toEqual({ value: 50, previous: null, changePercent: null });
    expect(rateMetric(0.5, 0)).toEqual({ value: 50, previous: 0, changePercent: null });
  });
});

describe('monthly chart helpers', () => {
  it('highlights the month containing a single-month period only', () => {
    expect(periodMonthKey({ preset: 'thisMonth', start: '2026-12-01', end: '2026-12-11' })).toBe('2026-12');
    expect(periodMonthKey({ preset: 'last3Months', start: '2026-10-01', end: '2026-12-31' })).toBeUndefined();
  });

  it('explains that bars are whole months while the cards use the selected period', () => {
    const period = { preset: 'thisMonth' as const, start: '2026-12-01', end: '2026-12-11' };
    expect(chartPeriodNote(period)).toBe(
      'Mỗi cột là trọn một tháng; các ô số phía trên tính trong kỳ 01/12–11/12. Tính trên tất cả truyện.');
    expect(chartPeriodNote(period, 'Bé Na Học Sang Đường')).toBe(
      'Mỗi cột là trọn một tháng; các ô số phía trên tính trong kỳ 01/12–11/12. Chỉ tính truyện «Bé Na Học Sang Đường».');
  });
});

import { describe, expect, it } from 'vitest';
import { allTimeRange, autoGroupBy, bucketCount, DEFAULT_PRESET, presetRange, previousLabel, rangeError, STAT_PRESET_LABEL } from '@/app/lib/statPeriods';

describe('statPeriods', () => {
  const now = new Date(2026, 11, 1);

  it.each([
    ['2024-01-01', '2024-12-02'],
    ['2026-06-03', '2026-06-03'],
  ])('tính kỳ toàn thời gian với mốc dữ liệu %s', (dataStartDate, from) => {
    expect(allTimeRange({ dataStartDate, today: '2026-12-02' }))
      .toEqual({ preset: 'all', from, to: '2026-12-02' });
  });

  it('đặt nhãn cho kỳ toàn thời gian', () => {
    expect(STAT_PRESET_LABEL.all).toBe('Toàn thời gian');
    expect(Object.keys(STAT_PRESET_LABEL)).toContain('all');
  });

  it('mặc định chọn 30 ngày gần nhất', () => {
    expect(DEFAULT_PRESET).toBe('last30');
  });

  it.each([
    ['last7', '7 ngày trước đó'],
    ['last30', '30 ngày trước đó'],
    ['thisMonth', 'kỳ liền trước (16/11–30/11)'],
  ] as const)('hiện nhãn kỳ trước cho %s', (preset, label) => {
    expect(previousLabel(preset, { from: '2026-11-16', to: '2026-11-30' })).toBe(label);
  });

  it.each([
    ['last7', '2026-11-25', '2026-12-01'],
    ['last30', '2026-11-02', '2026-12-01'],
    ['thisMonth', '2026-12-01', '2026-12-01'],
    ['thisQuarter', '2026-10-01', '2026-12-01'],
    ['lastMonth', '2026-11-01', '2026-11-30'],
    ['thisYear', '2026-01-01', '2026-12-01'],
  ] as const)('tính kỳ %s theo lịch địa phương', (preset, from, to) => {
    expect(presetRange(preset, now)).toEqual({ preset, from, to });
  });

  it.each([
    [31, 'day'],
    [32, 'week'],
    [182, 'week'],
    [183, 'month'],
  ])('chọn đơn vị gộp cho kỳ %i ngày', (days, groupBy) => {
    expect(autoGroupBy(days)).toBe(groupBy);
  });

  it.each([
    ['2026-11-26', '2026-12-03', 'week', 2],
    ['2026-11-29', '2026-11-30', 'week', 2],
    ['2026-01-01', '2026-12-31', 'day', 365],
    ['2026-12-31', '2027-01-01', 'month', 2],
  ] as const)('đếm điểm từ %s đến %s theo %s', (from, to, groupBy, count) => {
    expect(bucketCount(from, to, groupBy)).toBe(count);
  });

  it.each([
    ['2026-12-02', '2026-12-01', 'Ngày kết thúc phải sau ngày bắt đầu.'],
    ['2026-01-01', '2028-01-02', 'Khoảng thời gian tối đa là 2 năm.'],
    ['2026-01-01', '2028-01-01', null],
  ])('kiểm tra kỳ từ %s đến %s', (from, to, error) => {
    expect(rangeError(from, to)).toBe(error);
  });
});

it('kỳ trước rơi vào năm khác thì nhãn ghi cả năm', () => {
  const previous = { from: '2025-01-02', to: '2025-12-31' };
  expect(previousLabel('thisYear', previous, { from: '2026-01-01', to: '2026-12-30' }))
    .toBe('kỳ liền trước (02/01/2025–31/12/2025)');
  expect(previousLabel('thisMonth', { from: '2026-11-01', to: '2026-11-30' }, { from: '2026-12-01', to: '2026-12-30' }))
    .toBe('kỳ liền trước (01/11–30/11)');
});

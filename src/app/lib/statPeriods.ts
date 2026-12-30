import type { StatGroupBy, StatPeriod, StatsMeta } from '@/app/types/adminStatistics';
import { toIsoDay } from './monthPeriods';

export type StatPreset = 'last7' | 'last30' | 'thisMonth' | 'lastMonth' | 'thisQuarter' | 'thisYear' | 'all' | 'custom';
export type StatRange = { preset: StatPreset; from: string; to: string };

export const DEFAULT_PRESET = 'last30';

export const STAT_PRESET_LABEL: Record<StatPreset, string> = {
  last7: '7 ngày',
  last30: '30 ngày',
  thisMonth: 'Tháng này',
  lastMonth: 'Tháng trước',
  thisQuarter: 'Quý này',
  thisYear: 'Năm nay',
  custom: 'Tùy chọn',
  all: 'Toàn thời gian',
};

export const MAX_DAYS = 731;
export const MAX_BUCKETS = 120;
const DAY_MS = 86_400_000;

export function presetRange(preset: Exclude<StatPreset, 'custom'>, now: Date = new Date()): StatRange {
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  let start: Date;
  let end = now;

  switch (preset) {
    case 'all':
      throw new Error('Cần mốc dữ liệu để tính kỳ toàn thời gian.');
    case 'last7':
      start = new Date(year, month, day - 6);
      break;
    case 'last30':
      start = new Date(year, month, day - 29);
      break;
    case 'thisMonth':
      start = new Date(year, month, 1);
      break;
    case 'lastMonth':
      start = new Date(year, month - 1, 1);
      end = new Date(year, month, 0);
      break;
    case 'thisQuarter':
      start = new Date(year, month - month % 3, 1);
      break;
    case 'thisYear':
      start = new Date(year, 0, 1);
      break;
  }

  return { preset, from: toIsoDay(start), to: toIsoDay(end) };
}

export function allTimeRange({ dataStartDate, today }: StatsMeta): StatRange {
  const earliest = new Date(Date.parse(today) - (MAX_DAYS - 1) * DAY_MS).toISOString().slice(0, 10);
  return { preset: 'all', from: dataStartDate < earliest ? earliest : dataStartDate, to: today };
}

/** `current`: kỳ đang xem; kỳ trước rơi vào năm khác thì nhãn ghi cả năm. */
export function previousLabel(preset: StatPreset, { from, to }: StatPeriod, current?: StatPeriod): string {
  if (preset === 'last7') return '7 ngày trước đó';
  if (preset === 'last30') return '30 ngày trước đó';
  const withYear = current !== undefined && from.slice(0, 4) !== current.to.slice(0, 4);
  const formatDay = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}${withYear ? `/${date.slice(0, 4)}` : ''}`;
  return `kỳ liền trước (${formatDay(from)}–${formatDay(to)})`;
}

export function rangeDays(from: string, to: string): number {
  // Chuỗi ngày ISO được parse theo UTC để số ngày không phụ thuộc múi giờ.
  return (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
}

export function autoGroupBy(days: number): StatGroupBy {
  if (days <= 31) return 'day';
  if (days <= 182) return 'week';
  return 'month';
}

function weekStart(date: Date): number {
  const daysSinceMonday = (date.getUTCDay() + 6) % 7;
  return date.getTime() - daysSinceMonday * DAY_MS;
}

export function bucketCount(from: string, to: string, groupBy: StatGroupBy): number {
  if (to < from) return 0;
  if (groupBy === 'day') return rangeDays(from, to);

  const start = new Date(from);
  const end = new Date(to);
  if (groupBy === 'week') return (weekStart(end) - weekStart(start)) / (7 * DAY_MS) + 1;

  return (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth() + 1;
}

export function rangeError(from: string, to: string): string | null {
  if (to < from) return 'Ngày kết thúc phải sau ngày bắt đầu.';
  if (rangeDays(from, to) > MAX_DAYS) return 'Khoảng thời gian tối đa là 2 năm.';
  return null;
}

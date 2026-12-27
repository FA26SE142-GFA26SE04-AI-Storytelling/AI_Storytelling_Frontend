import { toIsoDay, type Period } from '@/app/lib/monthPeriods';
import type { StatMetric } from '@/app/types/adminStatistics';

type ComparisonPeriod = { start: string; end: string; label: string };

function parseDay(value: string) {
  return new Date(`${value}T00:00:00Z`);
}

function shiftMonths(date: Date, offset: number) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + offset;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay)));
}

function isoDay(date: Date) {
  return date.toISOString().slice(0, 10);
}

function shortDay(date: string) {
  return `${date.slice(8)}/${date.slice(5, 7)}`;
}

/** Tháng (`YYYY-MM`) chứa kỳ đang xem, để làm nổi cột đó trên biểu đồ theo tháng; kỳ trải nhiều tháng thì không có. */
export function periodMonthKey(period: Period): string | undefined {
  const month = period.start.slice(0, 7);
  return period.end.slice(0, 7) === month ? month : undefined;
}

/** Chú thích biểu đồ 6 tháng: cột tính trọn tháng, còn các ô số tính trong kỳ đang chọn (dễ lệch khi kỳ chưa hết tháng). */
export function chartPeriodNote(period: Period, storyTitle?: string): string {
  const scope = storyTitle ? `Chỉ tính truyện «${storyTitle}».` : 'Tính trên tất cả truyện.';
  return `Mỗi cột là trọn một tháng; các ô số phía trên tính trong kỳ ${shortDay(period.start)}–${shortDay(period.end)}. ${scope}`;
}

export function previousPeriod(period: Period, today: Date): ComparisonPeriod | null {
  const todayIso = toIsoDay(today);
  const effectiveEnd = period.end < todayIso ? period.end : todayIso;
  if (period.start > effectiveEnd) return null;

  const start = parseDay(period.start);
  const end = parseDay(effectiveEnd);
  if (period.preset === 'lastMonth') {
    const year = start.getUTCFullYear();
    const month = start.getUTCMonth();
    const previousStart = new Date(Date.UTC(year, month - 1, 1));
    return {
      start: isoDay(previousStart),
      end: isoDay(new Date(Date.UTC(year, month, 0))),
      label: `tháng trước đó (T${previousStart.getUTCMonth() + 1}/${previousStart.getUTCFullYear()})`,
    };
  }

  let previousStart: string;
  let previousEnd: string;
  let label: string;
  if (period.preset === 'custom') {
    const inclusiveDuration = end.getTime() - start.getTime() + 86_400_000;
    previousStart = isoDay(new Date(start.getTime() - inclusiveDuration));
    previousEnd = isoDay(new Date(start.getTime() - 86_400_000));
    label = 'kỳ liền trước';
  } else {
    const offset = period.preset === 'thisMonth' ? -1 : -3;
    previousStart = isoDay(shiftMonths(start, offset));
    previousEnd = isoDay(shiftMonths(end, offset));
    label = period.preset === 'thisMonth' ? 'cùng kỳ tháng trước' : 'cùng kỳ 3 tháng trước';
  }

  return { start: previousStart, end: previousEnd, label: `${label} (${shortDay(previousStart)}–${shortDay(previousEnd)})` };
}

export function metric(value: number, previous: number | null): StatMetric {
  return { value, previous, changePercent: previous ? ((value - previous) / previous) * 100 : null };
}

/** Tỉ lệ 0..1 đổi sang thang 0..100 để `KpiCard points` hiện thay đổi theo điểm phần trăm. */
export function rateMetric(rate: number, previous: number | null): StatMetric {
  return metric(rate * 100, previous === null ? null : previous * 100);
}

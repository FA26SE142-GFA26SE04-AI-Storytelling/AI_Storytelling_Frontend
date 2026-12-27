import { useEffect, useState } from 'react';
import { toIsoDay } from '@/app/lib/monthPeriods';
import type { StatGroupBy } from '@/app/types/adminStatistics';

type Bucket = { bucketStart: string; bucketEnd: string };

/** Phần dùng chung của các biểu đồ theo thời gian (SeriesChart, RevenueTransactionsChart). */
export const todayIso = () => toIsoDay(new Date());

export const PARTIAL_LABEL: Record<StatGroupBy, string> = {
  day: 'hết ngày',
  week: 'hết tuần',
  month: 'hết tháng',
};

/** Mốc cuối chứa hôm nay thì số liệu còn tăng: vẽ khác đi để không bị đọc nhầm là sụt giảm. */
export function lastIsPartial(points: Bucket[], today?: string): boolean {
  const last = points[points.length - 1];
  return !!today && !!last && last.bucketEnd >= today;
}

export const dayLabel = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
const fullDate = (date: string) => `${dayLabel(date)}/${date.slice(0, 4)}`;

export function bucketLabel({ bucketStart, bucketEnd }: Bucket) {
  const start = fullDate(bucketStart);
  return bucketStart === bucketEnd ? start : `${start} – ${fullDate(bucketEnd)}`;
}

/** Lề trái vừa đủ cho nhãn trục dài nhất (chữ 12px, khoảng 7px mỗi ký tự). */
export const axisWidth = (labels: string[], width: number) =>
  Math.min(width / 3, Math.max(...labels.map((label) => label.length)) * 7 + 14);

/** Bề rộng thật của vùng vẽ, để chữ trong SVG không bị co giãn. */
export function useChartWidth(): [number, (node: HTMLDivElement | null) => void] {
  const [width, setWidth] = useState(760);
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return [width, setNode];
}

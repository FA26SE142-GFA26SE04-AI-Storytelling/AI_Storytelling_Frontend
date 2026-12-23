'use client';

import { useGrowBars } from '@/app/lib/motion';
import type { StatBreakdownRow } from '@/app/types/adminStatistics';
import '@/app/styles/components/stats/RankedBars.css';

const percent = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function rankRows(rows: StatBreakdownRow[], max = 8, sort = true, shareTotal?: number) {
  const limit = Math.trunc(max);
  if (limit < 1) return [];

  const ordered = sort ? [...rows].sort((a, b) => b.value - a.value) : rows;
  const total = shareTotal ?? ordered.reduce((sum, row) => sum + row.value, 0);
  const visible = ordered.length > limit
    ? [
        ...ordered.slice(0, limit - 1),
        { key: 'other', label: 'Khác', value: ordered.slice(limit - 1).reduce((sum, row) => sum + row.value, 0) },
      ]
    : ordered;

  return visible.map(({ key, label, value }) => ({
    key,
    label,
    value,
    sharePct: total === 0 ? 0 : value / total * 100,
  }));
}

export default function RankedBars({ rows, format, max, title, labelOf, sort = true, shareTotal }: {
  rows: StatBreakdownRow[];
  format: (value: number) => string;
  max?: number;
  sort?: boolean;
  /** Mẫu số của phần trăm khi `rows` chỉ là một phần của tổng. Bỏ trống thì lấy tổng của `rows`. */
  shareTotal?: number;
  title?: string;
  labelOf?: (key: string, label: string) => string;
}) {
  const ranked = rankRows(rows, max, sort, shareTotal);
  const barSizes = ranked.map(({ sharePct }) => `${Math.max(0, Math.min(sharePct, 100))}%`);
  const barsRef = useGrowBars<HTMLDivElement>('.ranked-bars-fill', [JSON.stringify(ranked.map(({ key }, index) => [key, barSizes[index]]))]);

  return (
    <div className="ranked-bars" ref={barsRef}>
      {title && <h3 className="sec-h">{title}</h3>}
      {ranked.every(({ value }) => value === 0) ? (
        <p className="ranked-bars-empty">Chưa có dữ liệu</p>
      ) : (
        <ul className="ranked-bars-list">
          {ranked.map(({ key, label, value, sharePct }, index) => {
            const isRemainder = rows.length > ranked.length && index === ranked.length - 1;
            return (
              <li key={isRemainder ? 'remainder' : `row-${key}`}>
                <div className="ranked-bars-row">
                  <span>{isRemainder ? label : labelOf?.(key, label) ?? label}</span>
                  <strong>{format(value)}</strong>
                  <span className="ranked-bars-share">{percent.format(sharePct)} %</span>
                </div>
                <div className="ranked-bars-track" aria-hidden="true">
                  <div className="ranked-bars-axis">
                    <div className="ranked-bars-fill" key={barSizes[index]} data-h={barSizes[index]} style={{ height: barSizes[index] }} />
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

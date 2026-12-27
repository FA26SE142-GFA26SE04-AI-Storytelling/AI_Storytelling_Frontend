'use client';

import { ArrowDown } from 'lucide-react';
import { useGrowBars } from '@/app/lib/motion';
import type { StatFunnelStep } from '@/app/types/adminStatistics';
import { count } from './statFormat';
import '@/app/styles/components/stats/FunnelChart.css';

const percent = new Intl.NumberFormat('vi-VN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export function funnelRows(steps: StatFunnelStep[]) {
  const first = steps[0]?.value ?? 0;

  return steps.map(({ key, label, value }, index) => {
    const widthPct = first === 0 ? 0 : value / first * 100;
    const previous = steps[index - 1]?.value ?? 0;
    const transition = previous === 0 ? null : value / previous;
    return {
      key,
      label,
      value,
      ofFirst: first === 0 ? '—' : `${percent.format(widthPct)} %`,
      stepRate: index === 0 || (first !== 0 && transition !== null && transition > 1)
        ? null
        : first === 0 || transition === null
        ? '—'
        : `${percent.format(transition * 100)} %`,
      widthPct,
    };
  });
}

export default function FunnelChart({ steps, title, unit }: {
  steps: StatFunnelStep[];
  title: string;
  /** Phễu đếm cái gì, khi khối khác trong tab đếm theo đơn vị khác. */
  unit?: string;
}) {
  const rows = funnelRows(steps);
  const barSizes = rows.map(({ widthPct }) => `${Math.max(0, Math.min(widthPct, 100))}%`);
  const barsRef = useGrowBars<HTMLDivElement>('.funnel-chart-fill', [JSON.stringify(rows.map(({ key }, index) => [key, barSizes[index]]))]);

  return (
    <div className="funnel-chart" ref={barsRef}>
      <h3 className="sec-h">{title}</h3>
      <p className="funnel-chart-note">{unit && `Đếm theo ${unit}. `}Phần trăm so với bước đầu</p>
      <ol className="funnel-chart-list">
        {rows.map(({ key, label, value, ofFirst, stepRate }, index) => (
          <li key={key}>
            {index > 0 && (
              <div className="funnel-chart-transition">
                <ArrowDown size={14} aria-hidden="true" />
                <span>{stepRate === null ? 'Nhiều hơn bước trước' : `Chuyển tiếp ${stepRate}`}</span>
              </div>
            )}
            <div className="funnel-chart-row">
              <span>{label}</span>
              <strong>{count(value)}</strong>
              <span className="funnel-chart-rate">{ofFirst}</span>
            </div>
            <div className="funnel-chart-track" aria-hidden="true">
              <div className="funnel-chart-axis">
                <div className="funnel-chart-fill" key={barSizes[index]} data-h={barSizes[index]} style={{ height: barSizes[index] }} />
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

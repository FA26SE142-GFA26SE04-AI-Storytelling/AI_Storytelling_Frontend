"use client";

import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '@/app/lib/motion';
import type { StatMetric } from '@/app/types/adminStatistics';
import InfoTip from '@/app/components/InfoTip';
import Sparkline from './Sparkline';
import { count } from './statFormat';
import '@/app/styles/components/stats/KpiCard.css';

type ChangeKind = 'up' | 'down' | 'flat' | 'new' | 'none';

export function changeState({ value, previous, changePercent }: StatMetric): {
  kind: ChangeKind;
  text: string;
} {
  if (previous === null) return { kind: 'none', text: '—' };
  if (changePercent === null || !Number.isFinite(changePercent)) {
    return previous === 0 && value > 0
      ? { kind: 'new', text: 'Mới' }
      : { kind: 'none', text: '—' };
  }

  const kind = changePercent === 0 ? 'flat' : changePercent > 0 ? 'up' : 'down';
  // Dùng một chữ số thập phân như StatCard. pct làm tròn tỷ lệ về phần trăm nguyên.
  const percent = Math.abs(changePercent).toLocaleString('vi-VN', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return { kind, text: `${percent} %` };
}

const changeDescriptions: Record<ChangeKind, string> = {
  up: 'tăng',
  down: 'giảm',
  flat: 'không đổi',
  new: 'mới',
  none: '',
};

function useCountUp(target: number): number {
  const [frameValue, setFrameValue] = useState<{ target: number; value: number } | null>(null);

  useEffect(() => {
    if (!Number.isFinite(target) || target === 0 || prefersReducedMotion()) return;

    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let start: number | undefined;
    let frame = window.requestAnimationFrame(tick);

    function tick(time: number) {
      start ??= time;
      const progress = Math.min((time - start) / 420, 1);
      const value = target * (1 - (1 - progress) ** 3);
      setFrameValue({ target, value: Number.isInteger(target) ? Math.round(value) : value });
      if (progress < 1) frame = window.requestAnimationFrame(tick);
    }

    function onPreferenceChange() {
      if (!preference.matches) return;
      window.cancelAnimationFrame(frame);
      setFrameValue(null);
    }

    preference.addEventListener('change', onPreferenceChange);
    return () => {
      window.cancelAnimationFrame(frame);
      preference.removeEventListener('change', onPreferenceChange);
    };
  }, [target]);

  return frameValue?.target === target ? frameValue.value : target;
}

type KpiCardProps = {
  label: string;
  metric: StatMetric;
  format?: (value: number) => string;
  previousLabel: string;
  series?: number[];
  previousSeries?: number[] | null;
  hero?: boolean;
  invert?: boolean;
  sub?: string;
  unit?: string;
  showChange?: boolean;
  info?: string;
  className?: string;
};

export default function KpiCard({
  label,
  metric,
  format = count,
  previousLabel,
  series,
  previousSeries,
  hero = false,
  invert = false,
  sub,
  unit,
  showChange = true,
  info,
  className,
}: KpiCardProps) {
  const displayValue = useCountUp(metric.value);
  const valueText = unit ? `${format(metric.value)} ${unit}` : format(metric.value);
  const spokenValue = valueText.replace(/ đ$/, ' đồng');
  const change = changeState(metric);
  const directional = change.kind === 'up' || change.kind === 'down';
  const color = directional ? ((change.kind === 'up') !== invert ? 'is-good' : 'is-bad') : '';
  const period = showChange && previousLabel && `so với ${previousLabel}`;
  const comparison = change.kind === 'new'
    ? changeDescriptions.new
    : change.kind !== 'none'
      ? `${changeDescriptions[change.kind]} ${change.text.replace(' %', '%')}`
      : '';
  const description = period && comparison ? `${comparison} ${period}` : showChange ? comparison : "";

  return (
    <article
      className={['kpi-card', hero && 'kpi-card--hero', className].filter(Boolean).join(' ')}
      aria-label={description ? `${label} ${spokenValue}, ${description}` : `${label} ${spokenValue}`}
    >
      <span className="kpi-card-label">{label}{info && <> <InfoTip text={info} /></>}</span>
      <div className="kpi-card-main">
        <strong className="kpi-card-value display" aria-label={spokenValue}>
          <span aria-hidden="true">{format(displayValue)}{unit ? ` ${unit}` : ''}</span>
        </strong>
        {showChange && <span className={`kpi-card-change kpi-card-change--${change.kind}${color ? ` ${color}` : ''}`}>
          {directional && <span aria-hidden="true">{change.kind === 'up' ? '▲' : '▼'}</span>}
          {change.text}
        </span>}
      </div>
      {period && <span className="kpi-card-context">{period}</span>}
      {sub && <span className="kpi-card-context">{sub}</span>}
      <div className="kpi-card-trend">
        {series && series.length >= 2 && (
          <Sparkline values={series} previous={previousSeries ?? undefined} label={`Xu hướng ${label}`} />
        )}
      </div>
    </article>
  );
}

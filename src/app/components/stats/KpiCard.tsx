"use client";

import { useEffect, useState } from 'react';
import { prefersReducedMotion } from '@/app/lib/motion';
import type { StatMetric } from '@/app/types/adminStatistics';
import InfoTip from '@/app/components/InfoTip';
import Sparkline from './Sparkline';
import StatDetailButton, { type StatDetail } from './StatDetailButton';
import { count } from './statFormat';
import '@/app/styles/components/stats/KpiCard.css';

type ChangeKind = 'up' | 'down' | 'flat' | 'new' | 'none';

const directionOf = (change: number): ChangeKind => (change === 0 ? 'flat' : change > 0 ? 'up' : 'down');

// Dùng một chữ số thập phân như StatCard. pct làm tròn tỷ lệ về phần trăm nguyên.
const oneDecimal = (change: number) => Math.abs(change).toLocaleString('vi-VN', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** `points`: chỉ số là tỉ lệ phần trăm, hiện hiệu số theo điểm phần trăm thay vì phần trăm của phần trăm. */
export function changeState({ value, previous, changePercent }: StatMetric, points = false, realZero = false): {
  kind: ChangeKind;
  text: string;
} {
  if (previous === null) return { kind: 'none', text: '—' };
  if (points && (previous !== 0 || realZero)) {
    const diff = Math.round((value - previous) * 10) / 10;
    return { kind: directionOf(diff), text: `${oneDecimal(diff)} điểm` };
  }
  if (changePercent === null || !Number.isFinite(changePercent)) {
    return previous === 0 && value > 0
      ? { kind: 'new', text: 'Mới' }
      : { kind: 'none', text: '—' };
  }

  return { kind: directionOf(changePercent), text: `${oneDecimal(changePercent)} %` };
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
  /** Mốc cuối của `series` chưa hết kỳ: vẽ nét đứt. */
  partial?: boolean;
  hero?: boolean;
  invert?: boolean;
  /** Chỉ số là tỉ lệ phần trăm: hiện mức thay đổi theo điểm phần trăm. */
  points?: boolean;
  /** Kỳ trước bằng 0% thật (có dữ liệu để tính), không phải chưa có dữ liệu: vẫn hiện mức tăng thay vì "Mới". */
  realZero?: boolean;
  /** Không có gì để tính tỉ lệ hoặc trung bình: hiện "—" thay vì 0, không so với kỳ trước. */
  noData?: boolean;
  sub?: string;
  unit?: string;
  showChange?: boolean;
  info?: string;
  className?: string;
  /** Có thì cả thẻ bấm được để mở nơi xem chi tiết. */
  detail?: StatDetail;
};

export default function KpiCard({
  label,
  metric,
  format = count,
  previousLabel,
  series,
  partial = false,
  hero = false,
  invert = false,
  points = false,
  realZero = false,
  noData = false,
  sub,
  unit,
  showChange: wantsChange = true,
  info,
  className,
  detail,
}: KpiCardProps) {
  const displayValue = useCountUp(metric.value);
  const showChange = wantsChange && !noData;
  const withUnit = (value: number) => (unit ? `${format(value)} ${unit}` : format(value));
  const valueText = noData ? 'chưa có dữ liệu' : withUnit(metric.value);
  const spokenValue = valueText.replace(/ đ$/, ' đồng');
  const change = changeState(metric, points, realZero);
  const directional = change.kind === 'up' || change.kind === 'down';
  const color = directional
    ? ((change.kind === 'up') !== invert ? 'is-good' : 'is-bad')
    : change.kind === 'new' && invert ? 'is-bad' : '';
  const period = showChange && previousLabel && `so với ${previousLabel}`;
  const comparison = change.kind === 'new'
    ? changeDescriptions.new
    : change.kind !== 'none'
      ? `${changeDescriptions[change.kind]} ${change.text.replace(' %', '%').replace('điểm', 'điểm phần trăm')}`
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
          <span aria-hidden="true">{noData ? '—' : withUnit(displayValue)}</span>
        </strong>
        {showChange && <span className={`kpi-card-change kpi-card-change--${change.kind}${color ? ` ${color}` : ''}`}>
          {directional && <span aria-hidden="true">{change.kind === 'up' ? '▲' : '▼'}</span>}
          {change.text}
        </span>}
      </div>
      {period && <span className="kpi-card-context">{period}</span>}
      {sub && <span className="kpi-card-context">{sub}</span>}
      <div className="kpi-card-trend">
        {!noData && series && series.length >= 2 && (
          <Sparkline values={series} partial={partial} label={`Xu hướng ${label}`} />
        )}
      </div>
      {detail && <StatDetailButton label={label} {...detail} />}
    </article>
  );
}

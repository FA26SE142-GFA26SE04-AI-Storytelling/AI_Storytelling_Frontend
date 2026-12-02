'use client';

import { useEffect, useId, useState } from 'react';
import { useRiseIn } from '@/app/lib/motion';
import type { StatGroupBy, StatSeriesPoint } from '@/app/types/adminStatistics';
import { niceScale } from './statFormat';
import '@/app/styles/components/stats/SeriesChart.css';

type ChartPoint = Pick<StatSeriesPoint, 'bucketStart' | 'bucketEnd'> & { value: number };

function dayLabel(date: string) {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

function fullDate(date: string) {
  return `${dayLabel(date)}/${date.slice(0, 4)}`;
}

function tooltipDate({ bucketStart, bucketEnd }: ChartPoint) {
  const start = fullDate(bucketStart);
  return bucketStart === bucketEnd ? start : `${start} – ${fullDate(bucketEnd)}`;
}

function axisLabel(point: ChartPoint, groupBy: StatGroupBy) {
  if (groupBy === 'month') return `${point.bucketStart.slice(5, 7)}/${point.bucketStart.slice(0, 4)}`;
  if (groupBy === 'week') return `${dayLabel(point.bucketStart)}–${dayLabel(point.bucketEnd)}`;
  return dayLabel(point.bucketStart);
}

const defaultWidth = 760;
const height = 270;
const top = 50;
const bottom = 231;

export function chartLayout(
  width: number,
  points: ChartPoint[],
  groupBy: StatGroupBy,
  format: (n: number) => string,
  activeKey: string | null = null,
  previous?: ChartPoint[],
) {
  if (!points.length) return null;

  const left = Math.min(76, width / 3);
  const right = width - Math.min(20, width / 6);
  const values = points.map((point) => point.value);
  const previousValues = previous?.slice(0, points.length).map((point) => point.value) ?? [];
  const currentMax = Math.max(...values);
  const max = Math.max(currentMax, ...previousValues);
  const min = Math.min(...values, ...previousValues);
  const positive = niceScale(max);
  const negative = niceScale(-min);
  const upper = max > 0 || min >= 0 ? positive.top : 0;
  const lower = min < 0 ? -negative.top : 0;
  const ticks = [
    ...negative.ticks.slice(1).filter(() => lower < 0).reverse().map((tick) => -tick),
    0,
    ...positive.ticks.slice(1).filter(() => upper > 0),
  ];
  const yAt = (value: number) => bottom - (value - lower) / (upper - lower) * (bottom - top);
  const baseline = yAt(0);
  const step = (right - left) / points.length;
  const barWidth = Math.min(40, step * 0.65);
  const labelWidth = groupBy === 'week' ? 98 : 62;
  const tickStride = Math.ceil(labelWidth / step);
  const plotted = points.map((point, index) => ({
    ...point,
    x: left + (index + 0.5) * step,
    y: yAt(point.value),
    axisLabel: index % tickStride === 0 ? axisLabel(point, groupBy) : null,
    tooltip: `${tooltipDate(point)}: ${format(point.value)}`
      + (index < previousValues.length ? ` · kỳ trước ${format(previousValues[index])}` : ''),
  }));
  const active = plotted.find((point) => point.bucketStart === activeKey)
    ?? plotted.find((point) => point.value === currentMax)
    ?? plotted[0];
  const line = plotted.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ');
  const previousLine = previousValues.map((value, index) =>
    `${index === 0 ? 'M' : 'L'} ${plotted[index].x} ${yAt(value)}`,
  ).join(' ') || null;
  const area = `${line} L ${plotted[plotted.length - 1].x} ${baseline} L ${plotted[0].x} ${baseline} Z`;
  const tipWidth = Math.min(width, Math.max(205, active.tooltip.length * 7.5 + 20));
  const tipX = Math.max(0, Math.min(width - tipWidth, active.x - tipWidth / 2));
  const tipY = Math.min(active.y, baseline) - 39;

  return { left, right, ticks, yAt, baseline, step, barWidth, plotted, active, line, previousLine, area, tipWidth, tipX, tipY };
}

export default function SeriesChart({
  points,
  previous,
  groupBy,
  format,
  kind = 'area',
  label,
}: {
  points: ChartPoint[];
  previous?: ChartPoint[];
  groupBy: StatGroupBy;
  format: (n: number) => string;
  kind?: 'area' | 'bar';
  label: string;
}) {
  const gradientId = useId();
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [width, setWidth] = useState(defaultWidth);
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const dataKey = points.map(({ bucketStart, bucketEnd, value }) => `${bucketStart}/${bucketEnd}/${value}`).join('|');
  const chartRef = useRiseIn<HTMLDivElement>('.series-chart-plot', [dataKey, groupBy, kind]);
  useEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(([entry]) => {
      if (entry.contentRect.width > 0) setWidth(entry.contentRect.width);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);

  const layout = chartLayout(width, points, groupBy, format, activeKey, previous);
  if (!layout) return <p className="series-chart-empty">Không có dữ liệu</p>;
  const { left, right, ticks, yAt, baseline, step, barWidth, plotted, active, line, previousLine, area, tipWidth, tipX, tipY } = layout;

  return (
    <div className="series-chart" ref={chartRef}>
      {previousLine && (
        <div className="series-chart-legend">
          <span><span aria-hidden="true" />Kỳ này</span>
          <span><span aria-hidden="true" />Kỳ trước</span>
        </div>
      )}
      <div className="series-chart-plot" ref={setNode}>
        <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMinYMin slice" role="group" aria-label={label}>
          {kind === 'area' && (
            <defs>
              <linearGradient id={gradientId} x2="0" y2="1">
                <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.32" />
                <stop offset="100%" stopColor="var(--mint)" stopOpacity="0.05" />
              </linearGradient>
            </defs>
          )}
          {ticks.map((tick) => (
            <g key={tick}>
              <line className="series-chart-grid" x1={left} x2={right} y1={yAt(tick)} y2={yAt(tick)} />
              <text className="series-chart-axis" x={left - 8} y={yAt(tick) + 4} textAnchor="end">{format(tick)}</text>
            </g>
          ))}
          {kind === 'area' && (
            <>
              <path d={area} fill={`url(#${gradientId})`} />
              <path d={line} className="series-chart-line" />
            </>
          )}
          <line className="series-chart-guide" x1={active.x} x2={active.x} y1={top} y2={bottom} />
          {plotted.map((point) => {
            const selected = point === active;
            const activate = () => setActiveKey(point.bucketStart);
            return (
              <g
                key={point.bucketStart}
                tabIndex={0}
                role="img"
                aria-label={point.tooltip}
                onFocus={activate}
                onMouseEnter={activate}
                onClick={activate}
                className={`series-chart-point${selected ? ' on' : ''}`}
              >
                <rect className="series-chart-hit" x={point.x - step / 2} y={top} width={step} height={height - top} />
                {kind === 'bar' && (
                  <rect
                    className="series-chart-bar"
                    x={point.x - barWidth / 2}
                    y={Math.min(point.y, baseline)}
                    width={barWidth}
                    height={Math.max(1, Math.abs(point.y - baseline))}
                    rx={2}
                  />
                )}
                {kind === 'area' && (selected || points.length === 1) && (
                  <circle className="series-chart-dot" cx={point.x} cy={point.y} r={4} />
                )}
                {point.axisLabel !== null && (
                  <text className="series-chart-axis" x={point.x} y={bottom + 24} textAnchor="middle">
                    {point.axisLabel}
                  </text>
                )}
              </g>
            );
          })}
          {previousLine && (
            <path d={previousLine} className="series-chart-previous-line" aria-hidden="true" />
          )}
          {previousLine && previous?.length && (points.length === 1 || previous.length === 1) ? (
            <circle className="series-chart-previous-dot" cx={plotted[0].x} cy={yAt(previous[0].value)} r={2} aria-hidden="true" />
          ) : null}
        </svg>
        <div className="series-chart-tooltip" style={{ left: tipX, width: tipWidth, top: tipY }} aria-hidden="true">
          {active.tooltip}
        </div>
      </div>
    </div>
  );
}

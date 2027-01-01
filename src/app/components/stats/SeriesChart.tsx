'use client';

import { useId, useState } from 'react';
import { useRiseIn } from '@/app/lib/motion';
import type { StatGroupBy, StatSeriesPoint } from '@/app/types/adminStatistics';
import { axisWidth, bucketLabel, dayLabel, lastIsPartial, PARTIAL_LABEL, todayIso, useChartWidth } from './chartParts';
import { niceScale } from './statFormat';
import '@/app/styles/components/stats/SeriesChart.css';

type ChartPoint = Pick<StatSeriesPoint, 'bucketStart' | 'bucketEnd'> & {
  /** null: mốc không có dữ liệu để tính, đường bị ngắt ở đó thay vì vẽ về 0. */
  value: number | null;
  /** Ghi thêm sau giá trị trong chú thích, ví dụ số câu trả lời của một tỉ lệ. */
  note?: string;
};

function axisLabel(point: ChartPoint, groupBy: StatGroupBy) {
  if (groupBy === 'month') return `${point.bucketStart.slice(5, 7)}/${point.bucketStart.slice(0, 4)}`;
  if (groupBy === 'week') return `${dayLabel(point.bucketStart)}–${dayLabel(point.bucketEnd)}`;
  return dayLabel(point.bucketStart);
}

const height = 270;
const top = 14;
const bottom = 236;

type Coordinate = { x: number; y: number };

const toPath = (points: Coordinate[]) =>
  points.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ');

/** Tách thành các đoạn liền nhau, ngắt ở mốc không có dữ liệu. */
function toRuns<T extends Coordinate & { value: number | null }>(points: T[]): T[][] {
  const runs: T[][] = [[]];
  for (const point of points) {
    if (point.value === null) runs.push([]);
    else runs[runs.length - 1].push(point);
  }
  return runs.filter((run) => run.length > 0);
}

/** Đoạn bắc qua khoảng trống giữa hai mốc có dữ liệu; vẽ nét đứt để không đọc nhầm là có số ở giữa. */
function toGapPath(points: (Coordinate & { value: number | null })[]): string | null {
  const runs = toRuns(points);
  return runs.slice(1).map((run, index) => toPath([runs[index][runs[index].length - 1], run[0]])).join(' ') || null;
}

export function chartLayout(
  width: number,
  points: ChartPoint[],
  groupBy: StatGroupBy,
  format: (n: number) => string,
  activeKey: string | null = null,
  previous?: ChartPoint[],
  today?: string,
  axisFormat: (n: number) => string = format,
) {
  if (!points.length) return null;

  const values = points.map((point) => point.value ?? 0);
  const previousValues = previous?.slice(0, points.length).map((point) => point.value) ?? [];
  const previousNumbers = previousValues.map((value) => value ?? 0);
  const currentMax = Math.max(...values);
  const max = Math.max(currentMax, ...previousNumbers);
  const min = Math.min(...values, ...previousNumbers);
  // Một bước chia cho cả hai phía của mức 0, theo phía dài hơn: phần âm nhỏ không sinh ra nhãn chồng nhau.
  const tickStep = niceScale(Math.max(max, -min)).ticks[1];
  const above = Math.max(0, Math.ceil(max / tickStep));
  const below = Math.max(0, Math.ceil(-min / tickStep));
  const upperSteps = above + below === 0 ? 1 : above;
  const ticks = Array.from({ length: below + upperSteps + 1 }, (_, index) => (index - below) * tickStep);
  const lower = ticks[0];
  const upper = ticks[ticks.length - 1];
  const left = axisWidth(ticks.map(axisFormat), width);
  const right = width - 8;
  const yAt = (value: number) => bottom - (value - lower) / (upper - lower) * (bottom - top);
  const baseline = yAt(0);
  const step = (right - left) / points.length;
  const barWidth = Math.min(40, step * 0.65);
  const labelWidth = groupBy === 'week' ? 82 : groupBy === 'month' ? 50 : 38;
  // Cộng 24px để nhãn ở mép dịch vào trong vẫn không chạm nhãn bên cạnh.
  const tickStride = Math.ceil((labelWidth + 24) / step);
  const partial = lastIsPartial(points, today);
  // Số trên cột: chỉ ghi khi số dài nhất vẫn vừa một cột, để các số không chồng nhau.
  const showValues = Math.max(...values.map((value) => axisFormat(value).length)) * 7.5 + 4 <= step;
  const valueText = ({ value, note }: Pick<ChartPoint, 'value' | 'note'>) =>
    (value === null ? 'chưa có dữ liệu' : `${format(value)}${note ? ` (${note})` : ''}`);
  const plotted = points.map((point, index) => {
    const x = left + (index + 0.5) * step;
    return {
      ...point,
      x,
      y: yAt(point.value ?? 0),
      labelX: Math.min(width - labelWidth / 2, Math.max(labelWidth / 2, x)),
      axisLabel: index % tickStride === 0 ? axisLabel(point, groupBy) : null,
      tooltip: `${bucketLabel(point)}: ${valueText(point)}`
        + (previous && index < previousValues.length ? ` · kỳ trước ${valueText(previous[index])}` : '')
        + (partial && index === points.length - 1 ? ` · chưa ${PARTIAL_LABEL[groupBy]}` : ''),
    };
  });
  const active = plotted.find((point) => point.bucketStart === activeKey)
    ?? plotted.find((point) => point.value === currentMax)
    ?? plotted[0];
  const complete = partial ? plotted.slice(0, -1) : plotted;
  const runs = toRuns(complete);
  const line = runs.map(toPath).join(' ');
  const partialLine = partial && plotted.length > 1 && plotted.slice(-2).every(({ value }) => value !== null) ? toPath(plotted.slice(-2)) : null;
  const gapLine = toGapPath(plotted);
  const previousPlotted = previousValues.map((value, index) => ({ value, x: plotted[index].x, y: yAt(value ?? 0) }));
  const previousLine = toRuns(previousPlotted).map(toPath).join(' ') || null;
  const previousGapLine = toGapPath(previousPlotted);
  // Có khoảng trống thì chấm từng mốc có dữ liệu, để phân biệt số thật với đoạn nối.
  const showDots = points.some(({ value }) => value === null);
  const previousDots = previousPlotted.length === 1 || points.length === 1 || previousValues.includes(null)
    ? previousPlotted.filter(({ value }) => value !== null) : [];
  const area = runs.filter((run) => run.length > 1)
    .map((run) => `${toPath(run)} L ${run[run.length - 1].x} ${baseline} L ${run[0].x} ${baseline} Z`).join(' ');

  return { left, right, ticks, yAt, baseline, step, barWidth, plotted, active, partial, line, partialLine, gapLine, previousLine, previousGapLine, previousDots, showDots, area, showValues };
}

export default function SeriesChart({
  points,
  previous,
  groupBy,
  format,
  axisFormat,
  kind = 'area',
  label,
  today = todayIso(),
}: {
  points: ChartPoint[];
  previous?: ChartPoint[];
  groupBy: StatGroupBy;
  format: (n: number) => string;
  /** Định dạng gọn cho trục (ví dụ '2 tr'); bỏ trống thì dùng `format`. */
  axisFormat?: (n: number) => string;
  kind?: 'area' | 'bar';
  label: string;
  /** Ngày hôm nay dạng yyyy-MM-dd, để biết mốc cuối đã hết kỳ chưa. */
  today?: string;
}) {
  const gradientId = useId();
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [width, setNode] = useChartWidth();
  const dataKey = points.map(({ bucketStart, bucketEnd, value }) => `${bucketStart}/${bucketEnd}/${value}`).join('|');
  const chartRef = useRiseIn<HTMLDivElement>('.series-chart-plot', [dataKey, groupBy, kind]);

  const layout = chartLayout(width, points, groupBy, format, activeKey, previous, today, axisFormat);
  if (!layout) return <p className="series-chart-empty">Không có dữ liệu</p>;
  const { left, right, ticks, yAt, baseline, step, barWidth, plotted, active, partial, line, partialLine, gapLine, previousLine, previousGapLine, previousDots, showDots, area, showValues } = layout;
  // Cột cuối bằng 0 thì không có gì để chú thích.
  const partialLegend = partial && (kind === 'area' || plotted[plotted.length - 1].value !== 0);

  return (
    <div className="series-chart" ref={chartRef}>
      {(previousLine || partialLegend || (kind === 'area' && gapLine)) && (
        <div className="series-chart-legend">
          {(previousLine || kind === 'area') && <span><span aria-hidden="true" />Kỳ này</span>}
          {partialLegend && <span><span className={kind === 'bar' ? 'is-partial-bar' : 'is-partial'} aria-hidden="true" />Chưa {PARTIAL_LABEL[groupBy]}</span>}
          {kind === 'area' && (gapLine || previousGapLine) && <span><span className="is-gap" aria-hidden="true" />Qua mốc chưa có dữ liệu</span>}
          {previousLine && <span><span className="is-previous" aria-hidden="true" />Kỳ trước</span>}
        </div>
      )}
      <p className="series-chart-readout" aria-hidden="true">{active.tooltip}</p>
      <div className="series-chart-plot" ref={setNode}>
        <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMinYMin slice" role="group" aria-label={label}>
          {kind === 'area' && (
            <defs>
              <linearGradient id={gradientId} x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-main)" stopOpacity="0.22" />
                <stop offset="100%" stopColor="var(--chart-main)" stopOpacity="0.03" />
              </linearGradient>
            </defs>
          )}
          {ticks.map((tick) => (
            <g key={tick}>
              <line className={`series-chart-grid${tick === 0 ? ' is-zero' : ''}`} x1={left} x2={right} y1={yAt(tick)} y2={yAt(tick)} />
              <text className="series-chart-axis" x={left - 8} y={yAt(tick) + 4} textAnchor="end">{(axisFormat ?? format)(tick)}</text>
            </g>
          ))}
          {kind === 'area' && <line className="series-chart-guide" x1={active.x} x2={active.x} y1={top} y2={bottom} />}
          {previousLine && (
            <path d={previousLine} className="series-chart-previous-line" aria-hidden="true" />
          )}
          {previousGapLine && <path d={previousGapLine} className="series-chart-gap-line is-previous" aria-hidden="true" />}
          {previousDots.map(({ x, y }) => (
            <circle key={x} className="series-chart-previous-dot" cx={x} cy={y} r={3} aria-hidden="true" />
          ))}
          {kind === 'area' && (
            <>
              <path d={area} fill={`url(#${gradientId})`} />
              {gapLine && <path d={gapLine} className="series-chart-gap-line" />}
              <path d={line} className="series-chart-line" />
              {partialLine && <path d={partialLine} className="series-chart-partial-line" />}
            </>
          )}
          {plotted.map((point, index) => {
            const selected = point === active;
            const unfinished = partial && index === plotted.length - 1;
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
                className={`series-chart-point${selected ? ' on' : ''}${unfinished ? ' is-partial' : ''}`}
              >
                <rect className="series-chart-hit" x={point.x - step / 2} y={top} width={step} height={height - top} />
                {kind === 'bar' && !!point.value && (
                  <>
                    <rect
                      className="series-chart-bar"
                      x={point.x - barWidth / 2}
                      y={Math.min(point.y, baseline - 2)}
                      width={barWidth}
                      height={Math.max(2, Math.abs(point.y - baseline))}
                      rx={2}
                    />
                    {showValues && (
                      <text className="series-chart-value" x={point.x} y={Math.max(11, Math.min(point.y, baseline - 2) - 5)} textAnchor="middle">
                        {(axisFormat ?? format)(point.value)}
                      </text>
                    )}
                  </>
                )}
                {kind === 'area' && point.value !== null && (selected || unfinished || showDots) && (
                  <circle className="series-chart-dot" cx={point.x} cy={point.y} r={selected ? 5 : 4} />
                )}
                {point.axisLabel !== null && (
                  <text className="series-chart-axis" x={point.labelX} y={bottom + 24} textAnchor="middle">
                    {point.axisLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

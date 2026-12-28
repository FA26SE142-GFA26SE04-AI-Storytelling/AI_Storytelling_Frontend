'use client';

import { useState } from 'react';
import { axisWidth, bucketLabel, dayLabel, lastIsPartial, PARTIAL_LABEL, todayIso, useChartWidth } from './chartParts';
import { count, money, niceScale, shortMoney } from './statFormat';
import type { StatGroupBy } from '@/app/types/adminStatistics';
import '@/app/styles/components/stats/SeriesChart.css';

export type RevenuePoint = {
  bucketStart: string;
  bucketEnd: string;
  revenue: number;
  paidTransactions: number;
};

type Box = { x1: number; x2: number; y1: number; y2: number };

const height = 300;
const top = 26;
const bottom = 262;
/** Từ bề rộng này mới đủ chỗ ghi tổng tiền ở cuối đường. */
const END_LABEL_MIN_WIDTH = 560;

const runningTotals = (values: number[]) => {
  let total = 0;
  return values.map((value) => (total += value));
};

const overlaps = (a: Box, b: Box) => a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2;

const axisLabel = ({ bucketStart }: RevenuePoint, groupBy: StatGroupBy) =>
  groupBy === 'month' ? `${bucketStart.slice(5, 7)}/${bucketStart.slice(0, 4)}` : dayLabel(bucketStart);

/** Tổng cộng dồn của kỳ trước theo từng mốc của kỳ này; mốc dư ra (tháng dài hơn) dồn vào mốc cuối để giữ đúng tổng. */
function previousTotals(previous: RevenuePoint[], length: number) {
  const totals = runningTotals(previous.map(({ revenue }) => revenue));
  const last = totals[totals.length - 1] ?? 0;
  return Array.from({ length }, (_, index) => (index === length - 1 ? last : totals[index] ?? last));
}

export function cumulativeLayout(
  width: number,
  points: RevenuePoint[],
  previous: RevenuePoint[] | null | undefined,
  groupBy: StatGroupBy,
  today: string,
) {
  // Ngày chưa tới thì chưa có số: đường kỳ này dừng ở hôm nay.
  const reached = Math.max(1, points.filter(({ bucketStart }) => bucketStart <= today).length);
  const totals = runningTotals(points.slice(0, reached).map(({ revenue }) => revenue));
  const before = previous?.length ? previousTotals(previous, points.length) : null;
  const scale = niceScale(Math.max(...totals, ...(before ?? [])));
  const left = axisWidth(scale.ticks.map(shortMoney), width);
  const showEndLabels = width >= END_LABEL_MIN_WIDTH;
  const right = width - (showEndLabels ? 100 : 8);
  const step = (right - left) / points.length;
  const xAt = (index: number) => left + (index + 0.5) * step;
  const yAt = (value: number) => bottom - (value / scale.top) * (bottom - top);
  const endX = reached === points.length ? right : xAt(reached - 1) + step / 2;
  const stepPath = (values: number[], end: number) =>
    `M ${left} ${bottom} ${values.map((value, index) => `H ${xAt(index)} V ${yAt(value)}`).join(' ')} H ${end}`;

  // Nhãn "+99k" đặt phía trên bên trái chấm, vướng thì xuống dưới bên phải, vẫn vướng thì bỏ (xem ở dòng chi tiết).
  const taken: Box[] = scale.ticks.map((tick) => ({ x1: 0, x2: left - 6, y1: yAt(tick) - 8, y2: yAt(tick) + 6 }));
  const dots = totals.flatMap((total, index) => (points[index].revenue > 0 ? [{ index, total, x: xAt(index), y: yAt(total) }] : []));
  taken.push(...dots.map(({ x, y }) => ({ x1: x - 5, x2: x + 5, y1: y - 5, y2: y + 5 })));
  const steps = dots.map((dot) => {
    const text = `+${shortMoney(points[dot.index].revenue)}`;
    const size = text.length * 7.5;
    const places = [
      { anchor: 'end' as const, textX: dot.x - 7, textY: dot.y - 8, x1: dot.x - 7 - size, x2: dot.x - 7 },
      { anchor: 'start' as const, textX: dot.x + 8, textY: dot.y + 17, x1: dot.x + 8, x2: dot.x + 8 + size },
    ];
    const place = places.find(({ x1, x2, textY }) => {
      const box = { x1, x2, y1: textY - 11, y2: textY + 3 };
      return x1 >= 0 && x2 <= right && box.y2 < bottom && !taken.some((other) => overlaps(box, other));
    });
    if (place) taken.push({ x1: place.x1, x2: place.x2, y1: place.textY - 11, y2: place.textY + 3 });
    return { ...dot, label: place ? { text, anchor: place.anchor, x: place.textX, y: place.textY } : null };
  });

  const total = totals[totals.length - 1];
  const previousTotal = before?.[before.length - 1] ?? null;
  return {
    left, right, step, xAt, yAt, endX, reached, totals, before, steps, total, previousTotal, showEndLabels,
    ticks: scale.ticks,
    line: stepPath(totals, endX),
    previousLine: before && stepPath(before, right),
    // Hai đường kết thúc sát nhau thì chỉ ghi kỳ này; kỳ trước đã có ở chú giải.
    showPreviousEnd: previousTotal !== null && Math.abs(yAt(previousTotal) - yAt(total)) >= 36,
    labelStride: Math.max(1, Math.ceil((groupBy === 'month' ? 62 : 44) / step)),
  };
}

export default function RevenueCumulativeChart({ points, previous, groupBy, today = todayIso() }: {
  points: RevenuePoint[];
  previous?: RevenuePoint[] | null;
  groupBy: StatGroupBy;
  /** Ngày hôm nay dạng yyyy-MM-dd, để biết đường kỳ này dừng ở đâu. */
  today?: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [width, setNode] = useChartWidth();
  if (!points.length) return <p className="series-chart-empty">Không có dữ liệu</p>;

  const layout = cumulativeLayout(width, points, previous, groupBy, today);
  const { left, right, step, xAt, yAt, endX, reached, totals, before, steps, total, previousTotal } = layout;
  const active = activeIndex !== null && activeIndex < reached ? activeIndex : reached - 1;
  const shown = points.slice(0, reached);
  const partial = lastIsPartial(shown, today);
  const detail = (index: number) => {
    const { revenue, paidTransactions } = points[index];
    return `${bucketLabel(points[index])}: ${revenue > 0 ? `+${money(revenue)} · ${count(paidTransactions)} giao dịch` : 'không có giao dịch'}`
      + ` · cộng dồn ${money(totals[index])}`
      + (before ? ` · kỳ trước ${money(before[index])}` : '')
      + (partial && index === reached - 1 ? ` · chưa ${PARTIAL_LABEL[groupBy]}` : '');
  };

  return (
    <div className="revenue-cumulative-chart">
      <div className="series-chart-legend">
        <span><span aria-hidden="true" />Doanh thu cộng dồn từ đầu kỳ</span>
        {before && <span><span className="is-previous" aria-hidden="true" />Kỳ trước</span>}
      </div>
      <p className="series-chart-readout" aria-hidden="true">{detail(active)}</p>
      <div className="series-chart-plot" ref={setNode}>
        <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMinYMin slice" role="group" aria-label="Biểu đồ doanh thu cộng dồn">
          {layout.ticks.map((tick) => (
            <g key={tick}>
              <line className={`series-chart-grid${tick === 0 ? ' is-zero' : ''}`} x1={left} x2={right} y1={yAt(tick)} y2={yAt(tick)} />
              <text className="series-chart-axis" x={left - 8} y={yAt(tick) + 4} textAnchor="end">{shortMoney(tick)}</text>
            </g>
          ))}
          <line className="series-chart-guide" x1={xAt(active)} x2={xAt(active)} y1={top} y2={bottom} />
          {layout.previousLine && <path className="series-chart-previous-line" d={layout.previousLine} />}
          <path className="revenue-cumulative-area" d={`${layout.line} V ${bottom} Z`} />
          <path className="series-chart-line" d={layout.line} />
          {steps.map(({ index, x, y, label }) => (
            <g key={index} className="revenue-cumulative-step">
              {(step >= 9 || index === active) && <circle className="series-chart-dot" cx={x} cy={y} r={index === active ? 6 : 5} />}
              {label && <text className="revenue-cumulative-value" x={label.x} y={label.y} textAnchor={label.anchor}>{label.text}</text>}
            </g>
          ))}
          {layout.showEndLabels && (
            <>
              <text className="revenue-cumulative-value" x={endX + 8} y={yAt(total) + 1}>{money(total)}</text>
              <text className="series-chart-axis" x={endX + 8} y={yAt(total) + 17}>Kỳ này</text>
              {layout.showPreviousEnd && previousTotal !== null && (
                <>
                  <text className="series-chart-axis" x={right + 8} y={yAt(previousTotal) - 3}>{money(previousTotal)}</text>
                  <text className="series-chart-axis" x={right + 8} y={yAt(previousTotal) + 12}>Kỳ trước</text>
                </>
              )}
            </>
          )}
          {points.map((point, index) => index % layout.labelStride === 0 && (
            <text key={point.bucketStart} className="series-chart-axis" x={xAt(index)} y={bottom + 22} textAnchor="middle">{axisLabel(point, groupBy)}</text>
          ))}
          {shown.map((point, index) => (
            // Bấm chuột không giữ focus để không hiện khung viền; bàn phím vẫn đi được từng mốc.
            <g key={point.bucketStart} role="img" tabIndex={0} aria-label={detail(index)} className="series-chart-point"
              onMouseDown={(event) => event.preventDefault()}
              onFocus={() => setActiveIndex(index)} onMouseEnter={() => setActiveIndex(index)} onClick={() => setActiveIndex(index)}>
              <rect className="series-chart-hit" x={xAt(index) - step / 2} y={top} width={step} height={bottom - top} />
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { axisWidth, bucketLabel, dayLabel, lastIsPartial, PARTIAL_LABEL, todayIso, useChartWidth } from './chartParts';
import { count, money, niceScale, shortMoney } from './statFormat';
import type { StatGroupBy } from '@/app/types/adminStatistics';
import '@/app/styles/components/stats/SeriesChart.css';

export type RevenueTransactionPoint = {
  bucketStart: string;
  bucketEnd: string;
  revenue: number;
  paidTransactions: number;
};

const height = 300;
/** Chừa chỗ phía trên cột cao nhất cho hai dòng số. */
const top = 44;
const bottom = 262;

const isMonday = (date: string) => new Date(date).getUTCDay() === 1;

const sumPoints = (points: RevenueTransactionPoint[]): RevenueTransactionPoint => ({
  bucketStart: points[0].bucketStart,
  bucketEnd: points[points.length - 1].bucketEnd,
  revenue: points.reduce((total, { revenue }) => total + revenue, 0),
  paidTransactions: points.reduce((total, { paidTransactions }) => total + paidTransactions, 0),
});

/** Kỳ dài mà chưa tới nửa số ngày có giao dịch thì gộp theo tuần (thứ Hai tới Chủ nhật); còn lại trả null. */
export function mergeSparseDays(days: RevenueTransactionPoint[], previous?: RevenueTransactionPoint[] | null) {
  const busyDays = days.filter(({ paidTransactions }) => paidTransactions > 0).length;
  if (days.length <= 14 || busyDays * 2 >= days.length) return null;

  const starts = days.flatMap(({ bucketStart }, index) => (index === 0 || isMonday(bucketStart) ? [index] : []));
  // Kỳ trước cắt theo đúng vị trí ngày của kỳ này để mỗi cột so với cùng số ngày.
  const merge = (points: RevenueTransactionPoint[]) => starts
    .map((start, index) => points.slice(start, starts[index + 1]))
    .filter((week) => week.length > 0)
    .map(sumPoints);
  return { points: merge(days), previous: previous ? merge(previous) : previous };
}

function labelDate({ bucketStart, bucketEnd }: RevenueTransactionPoint, groupBy: StatGroupBy, showRange: boolean) {
  if (groupBy === 'month') return `${bucketStart.slice(5, 7)}/${bucketStart.slice(0, 4)}`;
  return showRange && bucketStart !== bucketEnd ? `${dayLabel(bucketStart)} – ${dayLabel(bucketEnd)}` : dayLabel(bucketStart);
}

export function revenueChartLayout(width: number, points: RevenueTransactionPoint[], groupBy: StatGroupBy = 'day') {
  const revenues = points.map(({ revenue }) => revenue);
  const highest = Math.max(...revenues);
  const revenue = niceScale(highest);
  const left = axisWidth(revenue.ticks.map(shortMoney), width);
  const right = width - 8;
  const step = (right - left) / points.length;
  // Đủ chỗ mới ghi số trên cột; hẹp hơn thì xem ở dòng chi tiết phía trên biểu đồ.
  const showValues = step >= 40;
  const longCounts = step >= 84;
  return {
    left,
    right,
    step,
    barWidth: Math.min(72, step * 0.66),
    showValues,
    longCounts,
    labelStride: longCounts ? 1 : Math.max(1, Math.ceil((groupBy === 'month' ? 62 : 40) / step)),
    revenue,
    defaultIndex: revenues.indexOf(highest),
  };
}

export default function RevenueTransactionsChart({
  points: rawPoints,
  previous: rawPrevious,
  groupBy: rawGroupBy,
  autoGroup = false,
  today = todayIso(),
}: {
  points: RevenueTransactionPoint[];
  previous?: RevenueTransactionPoint[] | null;
  groupBy: StatGroupBy;
  /** Ô "Xem theo" để Tự động: được gộp theo tuần khi ít giao dịch. */
  autoGroup?: boolean;
  /** Ngày hôm nay dạng yyyy-MM-dd, để biết mốc cuối đã hết kỳ chưa. */
  today?: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [width, setNode] = useChartWidth();
  if (!rawPoints.length) return <p className="series-chart-empty">Không có dữ liệu</p>;

  const merged = autoGroup && rawGroupBy === 'day' ? mergeSparseDays(rawPoints, rawPrevious) : null;
  const { points, previous } = merged ?? { points: rawPoints, previous: rawPrevious };
  const groupBy = merged ? 'week' : rawGroupBy;

  const { left, right, step, barWidth, showValues, longCounts, labelStride, revenue, defaultIndex } = revenueChartLayout(width, points, groupBy);
  const yAt = (value: number) => bottom - (value / revenue.top) * (bottom - top);
  const activePointIndex = activeIndex !== null && activeIndex < points.length ? activeIndex : defaultIndex;
  const partialIndex = lastIsPartial(points, today) ? points.length - 1 : -1;
  const partialText = `chưa ${PARTIAL_LABEL[groupBy]}`;
  const tooltip = (point: RevenueTransactionPoint, index: number) => {
    const previousPoint = previous?.[index];
    return `${bucketLabel(point)}: ${money(point.revenue)} · ${count(point.paidTransactions)} giao dịch`
      + (previousPoint ? ` · kỳ trước ${money(previousPoint.revenue)} · ${count(previousPoint.paidTransactions)} giao dịch` : '')
      + (index === partialIndex ? ` · ${partialText}` : '');
  };
  const countText = (point: RevenueTransactionPoint, index: number) => {
    if (point.paidTransactions > 0) return `${count(point.paidTransactions)} ${longCounts ? 'giao dịch' : 'GD'}`;
    return index === partialIndex && longCounts ? partialText : null;
  };

  return (
    <div className="revenue-transactions-chart">
      {(merged || (partialIndex >= 0 && points[partialIndex].revenue > 0) || (showValues && !longCounts)) && (
        <div className="series-chart-legend">
          {merged && <span>Ít giao dịch nên gộp theo tuần. Muốn xem từng ngày, chọn &quot;Ngày&quot; ở ô Xem theo.</span>}
          {partialIndex >= 0 && points[partialIndex].revenue > 0
            && <span><span className="is-partial-bar" aria-hidden="true" />Chưa {PARTIAL_LABEL[groupBy]}</span>}
          {showValues && !longCounts && <span>GD: giao dịch</span>}
        </div>
      )}
      <p className="series-chart-readout" aria-hidden="true">{tooltip(points[activePointIndex], activePointIndex)}</p>
      <div className="series-chart-plot" ref={setNode}>
        <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMinYMin slice" role="group" aria-label="Biểu đồ doanh thu và giao dịch đã thanh toán">
          {revenue.ticks.map((tick) => (
            <g key={tick}>
              <line className={`series-chart-grid${tick === 0 ? ' is-zero' : ''}`} x1={left} x2={right} y1={yAt(tick)} y2={yAt(tick)} />
              <text className="series-chart-axis" x={left - 8} y={yAt(tick) + 4} textAnchor="end">{shortMoney(tick)}</text>
            </g>
          ))}
          {points.map((point, index) => {
            const x = left + (index + 0.5) * step;
            const y = yAt(point.revenue);
            const sub = countText(point, index);
            return <g key={`${point.bucketStart}-${index}`} role="img" tabIndex={0}
              aria-label={tooltip(point, index)}
              onFocus={() => setActiveIndex(index)} onMouseEnter={() => setActiveIndex(index)} onClick={() => setActiveIndex(index)}
              className={`revenue-transactions-point${activePointIndex === index ? ' on' : ''}${index === partialIndex ? ' is-partial' : ''}`}>
              <rect className="series-chart-hit" x={x - step / 2} y={0} width={step} height={bottom} />
              {/* Giá trị 0 thì cột cao 0 (không vẽ gì); giá trị nhỏ vẫn cao ít nhất 1px để thấy được. */}
              <rect className="revenue-transactions-bar" x={x - barWidth / 2} y={y} width={barWidth}
                height={y < bottom ? Math.max(1, bottom - y) : 0} rx={Math.min(4, barWidth / 3)} />
              {showValues && <text className="revenue-transactions-value" x={x} y={y - (sub ? 22 : 8)} textAnchor="middle">{point.revenue === 0 ? '0 đ' : shortMoney(point.revenue)}</text>}
              {showValues && sub && <text className="series-chart-axis" x={x} y={y - 7} textAnchor="middle">{sub}</text>}
              {index % labelStride === 0 && <text className="series-chart-axis" x={x} y={bottom + 22} textAnchor="middle">{labelDate(point, groupBy, longCounts)}</text>}
            </g>;
          })}
        </svg>
      </div>
      <table className="revenue-transactions-sr">
        <caption>Tóm tắt doanh thu và giao dịch theo thời gian</caption>
        <thead><tr><th>Thời gian</th><th>Doanh thu</th><th>Giao dịch đã thanh toán</th></tr></thead>
        <tbody>{points.map((point, index) => <tr key={`${point.bucketStart}-${index}`}>
          <th scope="row">{labelDate(point, groupBy, true)}</th><td>{money(point.revenue)}</td><td>{count(point.paidTransactions)}</td>
        </tr>)}</tbody>
      </table>
    </div>
  );
}

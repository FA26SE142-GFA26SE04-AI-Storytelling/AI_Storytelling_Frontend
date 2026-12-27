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

const height = 356;
/** Hai khung xếp trên dưới, chung trục ngày; mỗi khung một trục số nên không phải so hai thang đo. */
const revenueArea = { title: 14, top: 32, bottom: 208 };
const transactionsArea = { title: 240, top: 256, bottom: 322 };

function labelDate(date: string, groupBy: StatGroupBy) {
  return groupBy === 'month' ? `${date.slice(5, 7)}/${date.slice(0, 4)}` : dayLabel(date);
}

export function revenueChartLayout(width: number, points: RevenueTransactionPoint[]) {
  const revenues = points.map(({ revenue }) => revenue);
  const highest = Math.max(...revenues);
  const revenue = niceScale(highest);
  const transactions = niceScale(Math.max(...points.map(({ paidTransactions }) => paidTransactions)));
  const left = axisWidth([...revenue.ticks.map(shortMoney), count(transactions.top)], width);
  const right = width - 8;
  const step = (right - left) / points.length;
  return {
    left,
    right,
    step,
    barWidth: Math.min(48, step * 0.66),
    labelStride: Math.max(1, Math.ceil(62 / step)),
    revenue,
    transactions,
    defaultIndex: revenues.indexOf(highest),
  };
}

export default function RevenueTransactionsChart({
  points,
  previous,
  groupBy,
  today = todayIso(),
}: {
  points: RevenueTransactionPoint[];
  previous?: RevenueTransactionPoint[] | null;
  groupBy: StatGroupBy;
  /** Ngày hôm nay dạng yyyy-MM-dd, để biết mốc cuối đã hết kỳ chưa. */
  today?: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [width, setNode] = useChartWidth();
  if (!points.length) return <p className="series-chart-empty">Không có dữ liệu</p>;

  const { left, right, step, barWidth, labelStride, revenue, transactions, defaultIndex } = revenueChartLayout(width, points);
  const yIn = (area: typeof revenueArea, top: number) => (value: number) => area.bottom - (value / top) * (area.bottom - area.top);
  const yRevenue = yIn(revenueArea, revenue.top);
  const yTransactions = yIn(transactionsArea, transactions.top);
  const activePointIndex = activeIndex !== null && activeIndex < points.length ? activeIndex : defaultIndex;
  const xAt = (index: number) => left + (index + 0.5) * step;
  const partialIndex = lastIsPartial(points, today) ? points.length - 1 : -1;
  const tooltip = (point: RevenueTransactionPoint, index: number) => {
    const previousPoint = previous?.[index];
    return `${bucketLabel(point)}: ${money(point.revenue)} · ${count(point.paidTransactions)} giao dịch`
      + (previousPoint ? ` · kỳ trước ${money(previousPoint.revenue)} · ${count(previousPoint.paidTransactions)} giao dịch` : '')
      + (index === partialIndex ? ` · chưa ${PARTIAL_LABEL[groupBy]}` : '');
  };

  return (
    <div className="revenue-transactions-chart">
      {partialIndex >= 0 && (
        <div className="series-chart-legend">
          <span><span className="is-partial-bar" aria-hidden="true" />Chưa {PARTIAL_LABEL[groupBy]}</span>
        </div>
      )}
      <p className="series-chart-readout" aria-hidden="true">{tooltip(points[activePointIndex], activePointIndex)}</p>
      <div className="series-chart-plot" ref={setNode}>
        <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMinYMin slice" role="group" aria-label="Biểu đồ doanh thu và giao dịch đã thanh toán">
          <text className="series-chart-panel-title" x={0} y={revenueArea.title}>Doanh thu</text>
          <text className="series-chart-panel-title" x={0} y={transactionsArea.title}>Số giao dịch</text>
          {revenue.ticks.map((tick) => (
            <g key={`r${tick}`}>
              <line className={`series-chart-grid${tick === 0 ? ' is-zero' : ''}`} x1={left} x2={right} y1={yRevenue(tick)} y2={yRevenue(tick)} />
              <text className="series-chart-axis" x={left - 8} y={yRevenue(tick) + 4} textAnchor="end">{shortMoney(tick)}</text>
            </g>
          ))}
          {/* Khung dưới thấp nên chỉ ghi hai mức đầu và cuối. */}
          {[0, transactions.top].map((tick) => (
            <g key={`t${tick}`}>
              <line className={`series-chart-grid${tick === 0 ? ' is-zero' : ''}`} x1={left} x2={right} y1={yTransactions(tick)} y2={yTransactions(tick)} />
              <text className="series-chart-axis" x={left - 8} y={yTransactions(tick) + 4} textAnchor="end">{count(tick)}</text>
            </g>
          ))}
          {points.map((point, index) => {
            const x = xAt(index);
            // Giá trị 0 thì cột cao 0 (không vẽ gì); giá trị nhỏ vẫn cao ít nhất 1px để thấy được.
            const bar = (y: number, base: number) => ({
              x: x - barWidth / 2, y, width: barWidth, height: y < base ? Math.max(1, base - y) : 0, rx: Math.min(3, barWidth / 3),
            });
            return <g key={`${point.bucketStart}-${index}`} role="img" tabIndex={0}
              aria-label={tooltip(point, index)}
              onFocus={() => setActiveIndex(index)} onMouseEnter={() => setActiveIndex(index)} onClick={() => setActiveIndex(index)}
              className={`revenue-transactions-point${activePointIndex === index ? ' on' : ''}${index === partialIndex ? ' is-partial' : ''}`}>
              <rect className="series-chart-hit" x={x - step / 2} y={revenueArea.top} width={step} height={transactionsArea.bottom - revenueArea.top} />
              <rect className="revenue-transactions-bar" {...bar(yRevenue(point.revenue), revenueArea.bottom)} />
              <rect className="revenue-transactions-count-bar" {...bar(yTransactions(point.paidTransactions), transactionsArea.bottom)} />
              {index % labelStride === 0 && <text className="series-chart-axis" x={x} y={transactionsArea.bottom + 22} textAnchor="middle">{labelDate(point.bucketStart, groupBy)}</text>}
            </g>;
          })}
        </svg>
      </div>
      <table className="revenue-transactions-sr">
        <caption>Tóm tắt doanh thu và giao dịch theo thời gian</caption>
        <thead><tr><th>Ngày</th><th>Doanh thu</th><th>Giao dịch đã thanh toán</th></tr></thead>
        <tbody>{points.map((point, index) => <tr key={`${point.bucketStart}-${index}`}>
          <th scope="row">{labelDate(point.bucketStart, groupBy)}</th><td>{money(point.revenue)}</td><td>{count(point.paidTransactions)}</td>
        </tr>)}</tbody>
      </table>
    </div>
  );
}

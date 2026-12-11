'use client';

import { useState } from 'react';
import { count, money, shortMoney } from './statFormat';
import type { StatGroupBy } from '@/app/types/adminStatistics';
import '@/app/styles/components/stats/SeriesChart.css';

export type RevenueTransactionPoint = {
  bucketStart: string;
  bucketEnd: string;
  revenue: number;
  paidTransactions: number;
};

const width = 760;
const height = 270;
const left = 76;
const right = 714;
const top = 50;
const bottom = 231;

function labelDate(date: string, groupBy: StatGroupBy) {
  if (groupBy === 'month') return `${date.slice(5, 7)}/${date.slice(0, 4)}`;
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

function fullDate(date: string) {
  return `${labelDate(date, 'day')}/${date.slice(0, 4)}`;
}

function niceMaximum(value: number) {
  const raw = Math.max(1, value);
  const step = 10 ** Math.floor(Math.log10(raw / 4 || 1));
  return Math.ceil(raw / (step || 1)) * (step || 1);
}

export default function RevenueTransactionsChart({
  points,
  previous,
  groupBy,
}: {
  points: RevenueTransactionPoint[];
  previous?: RevenueTransactionPoint[] | null;
  groupBy: StatGroupBy;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  if (!points.length) return <p className="series-chart-empty">Không có dữ liệu</p>;

  const revenueMax = niceMaximum(Math.max(...points.map(({ revenue }) => revenue)));
  const transactionsMax = niceMaximum(Math.max(...points.map(({ paidTransactions }) => paidTransactions)));
  const yRevenue = (value: number) => bottom - (value / revenueMax) * (bottom - top);
  const yTransactions = (value: number) => bottom - (value / transactionsMax) * (bottom - top);
  const step = (right - left) / points.length;
  const active = points[activeIndex ?? 0] ?? points[0];
  const activePointIndex = activeIndex ?? 0;
  const xAt = (index: number) => left + (index + 0.5) * step;
  const line = points.map((point, index) => `${index ? 'L' : 'M'} ${xAt(index)} ${yTransactions(point.paidTransactions)}`).join(' ');
  const tooltip = (point: RevenueTransactionPoint, index: number) => {
    const label = point.bucketStart === point.bucketEnd
      ? fullDate(point.bucketStart)
      : `${fullDate(point.bucketStart)} – ${fullDate(point.bucketEnd)}`;
    const previousPoint = previous?.[index];
    return `${label}: ${money(point.revenue)} · ${count(point.paidTransactions)} giao dịch`
      + (previousPoint ? ` · kỳ trước ${money(previousPoint.revenue)} · ${count(previousPoint.paidTransactions)} giao dịch` : '');
  };

  return (
    <div className="revenue-transactions-chart">
      <div className="series-chart-legend" aria-label="Chú giải biểu đồ">
        <span><span className="revenue-transactions-legend-bar" aria-hidden="true" />Doanh thu</span>
        <span><span className="revenue-transactions-legend-line" aria-hidden="true" />Giao dịch</span>
      </div>
      <div className="series-chart-plot">
        <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMinYMin slice" role="group" aria-label="Biểu đồ doanh thu và giao dịch đã thanh toán">
          {[0, 1, 2, 3, 4].map((index) => {
            const revenue = (revenueMax / 4) * index;
            const transactions = (transactionsMax / 4) * index;
            const y = bottom - ((bottom - top) / 4) * index;
            return <g key={index}>
              <line className="series-chart-grid" x1={left} x2={right} y1={y} y2={y} />
              <text className="series-chart-axis" x={left - 8} y={y + 4} textAnchor="end">{shortMoney(revenue)}</text>
              <text className="series-chart-axis" x={right + 8} y={y + 4}>{count(transactions)}</text>
            </g>;
          })}
          {points.map((point, index) => {
            const x = xAt(index);
            const selected = activePointIndex === index;
            return <g key={`${point.bucketStart}-${index}`} role="img" tabIndex={0}
              aria-label={tooltip(point, index)}
              onFocus={() => setActiveIndex(index)} onMouseEnter={() => setActiveIndex(index)}
              className={`revenue-transactions-point${selected ? ' on' : ''}`}>
              <rect className="series-chart-hit" x={x - step / 2} y={top} width={step} height={height - top} />
              <rect className="revenue-transactions-bar" x={x - Math.min(32, step * 0.28)} y={yRevenue(point.revenue)}
                width={Math.min(32, step * 0.56)} height={Math.max(1, bottom - yRevenue(point.revenue))} rx={2} />
              {index % Math.max(1, Math.ceil(62 / step)) === 0 && <text className="series-chart-axis" x={x} y={bottom + 24} textAnchor="middle">{labelDate(point.bucketStart, groupBy)}</text>}
            </g>;
          })}
          <path className="revenue-transactions-line" d={line} />
          {points.map((point, index) => <circle key={`${point.bucketStart}-dot`} className="revenue-transactions-dot"
            cx={xAt(index)} cy={yTransactions(point.paidTransactions)} r={4} aria-hidden="true" />)}
        </svg>
        <div className="series-chart-tooltip" aria-hidden="true" style={{ left: Math.max(0, Math.min(width - 250, xAt(activePointIndex) - 125)), width: 250, top: Math.max(0, yRevenue(active.revenue) - 39) }}>
          {tooltip(active, activePointIndex)}
        </div>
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

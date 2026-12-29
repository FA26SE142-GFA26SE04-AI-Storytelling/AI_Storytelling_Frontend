import type { GoTo } from '@/app/features/staff/adminTodo';
import { useState, type JSX, type ReactNode } from 'react';
import KpiCard from '@/app/components/stats/KpiCard';
import type { StatDetail } from '@/app/components/stats/StatDetailButton';
import StatsEmpty from '@/app/components/stats/StatsEmpty';
import type { StatsFilterValue } from '@/app/components/stats/StatsFilterBar';
import { useRiseIn } from '@/app/lib/motion';
import { previousLabel } from '@/app/lib/statPeriods';
import { lastIsPartial, todayIso } from '@/app/components/stats/chartParts';
import SeriesChart from '@/app/components/stats/SeriesChart';
import type { AdminStatsBase, StatGroupBy, StatsMeta, StatSeriesPoint } from '@/app/types/adminStatistics';
import {
  CARD_SERIES_KEY, chartNote, chartValue, formatAxis, formatMetric, INVERT_KEYS, isAllZero, NO_TREND_KEYS, periodTotal, POINT_KEYS, SUMMARY_LABEL,
} from './statLabels';

export default function StatsSeriesSection<K extends string>({
  series,
  previousSeries,
  summary,
  groupBy,
  metrics,
  metric,
  onMetric,
  format,
  labels,
  renderSeries,
  wide = false,
}: {
  series: StatSeriesPoint[];
  previousSeries?: StatSeriesPoint[] | null;
  /** Số của cả kỳ, để ghi tổng trên biểu đồ. */
  summary: AdminStatsBase['summary'];
  groupBy: StatGroupBy;
  metrics: readonly K[];
  metric: K;
  onMetric: (key: K) => void;
  format: (key: K) => (value: number) => string;
  labels?: Partial<Record<K, string>>;
  renderSeries?: (metric: K) => ReactNode;
  /** Không có khối bên cạnh thì biểu đồ chiếm trọn hàng. */
  wide?: boolean;
}): JSX.Element {
  // Số đếm từng mốc rời nhau nên vẽ cột; tỉ lệ vẽ đường và so được từng mốc với kỳ trước.
  const isRate = POINT_KEYS.has(metric);
  const custom = renderSeries?.(metric);
  const total = custom ? null : periodTotal(metric, summary);
  return (
    <section className={`pane admin-stats-section admin-stats-series${wide ? ' admin-stats-full' : ''}`}>
      <h3 className="sec-h">Biểu đồ theo thời gian</h3>
      <div className="seg" role="group" aria-label="Chỉ số biểu đồ">
        {metrics.map((key) => (
          <button
            key={key}
            type="button"
            className={metric === key ? 'on' : undefined}
            aria-pressed={metric === key}
            onClick={() => onMetric(key)}
          >
            {labels?.[key] ?? SUMMARY_LABEL[key]}
          </button>
        ))}
      </div>
      {total && <p className="admin-stats-series-total">{total}</p>}
      {custom ?? <SeriesChart
        kind={isRate ? 'area' : 'bar'}
        points={series.map(({ bucketStart, bucketEnd, values }) => ({
          bucketStart, bucketEnd, value: chartValue(metric, values), note: chartNote(metric, values),
        }))}
        previous={isRate ? previousSeries?.map(({ bucketStart, bucketEnd, values }) => ({
          bucketStart, bucketEnd, value: chartValue(metric, values), note: chartNote(metric, values),
        })) : undefined}
        groupBy={groupBy}
        format={format(metric)}
        axisFormat={(value) => formatAxis(metric, value)}
        label={labels?.[metric] ?? SUMMARY_LABEL[metric]}
      />}
    </section>
  );
}

export type StatsTabProps = {
  filter: StatsFilterValue;
  meta?: StatsMeta | null;
  go?: GoTo;
  onShowAll?: () => void;
};

function metricSeries(points: StatSeriesPoint[], key: string) {
  return points.every(({ values }) => Object.hasOwn(values, key))
    ? points.map(({ values }) => values[key])
    : undefined;
}

export function StatsTabResults({
  data,
  loading,
  error,
  retry,
  filter,
  onShowAll,
  keys,
  metrics,
  subtitles,
  side,
  children,
  gridClassName,
  renderSeries,
  metricLabels,
  summaryLabels,
  cardClassName,
  details,
  notice,
  hasOtherData = false,
  footer,
}: StatsTabProps & {
  data: AdminStatsBase | null;
  loading: boolean;
  error: boolean;
  retry: () => void;
  keys: readonly string[];
  metrics: readonly [string, ...string[]];
  subtitles?: Record<string, string>;
  /** Khối bên cạnh biểu đồ; không truyền thì biểu đồ chiếm trọn hàng. */
  side?: ReactNode;
  children?: ReactNode;
  gridClassName?: string;
  /** Biểu đồ riêng của một chỉ số; trả undefined thì dùng biểu đồ mặc định. */
  renderSeries?: (metric: string, data: AdminStatsBase) => ReactNode;
  metricLabels?: Record<string, string>;
  summaryLabels?: Record<string, string>;
  cardClassName?: (key: string, metric: AdminStatsBase['summary'][string]) => string | undefined;
  /** Nơi xem chi tiết của từng KPI; KPI không có ở đây thì thẻ không bấm được. */
  details?: Partial<Record<string, StatDetail>>;
  /** Ghi chú đặt trên lưới số liệu (ví dụ cảnh báo dữ liệu chưa đủ); không truyền thì không hiện gì. */
  notice?: ReactNode;
  /** Mọi KPI bằng 0 nhưng khối phụ vẫn có số cần xem (báo cáo nội dung, tiền còn nợ): không hiện trạng thái trống. */
  hasOtherData?: boolean;
  /** Khối đặt dưới lưới số liệu, hiện cả khi lưới ở trạng thái trống. */
  footer?: ReactNode;
}) {
  const [metric, setMetric] = useState(metrics[0]);
  const empty = data && !hasOtherData && isAllZero(data.summary, keys);
  const animRef = useRiseIn<HTMLDivElement>('.kpi-card', [Boolean(data), empty]);
  const comparison = data?.previousPeriod ? previousLabel(filter.range.preset, data.previousPeriod) : '';

  return (
    <div className="admin-stats-tab">
      {error && (
        <div className="pane-tools admin-stats-error">
          <p className="notice warn" role="alert" data-inline-notice>Không tải được số liệu.</p>
          <button type="button" className="btn btn-s" onClick={retry}>Thử lại</button>
        </div>
      )}
      {data && notice}
      {loading && !data && <p className="pane admin-stats-loading" role="status">Đang tải…</p>}
      {data && (
        <div className={`admin-stats-grid${gridClassName ? ` ${gridClassName}` : ''}`} aria-busy={loading} ref={animRef}>
          {empty ? (
            <section className="pane admin-stats-full">
              <StatsEmpty onShowAll={filter.range.preset === 'all' ? undefined : onShowAll} />
            </section>
          ) : (
            <>
              {keys.map((key, index) => data.summary[key] && (
                <KpiCard
                  key={key}
                  label={summaryLabels?.[key] ?? SUMMARY_LABEL[key]}
                  metric={data.summary[key]}
                  format={(value) => formatMetric(key, value)}
                  previousLabel={comparison}
                  showChange={data.summary[key].previous !== null}
                  series={NO_TREND_KEYS.has(key) ? undefined : metricSeries(data.series, CARD_SERIES_KEY[key] ?? key)}
                  partial={lastIsPartial(data.series, todayIso())}
                  hero={index === 0}
                  invert={INVERT_KEYS.has(key)}
                  points={POINT_KEYS.has(key)}
                  realZero={key === 'repeatRate' && (data.summary.buyingParents?.previous ?? 0) > 0}
                  sub={subtitles?.[key]}
                  className={cardClassName?.(key, data.summary[key])}
                  detail={details?.[key]}
                />
              ))}
              <StatsSeriesSection
                series={data.series}
                previousSeries={data.previousSeries}
                summary={data.summary}
                groupBy={data.groupBy}
                metrics={metrics}
                metric={metric}
                onMetric={setMetric}
                format={(key) => (value) => formatMetric(key, value)}
                renderSeries={renderSeries ? (key) => renderSeries(key, data) : undefined}
                labels={metricLabels}
                wide={side === undefined}
              />
              {side !== undefined && <section className="pane admin-stats-section admin-stats-side">{side}</section>}
              {children}
            </>
          )}
        </div>
      )}
      {footer}
    </div>
  );
}

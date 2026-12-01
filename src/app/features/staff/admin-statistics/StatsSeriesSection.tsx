import type { JSX } from 'react';
import SeriesChart from '@/app/components/stats/SeriesChart';
import type { StatGroupBy, StatSeriesPoint } from '@/app/types/adminStatistics';
import { SUMMARY_LABEL } from './statLabels';

export default function StatsSeriesSection<K extends string>({
  series,
  groupBy,
  metrics,
  metric,
  onMetric,
  format,
  labels,
}: {
  series: StatSeriesPoint[];
  groupBy: StatGroupBy;
  metrics: readonly K[];
  metric: K;
  onMetric: (key: K) => void;
  format: (key: K) => (value: number) => string;
  labels?: Partial<Record<K, string>>;
}): JSX.Element {
  return (
    <section className="pane admin-stats-section">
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
      <SeriesChart
        points={series.map(({ bucketStart, bucketEnd, values }) => ({
          bucketStart, bucketEnd, value: values[metric],
        }))}
        groupBy={groupBy}
        format={format(metric)}
        label={SUMMARY_LABEL[metric]}
      />
    </section>
  );
}

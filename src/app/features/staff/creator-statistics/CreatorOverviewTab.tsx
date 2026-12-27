'use client';

import KpiCard from '@/app/components/stats/KpiCard';
import MonthBars from '@/app/components/stats/MonthBars';
import RankedBars from '@/app/components/stats/RankedBars';
import StatsEmpty from '@/app/components/stats/StatsEmpty';
import { count, money, pct } from '@/app/components/stats/statFormat';
import { useMonthlyStats } from '@/app/components/stats/useMonthlyStats';
import type { CreatorPageProps } from '@/app/features/staff/CreatorStories';
import type { MonthPeriod, Period } from '@/app/lib/monthPeriods';
import { creatorStatisticsService } from '@/app/services/creatorStatisticsService';
import { CreatorTodoList } from './CreatorTodoList';
import { earningsSubline, topStories } from './creatorStatsMetrics';
import { metric, rateMetric } from './creatorStatsPeriods';
import { useCreatorPeriodStats } from './useCreatorPeriodStats';

export function CreatorOverviewTab({ period, months, go, onOpenTab }: {
  period: Period;
  months: MonthPeriod[];
  go: CreatorPageProps['go'];
  onOpenTab: (tab: 'reading' | 'content') => void;
}) {
  const reading = useCreatorPeriodStats(creatorStatisticsService.reading, period);
  const revenue = useCreatorPeriodStats(creatorStatisticsService.revenue, period);
  const content = useCreatorPeriodStats(creatorStatisticsService.content, period, false);
  const monthly = useMonthlyStats(
    months,
    creatorStatisticsService.revenue,
    (data) => data.myValidReads,
    [],
  );

  const { data: reads, previous: previousReads, previousLabel } = reading;
  const { data: earnings, previous: previousEarnings, previousLabel: earningsPreviousLabel } = revenue;
  const { data: stories } = content;
  const loading = reading.loading || revenue.loading || content.loading;

  if (!reads || !earnings || !stories) {
    const failed = [reading, revenue, content].filter(({ data, error }) => !data && error);
    return failed.length ? (
      <div className="st-card crs-error">
        <p role="alert">{failed[0].error}</p>
        <button type="button" className="btn btn-g" onClick={() => failed.forEach(({ retry }) => retry())}>Thử lại</button>
      </div>
    ) : <p className="sub">Đang tải…</p>;
  }

  const comparisonProps = { previousLabel: previousLabel ?? '', showChange: Boolean(previousLabel) };
  const empty = [reads.validReads, earnings.estimatedEarningsVnd, reads.completionRate].every((value) => value === 0);

  return (
    <div className="crs-tab" aria-busy={loading}>
      {empty ? <StatsEmpty /> : (
        <>
          <div className="crs-kpis">
            <KpiCard
              hero
              label="Lượt đọc hợp lệ"
              metric={metric(reads.validReads, previousReads?.validReads ?? null)}
              {...comparisonProps}
            />
            <KpiCard
              label="Thu nhập"
              metric={metric(earnings.estimatedEarningsVnd, previousEarnings?.estimatedEarningsVnd ?? null)}
              format={money}
              sub={earningsSubline(earnings, period.end)}
              previousLabel={earningsPreviousLabel ?? ''}
              showChange={Boolean(earningsPreviousLabel)}
            />
            <KpiCard
              label="Tỉ lệ đọc xong"
              metric={rateMetric(reads.completionRate, previousReads?.completionRate ?? null)}
              points
              format={(value) => pct(value / 100)}
              {...comparisonProps}
            />
            <KpiCard
              label="Truyện đã xuất bản"
              metric={metric(stories.published, null)}
              previousLabel=""
              showChange={false}
            />
          </div>

          <div className="crs-grid">
            <div className="crs-main">
              <MonthBars title="Lượt đọc hợp lệ 6 tháng gần nhất" months={months} values={monthly} format={count} />
            </div>
            <section className="st-card crs-aside">
              <RankedBars title="Truyện nổi bật kỳ này" rows={topStories(reads.stories)} format={count} max={5} shareTotal={reads.validReads} />
              <button type="button" className="btn btn-g" onClick={() => onOpenTab('reading')}>Xem tất cả</button>
            </section>
          </div>
        </>
      )}

      <CreatorTodoList content={stories} go={go} onOpenTab={onOpenTab} />
    </div>
  );
}

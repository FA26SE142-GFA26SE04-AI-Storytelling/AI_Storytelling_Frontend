'use client';

import KpiCard from '@/app/components/stats/KpiCard';
import RankedBars from '@/app/components/stats/RankedBars';
import StatsEmpty from '@/app/components/stats/StatsEmpty';
import MonthBars from '@/app/components/stats/MonthBars';
import { useMonthlyStats } from '@/app/components/stats/useMonthlyStats';
import { money, shortMoney, count, pct } from '@/app/components/stats/statFormat';
import type { MonthPeriod, Period } from '@/app/lib/monthPeriods';
import { creatorStatisticsService } from '@/app/services/creatorStatisticsService';
import { earningsPerRead, topEarningStories } from './creator-statistics/creatorStatsMetrics';
import { metric } from './creator-statistics/creatorStatsPeriods';
import { useCreatorPeriodStats } from './creator-statistics/useCreatorPeriodStats';

export function CreatorIncomeTab({
  period,
  months,
}: {
  period: Period;
  months: MonthPeriod[];
}) {
  const { data, previous, previousLabel, loading, error, retry } = useCreatorPeriodStats(creatorStatisticsService.revenue, period);

  const monthly = useMonthlyStats(
    months,
    (s, e, sig) => creatorStatisticsService.revenue(s, e, sig),
    (d) => d.estimatedEarningsVnd,
    [],
  );

  if (!data) {
    return error ? (
      <div className="st-card crs-error">
        <p role="alert">{error}</p>
        <button type="button" className="btn btn-g" onClick={retry}>Thử lại</button>
      </div>
    ) : <p className="sub">Đang tải…</p>;
  }

  const validReadsSub = data.totalValidReadsAllCreators > 0
    ? `Chiếm ${pct(data.myValidReads / data.totalValidReadsAllCreators)} tổng lượt của mọi nhà sáng tạo`
    : undefined;
  const earningsInfo = `Chỉ lượt đọc hết truyện và đọc ít nhất ${data.minimumReadSeconds} giây được tính. `
    + `Mỗi trẻ tối đa ${data.validReadsPerStoryPerChildPerDay} lượt mỗi truyện mỗi ngày và ${data.validReadsPerChildPerDay} lượt mỗi ngày, `
    + `mỗi gia đình tối đa ${data.validReadsPerFamilyPerMonth} lượt mỗi tháng. `
    + `Quỹ nhà sáng tạo lấy ${pct(data.readingFundRate)} tiền Gói Đọc và ${pct(data.creativeFundRate)} tiền Gói Sáng tạo, chia đều theo những ngày gói còn hạn trong kỳ.`;

  const sortedStories = [...(data.stories ?? [])].sort(
    (a, b) => b.estimatedEarningsVnd - a.estimatedEarningsVnd,
  );

  const incomePerRead = earningsPerRead(data.estimatedEarningsVnd, data.myValidReads);
  const previousIncomePerRead = previous ? earningsPerRead(previous.estimatedEarningsVnd, previous.myValidReads) : null;
  const comparisonProps = { previousLabel: previousLabel ?? '', showChange: Boolean(previousLabel) };
  const empty = [data.estimatedEarningsVnd, data.myValidReads, data.creatorFundVnd, incomePerRead].every((value) => value === 0);
  const rankedStories = topEarningStories(data.stories ?? []);

  return (
    <div className="creator-income-tab crs-tab" aria-busy={loading}>
      {empty ? <StatsEmpty /> : (
        <>
          <div className="crs-kpis">
            <KpiCard
              hero
              label="Thu nhập ước tính"
              metric={metric(data.estimatedEarningsVnd, previous?.estimatedEarningsVnd ?? null)}
              format={money}
              info={earningsInfo}
              sub="Ước tính, chốt khi hết tháng"
              {...comparisonProps}
            />
            <KpiCard
              label="Lượt hợp lệ của bạn"
              metric={metric(data.myValidReads, previous?.myValidReads ?? null)}
              sub={validReadsSub}
              {...comparisonProps}
            />
            <KpiCard
              label="Quỹ nhà sáng tạo kỳ"
              metric={metric(data.creatorFundVnd, previous?.creatorFundVnd ?? null)}
              format={money}
              {...comparisonProps}
            />
            <KpiCard
              label="Thu nhập mỗi lượt hợp lệ"
              metric={metric(incomePerRead, previousIncomePerRead)}
              format={money}
              {...comparisonProps}
            />
          </div>

          <div className="crs-grid">
            <div className="crs-main">
              <MonthBars
                title="Thu nhập ước tính 6 tháng gần nhất"
                months={months}
                values={monthly}
                format={shortMoney}
              />
            </div>
            <div className="st-card crs-aside">
              <RankedBars title="Thu nhập theo truyện" rows={rankedStories} format={money} max={5} />
            </div>
          </div>
        </>
      )}
      <h3 className="sec-h">Theo từng truyện</h3>
      {sortedStories.length === 0 ? (
        <p className="empty-line">Chưa có truyện nào phát sinh thu nhập trong kỳ này.</p>
      ) : (
        <div className="st-card st-scroll">
        <table className="st-table stack-table">
          <thead>
            <tr>
              <th>Truyện</th>
              <th>Lượt hợp lệ</th>
              <th>Thu nhập ước tính</th>
            </tr>
          </thead>
          <tbody>
            {sortedStories.map((story) => (
              <tr key={story.storyId}>
                <td data-label="Truyện">{story.title}</td>
                <td data-label="Lượt hợp lệ">{count(story.validReads)}</td>
                <td data-label="Thu nhập ước tính">{money(story.estimatedEarningsVnd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
      <p className="sub">Số tiền là ước tính trước thuế; số chính thức được cộng vào số dư ở tab Nhận tiền sau khi chốt kỳ.</p>
    </div>
  );
}

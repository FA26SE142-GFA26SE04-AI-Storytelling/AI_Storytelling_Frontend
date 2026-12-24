'use client';

import Pager from '@/app/components/Pager';
import KpiCard from '@/app/components/stats/KpiCard';
import RankedBars from '@/app/components/stats/RankedBars';
import StatsEmpty from '@/app/components/stats/StatsEmpty';
import MonthBars from '@/app/components/stats/MonthBars';
import { useMonthlyStats } from '@/app/components/stats/useMonthlyStats';
import { money, shortMoney, count, pct } from '@/app/components/stats/statFormat';
import { ARCHIVE_REASON_OPTIONS } from '@/app/features/staff/ModerationStoryOutcomeFields';
import { jumpToSection } from '@/app/features/library/LibraryDiscoveryHighlights';
import { usePageState } from '@/app/hooks/usePageState';
import type { MonthPeriod, Period } from '@/app/lib/monthPeriods';
import { paginate } from '@/app/lib/paginate';
import type { ArchivedReasonName } from '@/app/types/backendContracts';
import { creatorStatisticsService } from '@/app/services/creatorStatisticsService';
import { earningsPerRead, earningsSubline, topEarningStories } from './creator-statistics/creatorStatsMetrics';
import { metric } from './creator-statistics/creatorStatsPeriods';
import { useCreatorPeriodStats } from './creator-statistics/useCreatorPeriodStats';

const PAGE_SIZE = 20;
const TABLE_HEADING_ID = 'creator-income-stories';

export function CreatorIncomeTab({
  period,
  months,
  audience = 'creator',
}: {
  period: Period;
  months: MonthPeriod[];
  /** Phụ huynh cùng hưởng quỹ này nên câu chữ không nói "nhà sáng tạo". */
  audience?: 'creator' | 'parent';
}) {
  const { data, previous, previousLabel, loading, error, retry } = useCreatorPeriodStats(creatorStatisticsService.revenue, period);

  const [page, setPage] = usePageState(JSON.stringify([period.start, period.end]));

  const monthly = useMonthlyStats(
    months,
    (s, e, sig) => creatorStatisticsService.revenue(s, e, sig),
    (d) => d.estimatedEarningsVnd,
    [],
  );

  // Đổi kỳ mà tải lỗi thì không giữ số của kỳ trước dưới tên kỳ mới.
  if (!data || error) {
    return error ? (
      <div className="st-card crs-error">
        <p role="alert">{error}</p>
        <button type="button" className="btn btn-g" onClick={retry}>Thử lại</button>
      </div>
    ) : <p className="sub">Đang tải…</p>;
  }

  const earningsInfo = `Chỉ lượt đọc hết truyện và đọc ít nhất ${data.minimumReadSeconds} giây được tính. `
    + `Mỗi trẻ tối đa ${data.validReadsPerStoryPerChildPerDay} lượt mỗi truyện mỗi ngày và ${data.validReadsPerChildPerDay} lượt mỗi ngày, `
    + `mỗi gia đình tối đa ${data.validReadsPerFamilyPerMonth} lượt mỗi tháng. `
    + `${audience === 'parent' ? 'Quỹ tác giả' : 'Quỹ nhà sáng tạo'} lấy ${pct(data.readingFundRate)} tiền Gói Đọc và ${pct(data.creativeFundRate)} tiền Gói Sáng tạo, chia đều theo những ngày gói còn hạn trong kỳ.`
    + ` Ngày đã chốt hiện đúng số đã cộng vào số dư. Ngày chưa chốt là ước tính, gồm cả hôm nay.`
    + ' Truyện bị gỡ & khóa vì vi phạm mất toàn bộ lượt hợp lệ của tháng bị gỡ; truyện được yêu cầu chỉnh sửa vẫn giữ lượt đọc trước lúc bị ẩn.';

  const earningsSub = earningsSubline(data, period.end);

  const sortedStories = [...(data.stories ?? [])].sort(
    (a, b) => b.estimatedEarningsVnd - a.estimatedEarningsVnd || b.validReads - a.validReads,
  );
  const paged = paginate(sortedStories, page, PAGE_SIZE);

  const incomePerRead = earningsPerRead(data.estimatedEarningsVnd, data.myValidReads);
  const previousIncomePerRead = previous ? earningsPerRead(previous.estimatedEarningsVnd, previous.myValidReads) : null;
  const comparisonProps = { previousLabel: previousLabel ?? '', showChange: Boolean(previousLabel) };
  const empty = [data.estimatedEarningsVnd, data.myValidReads, incomePerRead].every((value) => value === 0);
  const forfeitedValidReads = data.forfeitedValidReads ?? 0;
  const archiveReasonLabels = new Map<ArchivedReasonName, string>(ARCHIVE_REASON_OPTIONS.map(({ value, label }) => [value, label]));
  const rankedStories = topEarningStories(data.stories ?? []);

  return (
    <div className="creator-income-tab crs-tab" aria-busy={loading}>
      {empty ? <StatsEmpty /> : (
        <>
          <div className="crs-kpis crs-kpis-3">
            <KpiCard
              hero
              label="Thu nhập"
              metric={metric(data.estimatedEarningsVnd, previous?.estimatedEarningsVnd ?? null)}
              format={money}
              info={earningsInfo}
              sub={earningsSub}
              {...comparisonProps}
            />
            <KpiCard
              label="Lượt hợp lệ của bạn"
              metric={metric(data.myValidReads, previous?.myValidReads ?? null)}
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
                title="Thu nhập 6 tháng gần nhất"
                months={months}
                values={monthly}
                format={shortMoney}
              />
            </div>
            <div className="st-card crs-aside">
              <RankedBars title="Thu nhập theo truyện" rows={rankedStories} format={money} max={5} shareTotal={data.estimatedEarningsVnd} />
            </div>
          </div>
        </>
      )}
      {forfeitedValidReads > 0 && (
        <div className="st-card crs-forfeit-notice" role="status">
          Bị trừ do vi phạm: {count(forfeitedValidReads)} lượt hợp lệ (ước tính {money(data.forfeitedEarningsVnd ?? 0)}). Truyện bị gỡ & khóa vì vi phạm không được tính thu nhập trong tháng bị gỡ.
        </div>
      )}
      <h3 id={TABLE_HEADING_ID} tabIndex={-1} className="sec-h">Theo từng truyện</h3>
      {sortedStories.length === 0 ? (
        <p className="empty-line">Chưa có truyện nào phát sinh thu nhập trong kỳ này.</p>
      ) : (
        <div className="st-card st-scroll">
        <table className="st-table stack-table">
          <thead>
            <tr>
              <th>Truyện</th>
              <th>Lượt hợp lệ</th>
              <th>Thu nhập</th>
              <th>Bị trừ do vi phạm</th>
            </tr>
          </thead>
          <tbody>
            {paged.items.map((story) => (
              <tr key={story.storyId}>
                <td data-label="Truyện">
                  {story.title}
                  {story.removedForViolationAt && (
                    <span className="crs-removed-badge">
                      Đã gỡ & khóa{story.archivedReason && archiveReasonLabels.get(story.archivedReason) ? ` · ${archiveReasonLabels.get(story.archivedReason)}` : ''}
                    </span>
                  )}
                </td>
                <td data-label="Lượt hợp lệ">{count(story.validReads)}</td>
                <td data-label="Thu nhập">{money(story.estimatedEarningsVnd)}</td>
                <td data-label="Bị trừ do vi phạm">{(story.forfeitedValidReads ?? 0) > 0 ? `${count(story.forfeitedValidReads!)} lượt · ~${money(story.forfeitedEarningsVnd ?? 0)}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      )}
      <Pager
        page={paged.page}
        totalPages={paged.totalPages}
        hasPrev={paged.page > 1}
        hasNext={paged.page < paged.totalPages}
        onPage={(next) => { setPage(next); jumpToSection(TABLE_HEADING_ID); }}
      />
      <p className="sub">Số tiền trước thuế. Phần đã chốt đã được cộng vào số dư ở {audience === 'parent' ? 'phần' : 'tab'} Nhận tiền; phần chưa chốt là ước tính.</p>
    </div>
  );
}

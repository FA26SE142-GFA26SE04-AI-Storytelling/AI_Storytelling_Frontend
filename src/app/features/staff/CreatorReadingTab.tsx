'use client';

import { useEffect, useRef, useState } from 'react';
import Pager from '@/app/components/Pager';
import KpiCard from '@/app/components/stats/KpiCard';
import FunnelChart from '@/app/components/stats/FunnelChart';
import MonthBars from '@/app/components/stats/MonthBars';
import StatsEmpty from '@/app/components/stats/StatsEmpty';
import { useMonthlyStats } from '@/app/components/stats/useMonthlyStats';
import { count, pct } from '@/app/components/stats/statFormat';
import type { MonthPeriod, Period } from '@/app/lib/monthPeriods';
import { paginate } from '@/app/lib/paginate';
import { showToast } from '@/app/lib/toast';
import { usePageState } from '@/app/hooks/usePageState';
import { jumpToSection } from '@/app/features/library/LibraryDiscoveryHighlights';
import { prefersReducedMotion } from '@/app/lib/motion';
import { creatorStatisticsService } from '@/app/services/creatorStatisticsService';
import type { CreatorReadingStatisticsDto, CreatorStoryReadingDto } from '@/app/types/backendContracts';
import { CreatorReadingFilters } from '@/app/features/staff/creator-reading/CreatorReadingFilters';
import { CreatorReadingTable } from '@/app/features/staff/creator-reading/CreatorReadingTable';
import {
  defaultFilters, defaultSort, filterStories, hasActiveFilters, sortStories, sumStories, type SortKey,
} from '@/app/features/staff/creator-reading/readingFilters';
import { readingFunnel } from '@/app/features/staff/creator-statistics/creatorStatsMetrics';
import { chartPeriodNote, metric, periodMonthKey, rateMetric } from '@/app/features/staff/creator-statistics/creatorStatsPeriods';
import { useCreatorPeriodStats } from '@/app/features/staff/creator-statistics/useCreatorPeriodStats';
import '@/app/styles/features/staff/CreatorReadingTab.css';

const PAGE_SIZE = 20;
const TABLE_HEADING_ID = 'creator-reading-table-heading';

export function CreatorReadingTab({ period, months }: { period: Period; months: MonthPeriod[] }) {
  const { data, previous, previousLabel, loading, error, retry } = useCreatorPeriodStats(creatorStatisticsService.reading, period);
  const [filters, setFilters] = useState(defaultFilters);
  const [sort, setSort] = useState(defaultSort);
  const [page, setPage] = usePageState(JSON.stringify([filters, sort, period.start, period.end]));
  const [selection, setSelection] = useState<{
    story: Pick<CreatorStoryReadingDto, 'storyId' | 'title'> | null;
    previousMonthly: ReturnType<typeof useMonthlyStats>;
  } | null>(null);
  const [detail, setDetail] = useState<{
    periodData: CreatorReadingStatisticsDto;
    storyId: number;
    story: CreatorStoryReadingDto | undefined;
  } | null>(null);
  const selectionRef = useRef<HTMLDivElement>(null);
  const shouldScrollToSelection = useRef(false);
  const [scrollRequest, setScrollRequest] = useState(0);

  const selectedStoryId = selection?.story?.storyId;

  useEffect(() => {
    if (!shouldScrollToSelection.current || !selectionRef.current) return;
    selectionRef.current.scrollIntoView({
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      block: 'start',
    });
    selectionRef.current.focus({ preventScroll: true });
    shouldScrollToSelection.current = false;
  }, [selectedStoryId, scrollRequest]);
  const stories = data?.stories ?? [];
  const selectedRow = stories.find((story) => story.storyId === selectedStoryId);
  const missingStoryId = selectedRow ? undefined : selectedStoryId;

  const monthly = useMonthlyStats(
    months,
    (s, e, sig) => creatorStatisticsService.reading(s, e, sig, selectedStoryId),
    (d) => d.validReads,
    [selectedStoryId],
  );

  // Truyện đã gỡ và không có hoạt động có thể vắng mặt trong danh sách của kỳ.
  useEffect(() => {
    if (!data || loading || error || missingStoryId === undefined) return;
    const ctrl = new AbortController();
    const save = (story?: CreatorStoryReadingDto) => {
      setDetail({ periodData: data, storyId: missingStoryId, story });
    };

    creatorStatisticsService
      .reading(period.start, period.end, ctrl.signal, missingStoryId)
      .then((r) => {
        if (ctrl.signal.aborted) return;
        if (!r.success) showToast(r.message, 'err');
        save(r.success ? r.data?.stories.find((story) => story.storyId === missingStoryId) : undefined);
      })
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        showToast(err instanceof Error ? err.message : 'Không tải được thống kê lượt đọc.', 'err');
        save();
      });

    return () => ctrl.abort();
  }, [data, loading, error, missingStoryId, period.start, period.end]);

  // Đổi kỳ mà tải lỗi thì không giữ số của kỳ trước dưới tên kỳ mới.
  if (!data || error) {
    return error ? (
      <div className="st-card crs-error">
        <p role="alert">{error}</p>
        <button type="button" className="btn btn-g" onClick={retry}>Thử lại</button>
      </div>
    ) : <p className="sub">Đang tải…</p>;
  }

  const visibleStories = sortStories(filterStories(stories, filters), sort);
  const paged = paginate(visibleStories, page, PAGE_SIZE);
  const scopedRow = selectedRow
    ?? (detail?.periodData === data && detail.storyId === selectedStoryId ? detail.story : undefined);
  const totals = sumStories(selectedStoryId === undefined ? visibleStories : scopedRow ? [scopedRow] : []);
  const previousTotals = previous && sumStories(selectedStoryId === undefined
    ? filterStories(previous.stories, filters)
    : previous.stories.filter((story) => story.storyId === selectedStoryId));
  const empty = [data.validReads, data.views, data.completedReadings, data.completionRate]
    .every((value) => value === 0);

  function selectStory(story: CreatorStoryReadingDto | null) {
    if (!story) {
      setSelection({ story: null, previousMonthly: monthly });
      return;
    }
    shouldScrollToSelection.current = true;
    setScrollRequest((request) => request + 1);
    if (story.storyId === selectedStoryId) return;
    setSelection({
      story: { storyId: story.storyId, title: story.title },
      previousMonthly: monthly,
    });
  }

  function changeSort(key: SortKey) {
    setSort((current) => ({
      key,
      direction: current.key === key
        ? (current.direction === 'asc' ? 'desc' : 'asc')
        : key === 'title' ? 'asc' : 'desc',
    }));
  }

  return (
    <div className="creator-reading-tab crs-tab" aria-busy={loading}>
      <CreatorReadingFilters stories={stories} filters={filters} onChange={setFilters} />
      {selection?.story && (
        <div ref={selectionRef} tabIndex={-1} className="creator-reading-selection">
          <span>Đang xem riêng: «{scopedRow?.title ?? selection.story.title}»</span>
          <button type="button" className="btn btn-g" onClick={() => selectStory(null)}>
            Xem tất cả
          </button>
        </div>
      )}

      {empty ? <StatsEmpty /> : (
        <>
          {!selection?.story && hasActiveFilters(filters) && (
            <p className="creator-reading-chart-note">
              Các ô số và phễu chỉ tính truyện khớp bộ lọc. Biểu đồ 6 tháng tính tất cả truyện.
            </p>
          )}
          <div className="crs-kpis">
            <KpiCard
              hero
              label="Lượt đọc hợp lệ"
              metric={metric(totals.validReads, previousTotals?.validReads ?? null)}
              previousLabel={previousLabel ?? ''}
              showChange={Boolean(previousLabel)}
            />
            <KpiCard
              label="Lượt xem"
              metric={metric(totals.views, previousTotals?.views ?? null)}
              previousLabel={previousLabel ?? ''}
              showChange={Boolean(previousLabel)}
              sub={`${count(totals.favorites)} lượt yêu thích (số hiện tại)`}
            />
            <KpiCard
              label="Đọc xong"
              metric={metric(totals.completedReadings, previousTotals?.completedReadings ?? null)}
              previousLabel={previousLabel ?? ''}
              showChange={Boolean(previousLabel)}
            />
            <KpiCard
              label="Tỉ lệ đọc xong"
              metric={rateMetric(totals.completionRate, previousTotals?.completionRate ?? null)}
              points
              previousLabel={previousLabel ?? ''}
              showChange={Boolean(previousLabel)}
              format={(value) => pct(value / 100)}
            />
          </div>

          <div className="crs-grid">
            <div className="crs-main">
              <MonthBars
                title="Lượt đọc hợp lệ 6 tháng gần nhất"
                months={months}
                values={selection?.previousMonthly === monthly ? months.map(() => undefined) : monthly}
                format={count}
                selectedKey={periodMonthKey(period)}
              />
              <p className="creator-reading-chart-note">
                {chartPeriodNote(period, selection?.story ? (scopedRow?.title ?? selection.story.title) : undefined)}
              </p>
            </div>
            <div className="st-card crs-aside">
              <FunnelChart title="Từ lượt xem đến lượt hợp lệ" steps={readingFunnel(totals)} />
              <p className="sub">Lượt hợp lệ là lượt đọc hết truyện và đủ thời gian, được dùng để chia quỹ.</p>
            </div>
          </div>
        </>
      )}

      <h3 id={TABLE_HEADING_ID} tabIndex={-1} className="sec-h">Theo từng truyện</h3>
      <CreatorReadingTable stories={paged.items} sort={sort} onSort={changeSort} onSelect={selectStory} />
      <Pager
        page={paged.page}
        totalPages={paged.totalPages}
        hasPrev={paged.page > 1}
        hasNext={paged.page < paged.totalPages}
        onPage={(next) => { setPage(next); jumpToSection(TABLE_HEADING_ID); }}
      />
    </div>
  );
}

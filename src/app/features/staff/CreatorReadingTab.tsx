'use client';

import { useEffect, useState } from 'react';
import { Eye, CheckCheck, Percent, BadgeCheck, Heart } from 'lucide-react';
import StatCard from '@/app/components/stats/StatCard';
import MonthBars from '@/app/components/stats/MonthBars';
import { useMonthlyStats } from '@/app/components/stats/useMonthlyStats';
import { count, pct } from '@/app/components/stats/statFormat';
import type { MonthPeriod, Period } from '@/app/lib/monthPeriods';
import { showToast } from '@/app/lib/toast';
import { creatorStatisticsService } from '@/app/services/creatorStatisticsService';
import type { CreatorReadingStatisticsDto, CreatorStoryReadingDto } from '@/app/types/backendContracts';
import { CreatorReadingFilters } from '@/app/features/staff/creator-reading/CreatorReadingFilters';
import { CreatorReadingTable } from '@/app/features/staff/creator-reading/CreatorReadingTable';
import {
  defaultFilters, defaultSort, filterStories, sortStories, sumStories, type SortKey,
} from '@/app/features/staff/creator-reading/readingFilters';
import '@/app/styles/features/staff/CreatorReadingTab.css';

export function CreatorReadingTab({
  period,
  months,
}: {
  period: Period;
  months: MonthPeriod[];
}) {
  const periodKey = `${period.start}/${period.end}`;
  const [loadedPeriod, setLoadedPeriod] = useState<{
    key: string;
    data: CreatorReadingStatisticsDto;
  } | null>(null);
  const data = loadedPeriod?.key === periodKey ? loadedPeriod.data : null;

  const [filters, setFilters] = useState(defaultFilters);
  const [sort, setSort] = useState(defaultSort);
  const [selection, setSelection] = useState<{
    story: Pick<CreatorStoryReadingDto, 'storyId' | 'title'> | null;
    previousMonthly: ReturnType<typeof useMonthlyStats>;
  } | null>(null);
  const [detail, setDetail] = useState<{
    periodData: CreatorReadingStatisticsDto;
    storyId: number;
    story: CreatorStoryReadingDto | undefined;
  } | null>(null);

  const selectedStoryId = selection?.story?.storyId;
  const stories = data?.stories ?? [];
  const selectedRow = stories.find((story) => story.storyId === selectedStoryId);
  const missingStoryId = selectedRow ? undefined : selectedStoryId;

  const monthly = useMonthlyStats(
    months,
    (s, e, sig) => creatorStatisticsService.reading(s, e, sig, selectedStoryId),
    (d) => d.validReads,
    [selectedStoryId],
  );

  useEffect(() => {
    let alive = true;
    const ctrl = new AbortController();

    creatorStatisticsService
      .reading(period.start, period.end, ctrl.signal)
      .then((r) => {
        if (!alive || ctrl.signal.aborted) return;
        if (r.success && r.data) {
          setLoadedPeriod({ key: periodKey, data: r.data });
        } else {
          showToast(r.message, 'err');
        }
      })
      .catch((err) => {
        if (!alive || ctrl.signal.aborted) return;
        showToast(err instanceof Error ? err.message : 'Không tải được thống kê lượt đọc.', 'err');
      });

    return () => {
      alive = false;
      ctrl.abort();
    };
  }, [period.start, period.end, periodKey]);

  // An unpublished story with no activity can be absent from the new period's list.
  useEffect(() => {
    if (!data || missingStoryId === undefined) return;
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
  }, [data, missingStoryId, period.start, period.end]);

  if (!data) {
    return <p className="sub">Đang tải…</p>;
  }

  const visibleStories = sortStories(filterStories(stories, filters), sort);
  const scopedRow = selectedRow
    ?? (detail && detail.periodData === data && detail.storyId === selectedStoryId ? detail.story : undefined);
  const totals = selectedStoryId === undefined
    ? sumStories(visibleStories)
    : scopedRow ? sumStories([scopedRow]) : null;

  function selectStory(story: CreatorStoryReadingDto | null) {
    if (story?.storyId === selectedStoryId) return;
    setSelection({
      story: story ? { storyId: story.storyId, title: story.title } : null,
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
    <div className="creator-reading-tab">
      <CreatorReadingFilters stories={stories} filters={filters} onChange={setFilters} />
      {selection?.story && (
        <div className="creator-reading-selection">
          <span>Đang xem riêng: «{scopedRow?.title ?? selection.story.title}»</span>
          <button type="button" className="btn btn-g" onClick={() => selectStory(null)}>
            Xem tất cả
          </button>
        </div>
      )}

      <div className="ce-stats">
        <StatCard icon={Eye} label="Lượt xem" value={totals ? count(totals.views) : '—'} />
        <StatCard icon={CheckCheck} label="Đọc xong" value={totals ? count(totals.completedReadings) : '—'} />
        <StatCard icon={Percent} label="Tỉ lệ hoàn thành" value={totals ? pct(totals.completionRate) : '—'} />
        <StatCard icon={BadgeCheck} label="Lượt đọc hợp lệ" value={totals ? count(totals.validReads) : '—'} />
        <StatCard
          icon={Heart}
          label="Yêu thích"
          value={totals ? count(totals.favorites) : '—'}
          info="Số hiện tại, không tính theo kỳ"
        />
      </div>

      <MonthBars
        title="Lượt đọc hợp lệ 6 tháng gần nhất"
        months={months}
        values={selection?.previousMonthly === monthly ? months.map(() => undefined) : monthly}
        format={count}
      />
      {selectedStoryId === undefined && (
        <p className="creator-reading-chart-note">Tính trên tất cả truyện</p>
      )}

      <h3 className="sec-h">Theo từng truyện</h3>
      <CreatorReadingTable stories={visibleStories} sort={sort} onSort={changeSort} onSelect={selectStory} />
    </div>
  );
}

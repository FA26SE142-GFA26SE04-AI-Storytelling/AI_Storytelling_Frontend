import { useEffect, useEffectEvent, useState } from 'react';
import RankedBars from '@/app/components/stats/RankedBars';
import { count } from '@/app/components/stats/statFormat';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import type { CommonStatsQuery, CreatorsStatsQuery } from '@/app/types/adminStatistics';
import { CreatorStatsTable } from './CreatorStatsTable';
import { ACCOUNT_STATUS_LABEL, CREATOR_TIER_LABEL, CREDIT_SOURCE_LABEL, optionsOf } from './statLabels';
import StatsMultiSelect from './StatsMultiSelect';
import { StatsTabResults, type StatsTabProps } from './StatsSeriesSection';
import { toCommonQuery, useAdminStats } from './useAdminStats';

export type CreatorsFilters = Omit<CreatorsStatsQuery, keyof CommonStatsQuery>;

export const DEFAULT_CREATORS_FILTERS: CreatorsFilters = {
  tiers: [], statuses: [], search: '', sortBy: 'ValidReads', sortDir: 'Desc', pageIndex: 1, pageSize: 20,
};

const keys = ['validReads', 'publishedStories', 'creatorFund', 'aiCreditsUsed'];
const metrics = ['validReads', 'storiesCreated', 'aiCreditsUsed'] as const;

type FilterProps = { filters: CreatorsFilters; onFilters: (next: CreatorsFilters) => void };

export function CreatorsStatsFilters({ filters, onFilters }: FilterProps) {
  return (
    <>
      <StatsMultiSelect
        label="Cấp"
        options={optionsOf(CREATOR_TIER_LABEL)}
        value={filters.tiers}
        onChange={(values) => onFilters({
          ...filters, pageIndex: 1,
          tiers: values.filter((value) => value === 'Standard' || value === 'Partner'),
        })}
      />
      <StatsMultiSelect
        label="Trạng thái"
        options={optionsOf(ACCOUNT_STATUS_LABEL)}
        value={filters.statuses}
        onChange={(statuses) => onFilters({ ...filters, statuses, pageIndex: 1 })}
      />
    </>
  );
}

export function CreatorsStatsTab({ filters, onFilters, ...props }: StatsTabProps & FilterProps) {
  const result = useAdminStats(
    adminStatisticsService.getCreators, { ...toCommonQuery(props.filter), ...filters }, props.filter.range.preset,
  );
  const { data, loading } = result;
  const [draft, setDraft] = useState<string | null>(null);

  function updateFilters(changes: Partial<Omit<CreatorsFilters, 'pageIndex'>>) {
    onFilters({ ...filters, ...changes, pageIndex: 1 });
  }

  const commitSearch = useEffectEvent((search: string) => {
    if (search !== filters.search) updateFilters({ search });
    setDraft(null);
  });

  useEffect(() => {
    if (draft === null) return;
    const timer = setTimeout(() => commitSearch(draft), 300);
    return () => clearTimeout(timer);
  }, [draft]);

  function sortByColumn(sortBy: CreatorsFilters['sortBy']) {
    const sortDir = filters.sortBy === sortBy && filters.sortDir === 'Desc' ? 'Asc' : 'Desc';
    updateFilters({ sortBy, sortDir });
  }

  const page = data?.creators;
  const displayedTotalPages = Math.max(1, page?.totalPages ?? 1);

  const totalCreators = data?.summary.totalCreators;
  const partnerCreators = data?.summary.partnerCreators;

  return (
    <div className="admin-stats-creators">
      <StatsTabResults
        {...props}
        {...result}
        keys={keys}
        metrics={metrics}
        subtitles={totalCreators && partnerCreators && {
          validReads: `${count(totalCreators.value)} nhà sáng tạo · ${count(partnerCreators.value)} đối tác`,
        }}
        side={data && (
          <>
            <RankedBars rows={data.byTier} title="Theo cấp" format={count}
              labelOf={(key, label) => CREATOR_TIER_LABEL[key] ?? label} />
            <RankedBars rows={data.creditsUsedBySource} title="Lượt AI đã dùng theo nguồn" format={count}
              labelOf={(key, label) => CREDIT_SOURCE_LABEL[key] ?? label} />
          </>
        )}
      />
      {page && (
        <section className="pane admin-stats-section admin-stats-creators-table" aria-busy={loading}>
          <h3 className="sec-h">Nhà sáng tạo</h3>
          <div className="pane-tools admin-stats-table-tools">
            <input
              className="inp admin-stats-search"
              type="search"
              aria-label="Tìm tên nhà sáng tạo"
              placeholder="Tìm tên nhà sáng tạo"
              value={draft ?? filters.search}
              onChange={(event) => setDraft(event.target.value)}
            />
            <div className="pager admin-stats-pagination" role="group" aria-label="Phân trang nhà sáng tạo">
              <button
                type="button"
                className="btn btn-s"
                disabled={loading || page.pageIndex <= 1}
                onClick={() => onFilters({ ...filters, pageIndex: page.pageIndex - 1 })}
              >
                Trước
              </button>
              <span>Trang {page.pageIndex} / {displayedTotalPages}</span>
              <button
                type="button"
                className="btn btn-s"
                disabled={loading || page.pageIndex >= displayedTotalPages}
                onClick={() => onFilters({ ...filters, pageIndex: page.pageIndex + 1 })}
              >
                Sau
              </button>
              <span className="sub">{data.parentAuthors ? 'Tổng số tác giả' : 'Tổng số nhà sáng tạo'}: {count(page.totalCount)}</span>
              {!!data.parentAuthors && <span className="sub">Phụ huynh có truyện chia sẻ: {count(data.parentAuthors)}</span>}
            </div>
          </div>
          <div className="st-scroll">
            <CreatorStatsTable rows={page.items}
              sort={{ by: filters.sortBy, dir: filters.sortDir, onSort: sortByColumn }} />
          </div>
        </section>
      )}
    </div>
  );
}

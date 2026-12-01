import { useEffect, useEffectEvent, useState } from 'react';
import { UsersRound } from 'lucide-react';
import StatCard from '@/app/components/stats/StatCard';
import { count } from '@/app/components/stats/statFormat';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import type { CommonStatsQuery, CreatorsStatsQuery } from '@/app/types/adminStatistics';
import { CreatorStatsTable } from './CreatorStatsTable';
import { ACCOUNT_STATUS_LABEL, CREATOR_TIER_LABEL, formatMetric, optionsOf, SUMMARY_LABEL } from './statLabels';
import StatsBreakdown from './StatsBreakdown';
import StatsMultiSelect from './StatsMultiSelect';
import StatsSeriesSection from './StatsSeriesSection';
import { useAdminStats } from './useAdminStats';
import '@/app/styles/features/staff/admin-statistics/AdminStatistics.css';

export type CreatorsFilters = Omit<CreatorsStatsQuery, keyof CommonStatsQuery>;

export const DEFAULT_CREATORS_FILTERS: CreatorsFilters = {
  tiers: [], statuses: [], search: '', sortBy: 'ValidReads', sortDir: 'Desc', pageIndex: 1, pageSize: 20,
};

const seriesOptions = ['storiesCreated', 'validReads', 'views'] as const;
const currentSnapshot = 'Số hiện tại, không tính theo kỳ';

export function CreatorsStatsTab({
  common,
  filters,
  onFilters,
}: {
  common: CommonStatsQuery | null;
  filters: CreatorsFilters;
  onFilters: (filters: CreatorsFilters) => void;
}) {
  const query = common ? { ...common, ...filters } : null;
  const { data, loading, error, retry } = useAdminStats(adminStatisticsService.creators, query);
  const [metric, setMetric] = useState<(typeof seriesOptions)[number]>(seriesOptions[0]);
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

  return (
    <div className="admin-stats-tab">
      <div className="admin-stats-filters" role="group" aria-label="Bộ lọc nhà sáng tạo">
        <StatsMultiSelect
          label="Cấp"
          options={optionsOf(CREATOR_TIER_LABEL)}
          value={filters.tiers}
          onChange={(values) => updateFilters({
            tiers: values.filter((value) => value === 'Standard' || value === 'Partner'),
          })}
        />
        <StatsMultiSelect
          label="Trạng thái"
          options={optionsOf(ACCOUNT_STATUS_LABEL)}
          value={filters.statuses}
          onChange={(statuses) => updateFilters({ statuses })}
        />
        <input
          className="inp admin-stats-search"
          type="search"
          aria-label="Tìm tên nhà sáng tạo"
          placeholder="Tìm tên nhà sáng tạo"
          value={draft ?? filters.search}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="button" className="btn btn-g" onClick={() => {
          setDraft(null);
          onFilters(DEFAULT_CREATORS_FILTERS);
        }}>
          Xoá lọc
        </button>
      </div>
      {common && error && (
        <div className="pane-tools admin-stats-error">
          <p role="alert">Không tải được số liệu</p>
          <button type="button" className="btn btn-s" onClick={retry}>Thử lại</button>
        </div>
      )}
      {common && loading && !data && <p className="pane admin-stats-loading" role="status">Đang tải…</p>}
      {data && page && (
        <div className="admin-stats-results" aria-busy={common !== null && loading}>
          <div className="ce-stats admin-stats-cards">
            {Object.entries(data.summary).map(([key, summary]) => (
              <StatCard
                key={key}
                icon={UsersRound}
                label={key === 'favorites' ? 'Yêu thích' : Object.hasOwn(SUMMARY_LABEL, key) ? SUMMARY_LABEL[key] : key}
                value={formatMetric(key, summary.value)}
                change={summary}
                info={key === 'activeCreators' || key === 'favorites' ? currentSnapshot : undefined}
              />
            ))}
          </div>
          <StatsSeriesSection
            series={data.series}
            groupBy={data.groupBy}
            metrics={seriesOptions}
            metric={metric}
            onMetric={setMetric}
            format={() => count}
          />
          <StatsBreakdown title="Theo cấp" rows={data.byTier} labels={CREATOR_TIER_LABEL} />
          <section className="pane admin-stats-section">
            <h3 className="sec-h">Nhà sáng tạo</h3>
            <div className="st-scroll">
              <CreatorStatsTable
                rows={page.items}
                sort={{ by: filters.sortBy, dir: filters.sortDir, onSort: sortByColumn }}
              />
            </div>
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
              <span className="sub">Tổng số Creator: {count(page.totalCount)}</span>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

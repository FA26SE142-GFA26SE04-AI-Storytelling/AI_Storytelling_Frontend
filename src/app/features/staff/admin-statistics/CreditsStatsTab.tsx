import { useState } from 'react';
import { Coins } from 'lucide-react';
import StatCard from '@/app/components/stats/StatCard';
import { count } from '@/app/components/stats/statFormat';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import type { CommonStatsQuery, CreditsStatsQuery } from '@/app/types/adminStatistics';
import { formatMetric, optionsOf, CREDIT_SOURCE_LABEL, SUMMARY_LABEL } from './statLabels';
import StatsMultiSelect from './StatsMultiSelect';
import StatsBreakdown from './StatsBreakdown';
import StatsSeriesSection from './StatsSeriesSection';
import { useAdminStats } from './useAdminStats';
import '@/app/styles/features/staff/admin-statistics/AdminStatistics.css';

export type CreditsFilters = Omit<CreditsStatsQuery, keyof CommonStatsQuery>;

export const DEFAULT_CREDITS_FILTERS: CreditsFilters = {
  sources: [],
};

const seriesOptions = ['granted', 'used'] as const;

export function CreditsStatsTab({
  common,
  filters,
  onFilters,
}: {
  common: CommonStatsQuery | null;
  filters: CreditsFilters;
  onFilters: (filters: CreditsFilters) => void;
}) {
  const query = common ? { ...common, ...filters } : null;
  const { data, loading, error, retry } = useAdminStats(adminStatisticsService.credits, query);
  const [metric, setMetric] = useState<(typeof seriesOptions)[number]>(seriesOptions[0]);

  return (
    <div className="admin-stats-tab">
      <div className="admin-stats-filters" role="group" aria-label="Bộ lọc lượt AI">
        <StatsMultiSelect
          label="Nguồn cấp"
          options={optionsOf(CREDIT_SOURCE_LABEL)}
          value={filters.sources}
          onChange={(sources) => onFilters({ ...filters, sources })}
        />
        <button type="button" className="btn btn-g" onClick={() => onFilters(DEFAULT_CREDITS_FILTERS)}>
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
      {data && (
        <div className="admin-stats-results" aria-busy={common !== null && loading}>
          <div className="ce-stats admin-stats-cards">
            {Object.entries(data.summary).map(([key, summary]) => (
              <StatCard
                key={key}
                icon={Coins}
                label={Object.hasOwn(SUMMARY_LABEL, key) ? SUMMARY_LABEL[key] : key}
                value={key === 'usageRate' && data.summary.granted?.value === 0 ? '—' : formatMetric(key, summary.value)}
                change={summary}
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
          <StatsBreakdown title="Lượt cấp theo nguồn" rows={data.grantedBySource} labels={CREDIT_SOURCE_LABEL} />
          <StatsBreakdown title="Lượt dùng theo nguồn" rows={data.usedBySource} labels={CREDIT_SOURCE_LABEL} />
        </div>
      )}
    </div>
  );
}

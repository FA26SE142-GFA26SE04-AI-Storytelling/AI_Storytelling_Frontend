import { useState } from 'react';
import { Users } from 'lucide-react';
import StatCard from '@/app/components/stats/StatCard';
import { count } from '@/app/components/stats/statFormat';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import type { CommonStatsQuery, UsersStatsQuery } from '@/app/types/adminStatistics';
import { formatMetric, optionsOf, ACCOUNT_STATUS_LABEL, PURCHASE_STATUS_LABEL, SUMMARY_LABEL } from './statLabels';
import StatsMultiSelect from './StatsMultiSelect';
import StatsBreakdown from './StatsBreakdown';
import StatsSeriesSection from './StatsSeriesSection';
import { useAdminStats } from './useAdminStats';
import '@/app/styles/features/staff/admin-statistics/AdminStatistics.css';

export type UsersFilters = Omit<UsersStatsQuery, keyof CommonStatsQuery>;

export const DEFAULT_USERS_FILTERS: UsersFilters = {
  accountStatuses: [], purchase: 'All',
};

const seriesOptions = ['newAccounts', 'activeAccounts'] as const;

export function UsersStatsTab({
  common,
  filters,
  onFilters,
}: {
  common: CommonStatsQuery | null;
  filters: UsersFilters;
  onFilters: (filters: UsersFilters) => void;
}) {
  const query = common ? { ...common, ...filters } : null;
  const { data, loading, error, retry } = useAdminStats(adminStatisticsService.users, query);
  const [metric, setMetric] = useState<(typeof seriesOptions)[number]>(seriesOptions[0]);

  return (
    <div className="admin-stats-tab">
      <div className="admin-stats-filters" role="group" aria-label="Bộ lọc người dùng">
        <StatsMultiSelect
          label="Trạng thái tài khoản"
          options={optionsOf(ACCOUNT_STATUS_LABEL)}
          value={filters.accountStatuses}
          onChange={(accountStatuses) => onFilters({ ...filters, accountStatuses })}
        />
        <label className="admin-stats-confirmation">
          Mua gói
          <select className="inp" value={filters.purchase} onChange={(event) => {
            onFilters({ ...filters, purchase: event.target.value as UsersFilters['purchase'] });
          }}>
            <option value="All">Tất cả</option>
            {Object.entries(PURCHASE_STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <button type="button" className="btn btn-g" onClick={() => onFilters(DEFAULT_USERS_FILTERS)}>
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
                icon={Users}
                label={Object.hasOwn(SUMMARY_LABEL, key) ? SUMMARY_LABEL[key] : key}
                value={formatMetric(key, summary.value)}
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
          <StatsBreakdown title="Theo trạng thái tài khoản" rows={data.byStatus} labels={ACCOUNT_STATUS_LABEL} />
          <StatsBreakdown title="Theo tình trạng mua gói" rows={data.byPurchase} labels={PURCHASE_STATUS_LABEL} />
        </div>
      )}
    </div>
  );
}

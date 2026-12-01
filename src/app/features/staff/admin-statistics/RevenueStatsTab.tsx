import { useState } from 'react';
import { Coins, Gift, ReceiptText, Users } from 'lucide-react';
import StatCard from '@/app/components/stats/StatCard';
import { count, money, pct, shortMoney } from '@/app/components/stats/statFormat';
import RevenueByPlanDonut from '@/app/features/staff/RevenueByPlanDonut';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import type { CommonStatsQuery, RevenueStatsQuery } from '@/app/types/adminStatistics';
import { formatMetric, optionsOf, PAYMENT_STATUS_LABEL, PLAN_TYPE_LABEL, SUMMARY_LABEL } from './statLabels';
import StatsMultiSelect from './StatsMultiSelect';
import StatsSeriesSection from './StatsSeriesSection';
import { useAdminStats } from './useAdminStats';
import '@/app/styles/features/staff/admin-statistics/AdminStatistics.css';

export type RevenueFilters = Omit<RevenueStatsQuery, keyof CommonStatsQuery>;

export const DEFAULT_REVENUE_FILTERS: RevenueFilters = {
  planIds: [], planTypes: [], statuses: [], confirmation: 'All',
};

const confirmationOptions: Record<RevenueFilters['confirmation'], string> = {
  All: 'Tất cả',
  Auto: 'Tự động',
  Manual: 'Đánh dấu tay',
};

const summaryIcons: Record<string, typeof Coins> = {
  revenue: Coins,
  averageOrderValue: Coins,
  buyingParents: Users,
  repeatBuyingParents: Users,
  manualPaidRevenue: Coins,
  creatorFund: Gift,
};

const seriesOptions = ['revenue', 'paidTransactions'] as const;

export function RevenueStatsTab({
  common,
  filters,
  onFilters,
}: {
  common: CommonStatsQuery | null;
  filters: RevenueFilters;
  onFilters: (f: RevenueFilters) => void;
}) {
  const query = common ? { ...common, ...filters } : null;
  const { data, loading, error, retry } = useAdminStats(adminStatisticsService.revenue, query);
  const [metric, setMetric] = useState<(typeof seriesOptions)[number]>('revenue');

  const plans = data?.planOptions.map(({ id, name, isActive }) => ({
    value: String(id),
    label: isActive ? name : `${name} (ngừng bán)`,
  })) ?? [];

  return (
    <div className="admin-stats-revenue">
      <div className="admin-stats-filters" role="group" aria-label="Bộ lọc doanh thu">
        <StatsMultiSelect
          label="Gói"
          options={plans}
          value={filters.planIds.map(String)}
          onChange={(values) => onFilters({ ...filters, planIds: values.map(Number) })}
        />
        <StatsMultiSelect
          label="Loại gói"
          options={optionsOf(PLAN_TYPE_LABEL)}
          value={filters.planTypes}
          onChange={(planTypes) => onFilters({ ...filters, planTypes })}
        />
        <StatsMultiSelect
          label="Trạng thái"
          options={optionsOf(PAYMENT_STATUS_LABEL)}
          value={filters.statuses}
          onChange={(statuses) => onFilters({ ...filters, statuses })}
        />
        <label className="admin-stats-confirmation">
          Xác nhận
          <select className="inp" value={filters.confirmation} onChange={(event) => {
            onFilters({ ...filters, confirmation: event.target.value as RevenueFilters['confirmation'] });
          }}>
            {Object.entries(confirmationOptions).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
        <button type="button" className="btn btn-g" onClick={() => onFilters(DEFAULT_REVENUE_FILTERS)}>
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
          {data.revenueExcludedByStatusFilter && (
            <p className="sub">
              Doanh thu chỉ tính giao dịch đã thanh toán. Hãy chọn thêm trạng thái &quot;Đã thanh toán&quot; để xem doanh thu.
            </p>
          )}
          <div className="ce-stats admin-stats-cards">
            {Object.entries(data.summary).map(([key, summary]) => (
              <StatCard
                key={key}
                icon={summaryIcons[key] ?? ReceiptText}
                label={SUMMARY_LABEL[key] ?? key}
                value={formatMetric(key, summary.value)}
                change={summary}
                tone={key === 'revenue' ? 'gold' : 'default'}
              />
            ))}
          </div>
          <div className="admin-stats-charts">
            <StatsSeriesSection
              series={data.series}
              groupBy={data.groupBy}
              metrics={seriesOptions}
              metric={metric}
              onMetric={setMetric}
              format={(key) => key === 'revenue' ? shortMoney : count}
              labels={{ paidTransactions: 'Giao dịch' }}
            />
            <section className="pane admin-stats-section admin-stats-donut">
              <h3 className="sec-h">Doanh thu theo loại gói</h3>
              {/* API thống kê chỉ gửi doanh thu theo loại gói. */}
              <RevenueByPlanDonut items={data.byPlanType.map(({ key, value }) => ({
                planType: key, revenueVnd: value,
              }))} />
            </section>
          </div>
          <section className="pane admin-stats-section">
            <h3 className="sec-h">Doanh thu theo gói</h3>
            {data.byPlan.length === 0 ? <p className="empty-line">Chưa có dữ liệu trong kỳ này.</p> : (
              <div className="st-scroll">
                <table className="stack-table st-table">
                  <thead>
                    <tr><th>Gói</th><th>Doanh thu</th><th>Tỷ trọng</th></tr>
                  </thead>
                  <tbody>
                    {data.byPlan.map(({ key, label, value, share }) => (
                      <tr key={key}>
                        <td data-label="Gói">{label}</td>
                        <td data-label="Doanh thu">{money(value)}</td>
                        <td data-label="Tỷ trọng">{share === null ? '—' : pct(share)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

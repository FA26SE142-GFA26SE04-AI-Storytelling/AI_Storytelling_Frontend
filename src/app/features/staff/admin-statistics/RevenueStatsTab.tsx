import RankedBars from '@/app/components/stats/RankedBars';
import { money } from '@/app/components/stats/statFormat';
import type { RevenueStats, RevenueStatsQuery, StatOption } from '@/app/types/adminStatistics';
import { StatsTabResults, type StatsTabProps } from './StatsSeriesSection';
import { RevenueFactsBlock } from './FinanceFacts';
import StatsMultiSelect from './StatsMultiSelect';
import { optionsOf, PLAN_TYPE_LABEL } from './statLabels';

export type RevenueFilters = Required<Pick<RevenueStatsQuery, 'planIds' | 'planTypes'>>;

export const DEFAULT_REVENUE_FILTERS: RevenueFilters = { planIds: [], planTypes: [] };

const keys = ['revenue', 'buyingParents', 'averageOrderValue', 'repeatRate'];
const metrics = ['revenue', 'paidTransactions'] as const;

export function RevenueStatsFilters({ filters, onFilters, planOptions }: {
  filters: RevenueFilters;
  onFilters: (next: RevenueFilters) => void;
  planOptions: StatOption[];
}) {
  const plans = planOptions.map(({ id, name, isActive }) => ({
    value: String(id),
    label: isActive ? name : `${name} (ngừng bán)`,
  }));
  return (
    <>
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
    </>
  );
}

export function RevenueStatsTab({ data, ...props }: StatsTabProps & {
  data: RevenueStats | null;
  loading: boolean;
  error: boolean;
  retry: () => void;
}) {
  const fund = data?.summary.creatorFund;
  return (
    <StatsTabResults
      {...props}
      data={data}
      keys={keys}
      metrics={metrics}
      side={data && (
        <RankedBars rows={data.byPlanType} title="Theo loại gói" format={money}
          labelOf={(key, label) => PLAN_TYPE_LABEL[key] ?? label} />
      )}
    >
      {data && (
        <section className="pane admin-stats-section admin-stats-detail">
          <RankedBars rows={data.byPlan} title="Theo gói" format={money} />
        </section>
      )}
      <RevenueFactsBlock range={props.filter.range} />
      {fund && (
        <section className="pane admin-stats-section admin-stats-detail admin-stats-fund">
          <h3 className="sec-h">Quỹ nhà sáng tạo</h3>
          <strong className="display">{money(fund.value)}</strong>
          <p className="sub">Phần trích từ Gói Đọc và Gói Sáng tạo, chia đều theo những ngày gói còn hạn trong kỳ.</p>
        </section>
      )}
    </StatsTabResults>
  );
}

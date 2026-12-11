import RankedBars from '@/app/components/stats/RankedBars';
import RevenueTransactionsChart from '@/app/components/stats/RevenueTransactionsChart';
import SeriesChart from '@/app/components/stats/SeriesChart';
import { count, money } from '@/app/components/stats/statFormat';
import type { AdminStatsBase, RevenueStats, RevenueStatsQuery, StatOption, StatSeriesPoint } from '@/app/types/adminStatistics';
import RevenueCreatorPayouts from './RevenueCreatorPayouts';
import RevenuePlanTable from './RevenuePlanTable';
import RevenueTransactionHealth from './RevenueTransactionHealth';
import { StatsTabResults, type StatsTabProps } from './StatsSeriesSection';
import { RevenueFactsBlock } from './FinanceFacts';
import StatsMultiSelect from './StatsMultiSelect';
import { optionsOf, PLAN_TYPE_LABEL } from './statLabels';

export type RevenueFilters = Required<Pick<RevenueStatsQuery, 'planIds' | 'planTypes'>>;

export const DEFAULT_REVENUE_FILTERS: RevenueFilters = { planIds: [], planTypes: [] };

const keys = ['revenue', 'creatorFund', 'platformProfit', 'buyingParents', 'averageOrderValue', 'repeatRate'];
const metrics = ['revenue', 'platformProfit'] as const;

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

export function RevenueStatsTab({ data, filters = DEFAULT_REVENUE_FILTERS, ...props }: StatsTabProps & {
  data: RevenueStats | null;
  loading: boolean;
  error: boolean;
  retry: () => void;
  filters?: RevenueFilters;
}) {
  const hasPlanFilter = filters.planIds.length > 0 || filters.planTypes.length > 0;
  const renderSeries = (metric: string, values: AdminStatsBase) => {
    if (metric === 'revenue') {
      return <RevenueTransactionsChart
        points={values.series.map((point) => revenuePoint(point))}
        previous={values.previousSeries?.map((point) => revenuePoint(point))}
        groupBy={values.groupBy}
      />;
    }
    return <SeriesChart
      points={values.series.map(({ bucketStart, bucketEnd, values: pointValues }) => ({ bucketStart, bucketEnd, value: pointValues.platformProfit ?? 0 }))}
      previous={values.previousSeries?.map(({ bucketStart, bucketEnd, values: pointValues }) => ({ bucketStart, bucketEnd, value: pointValues.platformProfit ?? 0 }))}
      groupBy={values.groupBy}
      format={money}
      label="Lợi nhuận nền tảng"
    />;
  };
  return (
    <StatsTabResults
      {...props}
      data={data}
      keys={keys}
      metrics={metrics}
      metricLabels={{ revenue: 'Doanh thu & giao dịch', platformProfit: 'Lợi nhuận nền tảng' }}
      summaryLabels={{ creatorFund: 'Quỹ nhà sáng tạo' }}
      cardClassName={(key, metric) => key === 'platformProfit' && metric.value < 0 ? 'kpi-card--negative' : undefined}
      gridClassName="admin-stats-revenue-grid"
      renderSeries={renderSeries}
      subtitles={data ? {
        revenue: `từ ${count(data.summary.paidTransactions?.value ?? 0)} giao dịch đã thanh toán`,
        creatorFund: 'Phần trích từ Gói Đọc và Gói Sáng tạo, chia đều theo những ngày gói còn hạn trong kỳ.',
        platformProfit: data.summary.undistributedFund && data.summary.undistributedFund.value > 0
          ? `Doanh thu trừ quỹ nhà sáng tạo, đã cộng lại ${money(data.summary.undistributedFund.value)} quỹ chưa phân phối. Chưa trừ chi phí vận hành.`
          : hasPlanFilter
            ? 'Doanh thu trừ quỹ nhà sáng tạo của các gói đang lọc. Chưa trừ chi phí vận hành.'
            : 'Doanh thu trừ quỹ nhà sáng tạo, chưa trừ chi phí vận hành.',
      } : undefined}
      side={data && (
        <RankedBars rows={data.byPlanType} title="Theo loại gói" format={money}
          labelOf={(key, label) => PLAN_TYPE_LABEL[key] ?? label} />
      )}
    >
      {data && (
        <>
          <section className="pane admin-stats-section admin-stats-detail">
            <RankedBars rows={data.byPlan} title="Theo gói" format={money} />
          </section>
          {data.transactionHealth !== undefined && <RevenueTransactionHealth data={data.transactionHealth} />}
          {data.planDetails !== undefined && <RevenuePlanTable rows={data.planDetails} />}
          {data.creatorPayouts !== undefined && <RevenueCreatorPayouts data={data.creatorPayouts} />}
        </>
      )}
      <RevenueFactsBlock range={props.filter.range} />
    </StatsTabResults>
  );
}

function revenuePoint(point: StatSeriesPoint) {
  return {
    bucketStart: point.bucketStart,
    bucketEnd: point.bucketEnd,
    revenue: point.values.revenue ?? 0,
    paidTransactions: point.values.paidTransactions ?? 0,
  };
}

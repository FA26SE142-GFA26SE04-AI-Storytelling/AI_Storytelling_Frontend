import RankedBars from '@/app/components/stats/RankedBars';
import RevenueCumulativeChart from '@/app/components/stats/RevenueCumulativeChart';
import { count, money } from '@/app/components/stats/statFormat';
import type { AdminStatsBase, RevenueStats, RevenueStatsQuery, StatOption, StatSeriesPoint } from '@/app/types/adminStatistics';
import RevenueCreatorPayouts from './RevenueCreatorPayouts';
import RevenuePlanTable from './RevenuePlanTable';
import RevenueTransactionHealth from './RevenueTransactionHealth';
import RevenueTransactionList from './RevenueTransactionList';
import { StatsTabResults, type StatsTabProps } from './StatsSeriesSection';
import StatsMultiSelect from './StatsMultiSelect';
import { optionsOf, PLAN_TYPE_LABEL, revenuePoint } from './statLabels';

export type RevenueFilters = Required<Pick<RevenueStatsQuery, 'planIds' | 'planTypes'>>;

export const DEFAULT_REVENUE_FILTERS: RevenueFilters = { planIds: [], planTypes: [] };

const keys = ['revenue', 'creatorFund', 'platformProfit', 'buyingParents', 'averageOrderValue', 'repeatRate'];
const metrics = ['revenue', 'platformProfit'] as const;
const CREATOR_PLAN_TYPES = ['CreatorMonthly', 'CreatorPack'];
/** Dưới mức này chỉ là số lẻ còn dư khi chia quỹ, không gọi là quỹ chưa phân phối. */
const FUND_REMAINDER_VND = 1000;
const NEGATIVE_PROFIT_REASON = 'Âm vì quỹ của các gói bán từ trước vẫn chia theo ngày dùng, còn doanh thu chỉ tính vào ngày trả tiền.';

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
      return (
        <>
          <RevenueCumulativeChart
            points={values.series.map(revenuePoint)}
            previous={values.previousSeries?.map(revenuePoint)}
            groupBy={values.groupBy}
          />
          {data?.transactions && (
            <div className="admin-revenue-breakdown">
              <RankedBars title="Doanh thu theo gói" rows={planRows(data)} format={money} />
              <RevenueTransactionList data={data.transactions} />
            </div>
          )}
        </>
      );
    }
    return <RevenueCumulativeChart
      name="Lợi nhuận nền tảng"
      points={values.series.map(profitPoint)}
      previous={values.previousSeries?.map(profitPoint)}
      groupBy={values.groupBy}
      total={values.summary.platformProfit?.value}
      previousTotal={values.summary.platformProfit?.previous}
    />;
  };
  const creatorTransactions = data?.planDetails
    ?.filter(({ planType }) => CREATOR_PLAN_TYPES.includes(planType))
    .reduce((total, { paidTransactions }) => total + paidTransactions, 0) ?? 0;
  const undistributed = data?.summary.undistributedFund?.value ?? 0;
  return (
    <StatsTabResults
      {...props}
      data={data}
      keys={keys}
      metrics={metrics}
      metricLabels={{ revenue: 'Doanh thu & giao dịch', platformProfit: 'Lợi nhuận nền tảng' }}
      hasOtherData={hasTransactionsOrPayouts(data)}
      cardClassName={(key, metric) => key === 'platformProfit' && metric.value < 0 ? 'kpi-card--negative' : undefined}
      gridClassName="admin-stats-revenue-grid"
      renderSeries={renderSeries}
      subtitles={data ? {
        revenue: `từ ${count(data.summary.paidTransactions?.value ?? 0)} giao dịch đã thanh toán`,
        creatorFund: `Phần trích từ các gói của phụ huynh, chia theo ngày dùng.${hasPlanFilter ? '' : ' Ngày đã chốt lấy đúng quỹ lúc chốt.'}`,
        ...(creatorTransactions > 0 && { buyingParents: `không gồm ${count(creatorTransactions)} giao dịch của nhà sáng tạo` }),
        ...(data.summary.repeatBuyingParents && {
          repeatRate: data.summary.buyingParents?.value
            ? `${count(data.summary.repeatBuyingParents.value)} trên ${count(data.summary.buyingParents.value)} phụ huynh đã mua từ 2 lần`
            : 'chưa có phụ huynh mua gói',
        }),
        platformProfit: profitNote(undistributed, hasPlanFilter)
          + ((data.summary.platformProfit?.value ?? 0) < 0 ? ` ${NEGATIVE_PROFIT_REASON}` : ''),
      } : undefined}
      samples={{ averageOrderValue: data?.summary.paidTransactions, repeatRate: data?.summary.buyingParents }}
    >
      {data && (
        <>
          {data.planDetails !== undefined && <RevenuePlanTable rows={data.planDetails} />}
          {data.transactionHealth !== undefined && <RevenueTransactionHealth data={data.transactionHealth} />}
          {data.creatorPayouts !== undefined && <RevenueCreatorPayouts data={data.creatorPayouts} />}
        </>
      )}
    </StatsTabResults>
  );
}

/** Gói chỉ còn quỹ trích mà không bán được trong kỳ thì không vẽ thanh. */
const planRows = ({ planDetails }: RevenueStats) => (planDetails ?? [])
  .filter(({ paidTransactions }) => paidTransactions > 0)
  .map(({ planId, planName, paidTransactions, revenueVnd }) => ({
    key: String(planId), label: `${planName} · ${count(paidTransactions)} giao dịch`, value: revenueVnd, share: null,
  }));

function profitNote(undistributed: number, hasPlanFilter: boolean) {
  if (undistributed >= FUND_REMAINDER_VND) {
    return `Doanh thu trừ quỹ tác giả, đã cộng lại ${money(undistributed)} quỹ chưa phân phối. Chưa trừ chi phí vận hành.`;
  }
  if (undistributed > 0) {
    return `Doanh thu trừ quỹ tác giả (lệch ${money(undistributed)} do số lẻ khi chia quỹ). Chưa trừ chi phí vận hành.`;
  }
  return hasPlanFilter
    ? 'Doanh thu trừ quỹ tác giả của các gói đang lọc. Chưa trừ chi phí vận hành.'
    : 'Doanh thu trừ quỹ tác giả, chưa trừ chi phí vận hành.';
}

/** Còn giao dịch hoặc tiền chi trả trong kỳ thì vẫn hiện tab, dù mọi thẻ bằng 0 (ví dụ còn nợ tác giả). */
function hasTransactionsOrPayouts(data: RevenueStats | null) {
  if (!data) return false;
  const { paymentSuccessRate: _rate, ...health } = data.transactionHealth ?? { paymentSuccessRate: null };
  return Object.values({ ...health, ...data.creatorPayouts }).some((value) => Number(value) > 0);
}

/** Quỹ tính bằng phần chênh với doanh thu, nên đã trừ đi quỹ chưa phân phối được cộng lại. */
function profitPoint(point: StatSeriesPoint) {
  const value = point.values.platformProfit ?? 0;
  return { ...revenuePoint(point), value, fund: (point.values.revenue ?? 0) - value };
}

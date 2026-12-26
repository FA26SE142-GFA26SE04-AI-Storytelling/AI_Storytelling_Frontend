import FunnelChart from '@/app/components/stats/FunnelChart';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import { AccountFactsBlock } from './FinanceFacts';
import { StatsTabResults, type StatsTabProps } from './StatsSeriesSection';
import { toCommonQuery, useAdminStats } from './useAdminStats';

const keys = ['activeParents', 'activeChildren', 'completedReadings', 'revenue'];
const metrics = ['completedReadings', 'newParents', 'revenue'] as const;

export function OverviewStatsTab(props: StatsTabProps) {
  const result = useAdminStats(adminStatisticsService.getOverview, toCommonQuery(props.filter), props.filter.range.preset);
  return (
    <div className="admin-stats-overview">
      <StatsTabResults
        {...props}
        {...result}
        keys={keys}
        metrics={metrics}
        side={result.data && <FunnelChart steps={result.data.funnel} title="Hành trình phụ huynh mới" />}
      />
      <AccountFactsBlock range={props.filter.range} />
    </div>
  );
}

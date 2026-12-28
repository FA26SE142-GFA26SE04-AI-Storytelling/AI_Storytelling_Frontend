import FunnelChart from '@/app/components/stats/FunnelChart';
import RevenueCumulativeChart from '@/app/components/stats/RevenueCumulativeChart';
import { useAccess } from '@/app/features/staff/staffAccess';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import { AccountFactsBlock } from './FinanceFacts';
import { PARENTS_PLACE, revenuePoint } from './statLabels';
import { StatsTabResults, type StatsTabProps } from './StatsSeriesSection';
import { toCommonQuery, useAdminStats } from './useAdminStats';

const keys = ['activeParents', 'activeChildren', 'completedReadings', 'revenue'];
const metrics = ['completedReadings', 'newParents', 'revenue'] as const;

export function OverviewStatsTab({ onTab, ...props }: StatsTabProps & { onTab: (tab: 'learning' | 'revenue') => void }) {
  const canOpenParents = useAccess('parent.account.manage').state !== 'Hidden';
  const go = canOpenParents ? props.go : undefined;
  const learning = { place: 'Bé học tập', onOpen: () => onTab('learning') };
  const result = useAdminStats(adminStatisticsService.getOverview, toCommonQuery(props.filter), props.filter.range.preset);
  return (
    <div className="admin-stats-overview">
      <StatsTabResults
        {...props}
        {...result}
        keys={keys}
        metrics={metrics}
        renderSeries={(metric, data) => (metric === 'revenue' ? (
          <RevenueCumulativeChart points={data.series.map(revenuePoint)} previous={data.previousSeries?.map(revenuePoint)} groupBy={data.groupBy} />
        ) : undefined)}
        details={{
          activeParents: go && { place: PARENTS_PLACE, onOpen: () => go('parents') },
          activeChildren: learning,
          completedReadings: learning,
          revenue: { place: 'Doanh thu', onOpen: () => onTab('revenue') },
        }}
        side={result.data && <FunnelChart steps={result.data.funnel} title="Hành trình phụ huynh mới" />}
      />
      <AccountFactsBlock range={props.filter.range} go={go} />
    </div>
  );
}

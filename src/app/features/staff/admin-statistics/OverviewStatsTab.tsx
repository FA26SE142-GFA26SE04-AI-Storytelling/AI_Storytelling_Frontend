import AttentionList from '@/app/components/stats/AttentionList';
import FunnelChart from '@/app/components/stats/FunnelChart';
import { useAdminTodo } from '@/app/features/staff/adminTodo';
import { useAccessLookup, useAccessReady } from '@/app/features/staff/staffAccess';
import { canOpenPage } from '@/app/features/staff/staffPageAccess';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import { AccountFactsBlock } from './FinanceFacts';
import { StatsTabResults, type StatsTabProps } from './StatsSeriesSection';
import { toCommonQuery, useAdminStats } from './useAdminStats';

const keys = ['activeParents', 'activeChildren', 'completedReadings', 'revenue'];
const metrics = ['completedReadings', 'newParents', 'revenue'] as const;

function OverviewAttention({ go }: { go: NonNullable<StatsTabProps['go']> }) {
  const ready = useAccessReady();
  const lookup = useAccessLookup();
  const can = (code: string) => lookup(code).state !== 'Hidden';
  const todo = useAdminTodo(ready, null, can);
  return (
    <AttentionList
      todo={todo}
      go={go}
      canOpen={(page) => ready && canOpenPage('Administrator', page, { has: can })}
    />
  );
}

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
      <section className="pane admin-stats-section">
        <h3 className="sec-h">Cần xử lý</h3>
        {props.go && <OverviewAttention go={props.go} />}
      </section>
    </div>
  );
}

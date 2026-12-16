import { useState } from 'react';
import RankedBars from '@/app/components/stats/RankedBars';
import { count, money } from '@/app/components/stats/statFormat';
import StoryAiSettingsDialog from '@/app/features/staff/StoryAiSettingsDialog';
import { useAccess } from '@/app/features/staff/staffAccess';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import type { AiCostStats, AiCostStatsQuery } from '@/app/types/adminStatistics';
import AiCostBudgetPanel from './AiCostBudgetPanel';
import { StatsTabResults, type StatsTabProps } from './StatsSeriesSection';
import StatsMultiSelect from './StatsMultiSelect';
import { AI_OPERATION_LABEL, FAILURE_SOURCE_LABEL, formatMetric, optionsOf, STORY_SCOPE_LABEL } from './statLabels';
import { toCommonQuery, useAdminStats } from './useAdminStats';

type AiCostFilters = Required<Pick<AiCostStatsQuery, 'scopes'>>;
export const DEFAULT_AI_COST_FILTERS: AiCostFilters = { scopes: [] };

const keys = ['totalCostVnd', 'totalTokens', 'costPerCompletedStoryVnd', 'p90TokensPerStory'];
const metrics = ['costVnd', 'tokens', 'failedTokens'] as const;
const metricLabels = { costVnd: 'Chi phí', tokens: 'Token', failedTokens: 'Token gọi lỗi' };

export function AiCostStatsFilters({ filters, onFilters }: {
  filters: AiCostFilters;
  onFilters: (next: AiCostFilters) => void;
}) {
  return (
    <StatsMultiSelect
      label="Phạm vi"
      options={optionsOf(STORY_SCOPE_LABEL)}
      value={filters.scopes}
      onChange={(scopes) => onFilters({ scopes: scopes as AiCostFilters['scopes'] })}
    />
  );
}

/** Ghi chú khi có token chưa có giá: chi phí hiển thị thấp hơn thực tế. */
function UncostedNotice({ data, canEdit, onEdit }: { data: AiCostStats; canEdit: boolean; onEdit: () => void }) {
  const share = data.summary.uncostedTokenShare?.value ?? 0;
  if (share <= 0) return null;
  const { inputPricePerMillionVnd, outputPricePerMillionVnd } = data.currentBudget;
  const noPrice = inputPricePerMillionVnd === 0 && outputPricePerMillionVnd === 0;
  const hint = 'Nhập đơn giá trong Cài đặt tạo truyện AI.';
  return (
    <p className="notice warn" role="status" data-inline-notice>
      {formatMetric('uncostedTokenShare', share)} token trong kỳ chưa có giá nên chi phí đang thấp hơn thực tế.
      {noPrice && <> {canEdit ? <button type="button" className="link-btn" onClick={onEdit}>{hint}</button> : hint}</>}
    </p>
  );
}

export function AiCostStatsTab({ filters, ...props }: StatsTabProps & { filters: AiCostFilters }) {
  const result = useAdminStats(adminStatisticsService.getAiCost, { ...toCommonQuery(props.filter), ...filters }, props.filter.range.preset);
  const canEdit = useAccess('payment.manage').state !== 'Hidden';
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { data } = result;
  const metric = (key: string) => data?.summary[key]?.value ?? 0;
  const revenueScope = filters.scopes.length > 0 ? 'doanh thu toàn hệ thống' : 'doanh thu';
  const openSettings = () => setSettingsOpen(true);

  return (
    <>
      <StatsTabResults
        {...props}
        {...result}
        keys={keys}
        metrics={metrics}
        metricLabels={metricLabels}
        subtitles={data ? {
          totalCostVnd: `${formatMetric('costToRevenueRate', metric('costToRevenueRate'))} ${revenueScope}`,
          totalTokens: `${formatMetric('failedTokenShare', metric('failedTokenShare'))} từ lần gọi lỗi`,
          costPerCompletedStoryVnd: `trên ${count(metric('completedStories'))} truyện hoàn thành`,
          p90TokensPerStory: `trung vị ${count(metric('medianTokensPerStory'))} · ngân sách ${count(data.currentBudget.tokenBudgetPerCredit)} / lượt`,
        } : undefined}
        cardClassName={(key, value) => key === 'p90TokensPerStory' && data
          && value.value > data.currentBudget.tokenBudgetPerCredit ? 'kpi-card--negative' : undefined}
        notice={data && <UncostedNotice data={data} canEdit={canEdit} onEdit={openSettings} />}
        side={data && <AiCostBudgetPanel data={data} canEdit={canEdit} onEdit={openSettings} />}
      >
        {data && (
          <>
            <section className="pane admin-stats-section admin-stats-detail">
              <RankedBars rows={data.byOperationTokens} title="Token theo việc" format={count}
                labelOf={(key, label) => AI_OPERATION_LABEL[key] ?? label} />
            </section>
            <section className="pane admin-stats-section admin-stats-detail">
              <RankedBars rows={data.byOperationCost} title="Chi phí theo việc" format={money}
                labelOf={(key, label) => AI_OPERATION_LABEL[key] ?? label} />
            </section>
            <section className="pane admin-stats-section admin-stats-detail">
              <RankedBars rows={data.byScope} title="Chi phí theo phạm vi" format={money}
                labelOf={(key, label) => STORY_SCOPE_LABEL[key] ?? label} />
            </section>
            {data.failuresBySource?.some((row) => row.value > 0) && (
              <section className="pane admin-stats-section admin-stats-detail">
                <RankedBars rows={data.failuresBySource} title="Lỗi theo nguồn" format={count} sort={false}
                  labelOf={(key, label) => FAILURE_SOURCE_LABEL[key] ?? label} />
              </section>
            )}
          </>
        )}
      </StatsTabResults>
      {canEdit && (
        <StoryAiSettingsDialog open={settingsOpen} onClose={() => { setSettingsOpen(false); result.retry(); }} />
      )}
    </>
  );
}

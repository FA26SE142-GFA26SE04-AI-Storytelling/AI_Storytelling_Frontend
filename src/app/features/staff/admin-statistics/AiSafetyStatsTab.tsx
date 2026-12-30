import FunnelChart from '@/app/components/stats/FunnelChart';
import RankedBars from '@/app/components/stats/RankedBars';
import { count } from '@/app/components/stats/statFormat';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import type { AiSafetyStatsQuery } from '@/app/types/adminStatistics';
import { StatsTabResults, type StatsTabProps } from './StatsSeriesSection';
import StatsMultiSelect from './StatsMultiSelect';
import { optionsOf, REPORT_REASON_LABEL, REVIEW_OUTCOME_LABEL, STORY_SCOPE_LABEL } from './statLabels';
import { toCommonQuery, useAdminStats } from './useAdminStats';

type AiSafetyFilters = Required<Pick<AiSafetyStatsQuery, 'scopes'>>;
export const DEFAULT_AI_SAFETY_FILTERS: AiSafetyFilters = { scopes: [] };

const keys = ['humanApproved', 'approvalRate', 'avgReviewHours', 'guardrailBlocked'];
const metrics = ['aiStoriesCreated', 'humanApproved', 'contentReports'] as const;

export function AiSafetyStatsFilters({ filters, onFilters }: {
  filters: AiSafetyFilters;
  onFilters: (next: AiSafetyFilters) => void;
}) {
  return (
    <StatsMultiSelect
      label="Phạm vi"
      options={optionsOf(STORY_SCOPE_LABEL)}
      value={filters.scopes}
      onChange={(scopes) => onFilters({ scopes: scopes as AiSafetyFilters['scopes'] })}
    />
  );
}

export function AiSafetyStatsTab({ filters, ...props }: StatsTabProps & { filters: AiSafetyFilters }) {
  const result = useAdminStats(adminStatisticsService.getAiSafety, { ...toCommonQuery(props.filter), ...filters }, props.filter.range.preset);
  const { data } = result;
  const created = data?.summary.aiStoriesCreated;
  const reports = data?.summary.contentReports;
  // Báo cáo nội dung và truyện AI không nằm trong bốn thẻ, nhưng có thì Admin phải thấy.
  const hasOtherData = !!data && ((reports?.value ?? 0) > 0 || (created?.value ?? 0) > 0
    || [...data.pipeline, ...data.byReviewOutcome].some(({ value }) => value > 0));
  return (
    <StatsTabResults
      {...props}
      {...result}
      keys={keys}
      metrics={metrics}
      hasOtherData={hasOtherData}
      subtitles={{
        guardrailBlocked: 'Gồm cả truyện phụ huynh tải lên',
        ...(created && { humanApproved: `trên ${count(created.value)} truyện AI tạo ra` }),
      }}
      samples={data?.sampleSizes}
      side={data && <FunnelChart steps={data.pipeline} title="Quy trình an toàn" unit="yêu cầu tạo truyện" />}
    >
      {data && (
        <>
          <section className="pane admin-stats-section admin-stats-detail">
            <RankedBars rows={data.byReviewOutcome} title="Kết quả duyệt" format={count}
              labelOf={(key, label) => REVIEW_OUTCOME_LABEL[key] ?? label} />
          </section>
          <section className="pane admin-stats-section admin-stats-detail">
            <div className="admin-stats-detail-heading">
              <h3 className="sec-h">Lý do báo cáo nội dung</h3>
              {reports && <strong>{count(reports.value)}</strong>}
            </div>
            <RankedBars rows={data.byReportReason} format={count}
              labelOf={(key, label) => REPORT_REASON_LABEL[key] ?? label} />
          </section>
        </>
      )}
    </StatsTabResults>
  );
}

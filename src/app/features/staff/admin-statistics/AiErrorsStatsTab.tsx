import RankedBars from '@/app/components/stats/RankedBars';
import { count } from '@/app/components/stats/statFormat';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import type { AiErrorsStatsQuery } from '@/app/types/adminStatistics';
import { AiErrorTable } from './AiErrorTable';
import { StatsTabResults, type StatsTabProps } from './StatsSeriesSection';
import StatsMultiSelect from './StatsMultiSelect';
import { AI_ERROR_STEP_LABEL, FAILURE_SOURCE_LABEL, optionsOf, STORY_SCOPE_LABEL } from './statLabels';
import { toCommonQuery, useAdminStats } from './useAdminStats';

type AiErrorsFilters = Required<Pick<AiErrorsStatsQuery, 'scopes' | 'steps' | 'sources'>>;
export const DEFAULT_AI_ERRORS_FILTERS: AiErrorsFilters = { scopes: [], steps: [], sources: [] };

const keys = ['totalErrors', 'affectedUsers', 'affectedStories', 'systemErrors'];
const metrics = ['totalErrors', 'affectedUsers'] as const;

/** Tham số lọc của API là tên enum viết hoa chữ đầu (SafetyCheck), còn khoá trong kết quả viết thường chữ đầu (safetyCheck). */
const enumOptions = (labels: Record<string, string>) =>
  optionsOf(labels).map(({ value, label }) => ({ value: value[0].toUpperCase() + value.slice(1), label }));
const STEP_OPTIONS = enumOptions(AI_ERROR_STEP_LABEL);
const SOURCE_OPTIONS = enumOptions(FAILURE_SOURCE_LABEL);

export function AiErrorsStatsFilters({ filters, onFilters }: {
  filters: AiErrorsFilters;
  onFilters: (next: AiErrorsFilters) => void;
}) {
  return (
    <>
      <StatsMultiSelect label="Phạm vi" options={optionsOf(STORY_SCOPE_LABEL)} value={filters.scopes}
        onChange={(scopes) => onFilters({ ...filters, scopes: scopes as AiErrorsFilters['scopes'] })} />
      <StatsMultiSelect label="Bước" options={STEP_OPTIONS} value={filters.steps}
        onChange={(steps) => onFilters({ ...filters, steps: steps as AiErrorsFilters['steps'] })} />
      <StatsMultiSelect label="Nguồn lỗi" options={SOURCE_OPTIONS} value={filters.sources}
        onChange={(sources) => onFilters({ ...filters, sources: sources as AiErrorsFilters['sources'] })} />
    </>
  );
}

export function AiErrorsStatsTab({ filters, ...props }: StatsTabProps & { filters: AiErrorsFilters }) {
  const result = useAdminStats(adminStatisticsService.getAiErrors, { ...toCommonQuery(props.filter), ...filters }, props.filter.range.preset);
  const { data } = result;

  return (
    <StatsTabResults
      {...props}
      {...result}
      keys={keys}
      metrics={metrics}
      side={data && <RankedBars rows={data.bySource} title="Lỗi theo nguồn" format={count} sort={false}
        labelOf={(key, label) => FAILURE_SOURCE_LABEL[key] ?? label} />}
    >
      {data && (
        <>
          <section className="pane admin-stats-section admin-stats-full">
            <h3 className="sec-h">Lỗi hay gặp</h3>
            <p className="sub">Chỉ tính lỗi còn được lưu. Lỗi đã bị ghi đè khi thử lại có thể không có ở đây.</p>
            <AiErrorTable rows={data.rows} />
          </section>
          <section className="pane admin-stats-section admin-stats-full">
            <RankedBars rows={data.byStep} title="Lỗi theo bước" format={count}
              labelOf={(key, label) => AI_ERROR_STEP_LABEL[key] ?? label} />
          </section>
        </>
      )}
    </StatsTabResults>
  );
}

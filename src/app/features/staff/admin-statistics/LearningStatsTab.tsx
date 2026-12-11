import RankedBars from '@/app/components/stats/RankedBars';
import { count } from '@/app/components/stats/statFormat';
import { AGE_LABEL } from '@/app/lib/storyView';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import type { LearningStatsQuery } from '@/app/types/adminStatistics';
import { StatsTabResults, type StatsTabProps } from './StatsSeriesSection';
import StatsMultiSelect from './StatsMultiSelect';
import { AGE_BAND_CHIP, FEELING_LABEL, QUIZ_BAND_LABEL, STORY_SOURCE_LABEL, optionsOf } from './statLabels';
import { toCommonQuery, useAdminStats } from './useAdminStats';

type LearningFilters = Required<Pick<LearningStatsQuery, 'ageBands' | 'storySources'>>;
export const DEFAULT_LEARNING_FILTERS: LearningFilters = { ageBands: [], storySources: [] };

const keys = ['completedReadings', 'avgMinutesPerChild', 'quizAccuracy', 'wordsCollected'];
const metrics = ['completedReadings', 'quizAccuracy', 'wordsCollected'] as const;

export function LearningStatsFilters({ filters, onFilters }: {
  filters: LearningFilters;
  onFilters: (next: LearningFilters) => void;
}) {
  return (
    <>
      <StatsMultiSelect
        label="Độ tuổi"
        options={optionsOf(AGE_LABEL)}
        value={filters.ageBands}
        onChange={(ageBands) => onFilters({ ...filters, ageBands: ageBands as LearningFilters['ageBands'] })}
      />
      <StatsMultiSelect
        label="Nguồn truyện"
        options={optionsOf(STORY_SOURCE_LABEL)}
        value={filters.storySources}
        onChange={(storySources) => onFilters({ ...filters, storySources: storySources as LearningFilters['storySources'] })}
      />
    </>
  );
}

export function LearningStatsTab({ filters, load = adminStatisticsService.getLearning, ...props }: StatsTabProps & {
  filters: LearningFilters;
  /** Moderator dùng API riêng của hàng đợi kiểm duyệt; mặc định là API thống kê của Administrator. */
  load?: typeof adminStatisticsService.getLearning;
}) {
  const result = useAdminStats(load,{ ...toCommonQuery(props.filter), ...filters }, props.filter.range.preset);
  const { data } = result;
  const activeChildren = data?.summary.activeChildren;
  return (
    <StatsTabResults
      {...props}
      {...result}
      keys={keys}
      metrics={metrics}
      subtitles={activeChildren && { avgMinutesPerChild: `trên ${count(activeChildren.value)} bé` }}
      side={data && (
        <RankedBars rows={data.quizScoreBands} title="Điểm quiz mỗi lượt đọc" format={count} sort={false}
          labelOf={(key, label) => QUIZ_BAND_LABEL[key] ?? label} />
      )}
    >
      {data && (
        <>
          <section className="pane admin-stats-section admin-stats-detail">
            <RankedBars
              title="Truyện được đọc nhiều nhất"
              max={10}
              format={count}
              rows={data.topStories.map(({ storyId, title, completedReadings }) => ({
                key: String(storyId), label: title, value: completedReadings, share: null,
              }))}
            />
          </section>
          <section className="pane admin-stats-section admin-stats-detail">
            <RankedBars rows={data.byFeeling} title="Bé cảm thấy thế nào" format={count}
              labelOf={(key, label) => FEELING_LABEL[key] ?? label} />
          </section>
          <section className="pane admin-stats-section admin-stats-full">
            <h3 className="sec-h">Lượt đọc hoàn thành theo độ tuổi</h3>
            <ul className="admin-stats-age-bands">
              {data.byAgeBand.map(({ key, label, value }) => <li key={key}>{AGE_BAND_CHIP(label)} · {count(value)}</li>)}
            </ul>
          </section>
        </>
      )}
    </StatsTabResults>
  );
}

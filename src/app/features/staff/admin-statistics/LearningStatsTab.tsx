import RankedBars from '@/app/components/stats/RankedBars';
import { count } from '@/app/components/stats/statFormat';
import { AGE_LABEL } from '@/app/lib/storyView';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import type { LearningStatsQuery, TopStory } from '@/app/types/adminStatistics';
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

/** Nhiều truyện trùng tên nên thêm tác giả; truyện gia đình không nêu tên phụ huynh. */
function topStoryLabel({ title, scope, authorName }: TopStory) {
  const author = authorName?.trim() || (scope === 'Parent' ? 'Truyện gia đình' : '');
  return author ? `${title} · ${author}` : title;
}

export function LearningStatsTab({ filters, load = adminStatisticsService.getLearning, ...props }: StatsTabProps & {
  filters: LearningFilters;
  /** Moderator dùng API riêng của hàng đợi kiểm duyệt; mặc định là API thống kê của Administrator. */
  load?: typeof adminStatisticsService.getLearning;
}) {
  const result = useAdminStats(load,{ ...toCommonQuery(props.filter), ...filters }, props.filter.range.preset);
  const { data } = result;
  const activeChildren = data?.summary.activeChildren;
  const quizAnswers = data?.summary.quizAnswers;
  return (
    <StatsTabResults
      {...props}
      {...result}
      keys={keys}
      metrics={metrics}
      subtitles={{
        ...(activeChildren && { avgMinutesPerChild: `trên ${count(activeChildren.value)} bé` }),
        ...(quizAnswers && { quizAccuracy: quizAnswers.value ? `trên ${count(quizAnswers.value)} câu trả lời` : 'chưa có câu trả lời' }),
      }}
      samples={{ avgMinutesPerChild: activeChildren, quizAccuracy: quizAnswers }}
      side={data && (
        <>
          <RankedBars rows={data.quizScoreBands} title="Điểm quiz mỗi lượt đọc" format={count} sort={false}
            labelOf={(key, label) => QUIZ_BAND_LABEL[key] ?? label} />
          <RankedBars rows={data.byAgeBand} title="Lượt đọc hoàn thành theo độ tuổi" format={count} sort={false}
            labelOf={(_, label) => AGE_BAND_CHIP(label)} />
        </>
      )}
    >
      {data && (
        <>
          <section className="pane admin-stats-section admin-stats-detail">
            <RankedBars
              title="Truyện được đọc nhiều nhất"
              max={10}
              format={count}
              shareTotal={data.summary.completedReadings?.value}
              rows={data.topStories.map((story) => ({
                key: String(story.storyId), label: topStoryLabel(story), value: story.completedReadings, share: null,
              }))}
            />
          </section>
          <section className="pane admin-stats-section admin-stats-detail">
            <RankedBars rows={data.byFeeling} title="Bé cảm thấy thế nào" format={count}
              labelOf={(key, label) => FEELING_LABEL[key] ?? label} />
          </section>
        </>
      )}
    </StatsTabResults>
  );
}

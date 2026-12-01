import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import StatCard from '@/app/components/stats/StatCard';
import { count } from '@/app/components/stats/statFormat';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import type { CommonStatsQuery, ContentStatsQuery, TopStory } from '@/app/types/adminStatistics';
import { formatMetric, optionsOf, STORY_SCOPE_FILTER_LABEL, STORY_SCOPE_LABEL, STORY_SOURCE_LABEL, STORY_STATUS_GROUP_LABEL, STORY_STATUS_LABEL, SUMMARY_LABEL } from './statLabels';
import StatsMultiSelect from './StatsMultiSelect';
import StatsBreakdown from './StatsBreakdown';
import StatsSeriesSection from './StatsSeriesSection';
import { useAdminStats } from './useAdminStats';
import '@/app/styles/features/staff/admin-statistics/AdminStatistics.css';

export type ContentFilters = Omit<ContentStatsQuery, keyof CommonStatsQuery>;

export const DEFAULT_CONTENT_FILTERS: ContentFilters = {
  storyStatuses: [], categoryIds: [], sources: [], scopes: [],
};

const seriesOptions = ['storiesCreated', 'storiesApproved', 'readingSessionsCompleted'] as const;

function TopStories({ rows }: { rows: TopStory[] }) {
  return (
    <section className="pane admin-stats-section">
      <h3 className="sec-h">Truyện được đọc nhiều nhất</h3>
      {rows.length === 0 ? <p className="empty-line">Chưa có dữ liệu trong kỳ này.</p> : (
        <div className="st-scroll">
          <table className="stack-table st-table">
            <thead>
              <tr><th>Tên truyện</th><th>Nguồn</th><th>Phạm vi</th><th>Lượt đọc hoàn thành</th></tr>
            </thead>
            <tbody>
              {rows.map(({ storyId, title, source, scope, completedReadings }) => (
                <tr key={storyId}>
                  <td data-label="Tên truyện">{title}</td>
                  <td data-label="Nguồn">{Object.hasOwn(STORY_SOURCE_LABEL, source) ? STORY_SOURCE_LABEL[source] : source}</td>
                  <td data-label="Phạm vi">{Object.hasOwn(STORY_SCOPE_LABEL, scope) ? STORY_SCOPE_LABEL[scope] : scope}</td>
                  <td data-label="Lượt đọc hoàn thành">{count(completedReadings)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function ContentStatsTab({
  common,
  filters,
  onFilters,
}: {
  common: CommonStatsQuery | null;
  filters: ContentFilters;
  onFilters: (filters: ContentFilters) => void;
}) {
  const query = common ? { ...common, ...filters } : null;
  const { data, loading, error, retry } = useAdminStats(adminStatisticsService.content, query);
  const [metric, setMetric] = useState<(typeof seriesOptions)[number]>(seriesOptions[0]);

  const categories = data?.categoryOptions.map(({ id, name, isActive }) => ({
    value: String(id),
    label: isActive ? name : `${name} (ngừng dùng)`,
  })) ?? [];

  return (
    <div className="admin-stats-tab">
      <div className="admin-stats-filters" role="group" aria-label="Bộ lọc nội dung">
        <StatsMultiSelect
          label="Trạng thái"
          options={optionsOf(STORY_STATUS_LABEL)}
          value={filters.storyStatuses}
          onChange={(storyStatuses) => onFilters({ ...filters, storyStatuses })}
        />
        <StatsMultiSelect
          label="Danh mục"
          options={categories}
          value={filters.categoryIds.map(String)}
          onChange={(values) => onFilters({ ...filters, categoryIds: values.map(Number) })}
        />
        <StatsMultiSelect
          label="Nguồn"
          options={optionsOf(STORY_SOURCE_LABEL)}
          value={filters.sources}
          onChange={(sources) => onFilters({ ...filters, sources })}
        />
        <StatsMultiSelect
          label="Phạm vi"
          options={optionsOf(STORY_SCOPE_FILTER_LABEL)}
          value={filters.scopes}
          onChange={(scopes) => onFilters({ ...filters, scopes })}
        />
        <button type="button" className="btn btn-g" onClick={() => onFilters(DEFAULT_CONTENT_FILTERS)}>
          Xoá lọc
        </button>
      </div>
      {common && error && (
        <div className="pane-tools admin-stats-error">
          <p role="alert">Không tải được số liệu</p>
          <button type="button" className="btn btn-s" onClick={retry}>Thử lại</button>
        </div>
      )}
      {common && loading && !data && <p className="pane admin-stats-loading" role="status">Đang tải…</p>}
      {data && (
        <div className="admin-stats-results" aria-busy={common !== null && loading}>
          <div className="ce-stats admin-stats-cards">
            {Object.entries(data.summary).map(([key, summary]) => (
              <StatCard
                key={key}
                icon={BookOpen}
                label={Object.hasOwn(SUMMARY_LABEL, key) ? SUMMARY_LABEL[key] : key}
                value={formatMetric(key, summary.value)}
                change={summary}
              />
            ))}
          </div>
          <StatsSeriesSection
            series={data.series}
            groupBy={data.groupBy}
            metrics={seriesOptions}
            metric={metric}
            onMetric={setMetric}
            format={() => count}
          />
          <StatsBreakdown title="Theo danh mục" rows={data.byCategory} />
          <StatsBreakdown title="Theo nguồn" rows={data.bySource} labels={STORY_SOURCE_LABEL} />
          <StatsBreakdown title="Theo phạm vi" rows={data.byScope} labels={STORY_SCOPE_LABEL} />
          <StatsBreakdown title="Theo trạng thái" rows={data.byStatusGroup} labels={STORY_STATUS_GROUP_LABEL} />
          <TopStories rows={data.topStories} />
        </div>
      )}
    </div>
  );
}

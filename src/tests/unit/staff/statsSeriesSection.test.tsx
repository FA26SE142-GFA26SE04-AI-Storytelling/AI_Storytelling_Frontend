import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { OverviewStatsTab } from '@/app/features/staff/admin-statistics/OverviewStatsTab';
import StatsSeriesSection, { StatsTabResults } from '@/app/features/staff/admin-statistics/StatsSeriesSection';
import { chartValue, formatMetric } from '@/app/features/staff/admin-statistics/statLabels';

const state = vi.hoisted(() => ({ result: {} as Record<string, unknown> }));
vi.mock('@/app/features/staff/admin-statistics/FinanceFacts', () => ({ AccountFactsBlock: () => null }));
vi.mock('@/app/features/staff/staffAccess', () => ({ useAccess: () => ({ state: 'Enabled', reason: null }) }));
vi.mock('@/app/features/staff/admin-statistics/useAdminStats', async (original) => ({
  ...await original<typeof import('@/app/features/staff/admin-statistics/useAdminStats')>(),
  useAdminStats: () => state.result,
}));

const point = (day: number, values: Record<string, number>, month = 11) => {
  const date = `2026-${month}-0${day}`;
  return { bucketStart: date, bucketEnd: date, values };
};
const section = (metric: string, value: number, summary = { [metric]: { value: 80, previous: 57 as number | null, changePercent: 40.4 } }) =>
  renderToStaticMarkup(<StatsSeriesSection series={[point(1, { [metric]: value })]} previousSeries={[point(1, { [metric]: 41 }, 10)]}
    summary={summary} groupBy="day" metrics={[metric]} metric={metric} onMetric={() => {}} format={(key) => (n) => formatMetric(key, n)} />);

it('số đếm vẽ cột và so sánh bằng tổng, không vẽ đường kỳ trước', () => {
  const html = section('completedReadings', 22);
  expect(html).toContain('series-chart-bar');
  expect(html).not.toContain('series-chart-previous-line');
  expect(html).toContain('Cả kỳ: 80 · Kỳ trước: 57');
});

it('tỉ lệ vẫn vẽ đường và có đường kỳ trước', () => {
  const html = section('quizAccuracy', 75);
  expect(html).not.toContain('series-chart-bar');
  expect(html).toContain('series-chart-previous-line');
});

it('tổng của chi phí và token lấy từ thẻ; người gặp lỗi ghi rõ chỉ tính một lần', () => {
  const total = { value: 2148, previous: null, changePercent: null };
  expect(section('costVnd', 500, { totalCostVnd: total })).toContain('Cả kỳ: 2.148 đ<');
  expect(section('failedTokens', 5, {})).not.toContain('Cả kỳ');
  expect(section('affectedUsers', 3)).toContain('mỗi người tính một lần');
});

it('thẻ Chi phí AI và Token có đường xu hướng', () => {
  const values = { costVnd: 10, tokens: 5 };
  const metric = { value: 20, previous: null, changePercent: null };
  const period = { from: '2026-11-01', to: '2026-11-02' };
  const html = renderToStaticMarkup(<StatsTabResults
    filter={{ range: { ...period, preset: 'last30' }, groupBy: 'auto' }} loading={false} error={false} retry={() => {}}
    keys={['totalCostVnd', 'totalTokens', 'p90TokensPerStory']} metrics={['costVnd']}
    data={{ period, previousPeriod: null, groupBy: 'day', previousSeries: null, series: [point(1, values), point(2, values)],
      summary: { totalCostVnd: metric, totalTokens: metric, p90TokensPerStory: metric } }} />);
  expect(html.match(/class="kpi-sparkline"/g)).toHaveLength(2);
});

it('doanh thu ở Toàn cảnh dùng đường cộng dồn như tab Doanh thu', () => {
  const period = { from: '2026-11-01', to: '2026-11-02' };
  const metric = { value: 1, previous: 0, changePercent: null };
  state.result = { loading: false, error: false, retry: vi.fn(), data: {
    period, previousPeriod: null, groupBy: 'day', previousSeries: null, funnel: [],
    series: [point(1, { revenue: 99000, completedReadings: 1 }), point(2, { revenue: 0, completedReadings: 0 })],
    summary: { activeParents: metric, activeChildren: metric, completedReadings: metric, revenue: metric },
  } };
  const props = { filter: { range: { ...period, preset: 'last30' as const }, groupBy: 'auto' as const }, onTab: vi.fn() };
  expect(renderToStaticMarkup(<OverviewStatsTab {...props} />)).toContain('series-chart-bar');
  const view = OverviewStatsTab(props) as unknown as { props: { children: { props: { renderSeries: (metric: string, data: unknown) => React.ReactNode } }[] } };
  const { renderSeries } = view.props.children[0].props;
  const { data } = state.result;
  expect(renderToStaticMarkup(renderSeries('revenue', data))).toContain('Doanh thu cộng dồn từ đầu kỳ');
  expect(renderSeries('completedReadings', data)).toBeUndefined();
});

it('ngày có bé đọc nhưng không trả lời quiz là chưa có dữ liệu, không phải 0%', () => {
  const day = { activeChildren: 2, completedReadings: 1, quizAccuracy: 0 };
  expect(chartValue('quizAccuracy', { ...day, quizAnswers: 0 })).toBeNull();
  expect(chartValue('quizAccuracy', { ...day, quizAnswers: 3 })).toBe(0);
  // Backend cũ chưa trả số câu trả lời.
  expect(chartValue('quizAccuracy', day)).toBe(0);
});

const yearResults = (dataStartDate: string) => {
  const period = { from: '2026-01-01', to: '2026-12-30' };
  const metric = { value: 80, previous: 0, changePercent: null };
  const values = { quizAccuracy: 80 };
  return renderToStaticMarkup(<StatsTabResults
    filter={{ range: { ...period, preset: 'thisYear' }, groupBy: 'auto' }} loading={false} error={false} retry={() => {}}
    meta={{ dataStartDate, today: '2026-12-30' }} keys={['completedReadings']} metrics={['completedReadings', 'quizAccuracy']}
    data={{ period, previousPeriod: { from: '2025-01-02', to: '2025-12-31' }, groupBy: 'month',
      series: [point(1, values)], previousSeries: [point(1, values, 10)], summary: { completedReadings: metric } }} />);
};

it('kỳ trước nằm hẳn trước ngày bắt đầu có dữ liệu thì không so sánh và nói rõ lý do', () => {
  const html = yearResults('2026-06-03');
  expect(html).toContain('Không so với kỳ trước vì hệ thống chỉ có dữ liệu từ 03/06/2026.');
  expect(html).not.toMatch(/Mới|kỳ liền trước|Kỳ trước: 0/);
});

it('kỳ trước có một phần dữ liệu thì vẫn so sánh như cũ', () => {
  const html = yearResults('2025-12-31');
  expect(html).toContain('Mới');
  expect(html).toContain('kỳ liền trước (02/01/2025–31/12/2025)');
  expect(html).not.toContain('Không so với kỳ trước');
});

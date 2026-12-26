import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { OverviewStatsTab } from '@/app/features/staff/admin-statistics/OverviewStatsTab';
import type { OverviewStats } from '@/app/types/adminStatistics';

vi.mock('@/app/features/staff/admin-statistics/FinanceFacts', () => ({ AccountFactsBlock: () => null }));
const state = vi.hoisted(() => ({ result: {} as Record<string, unknown> }));
vi.mock('@/app/features/staff/admin-statistics/useAdminStats', async (original) => ({
  ...await original<typeof import('@/app/features/staff/admin-statistics/useAdminStats')>(),
  useAdminStats: () => state.result,
}));

const period = { from: '2026-11-01', to: '2026-11-30' };
const metric = (value: number) => ({ value, previous: 0, changePercent: null });
const keys = ["activeParents","activeChildren","completedReadings","revenue"];
const props = {
  filter: { range: { ...period, preset: 'last30' as const }, groupBy: 'auto' as const },
  onShowAll: vi.fn(),
  go: vi.fn(),
};
function render(value: number, loading = false) {
  const data: OverviewStats = {
    period, previousPeriod: null, groupBy: 'day', series: [], previousSeries: null,
    summary: { ...Object.fromEntries(keys.map((key) => [key, metric(value)])),
      
    },
    funnel: [],
  };
  state.result = { data, loading, error: false, retry: vi.fn() };
  return renderToStaticMarkup(<OverviewStatsTab {...props} />);
}

it('hiện đúng bốn KPI, thẻ đầu nổi bật và khối phụ', () => {
  const html = render(1);
  expect([...html.matchAll(/<article class="(kpi-card[^"]*)" aria-label="([^"]*)"/g)].map(([, cls, label]) =>
    [cls, label?.replace(/ \d.*$/, '')],
  )).toEqual([["kpi-card kpi-card--hero","Phụ huynh hoạt động"],["kpi-card","Bé đọc truyện"],["kpi-card","Lượt đọc hoàn thành"],["kpi-card","Doanh thu"]]);
  expect(html).toContain('Hành trình phụ huynh mới');
  expect(html).not.toContain('Cần xử lý');
});

it('hiện trạng thái trống khi cả bốn KPI bằng 0', () => {
  const html = render(0);
  expect(html).toContain('Chưa có dữ liệu trong kỳ này');
  expect(html).toContain('Xem toàn thời gian');
  expect(html).not.toContain('kpi-card');
  expect(html).not.toContain('Cần xử lý');
});

it('giữ dữ liệu trong lúc tải lại', () => {
  const html = render(1, true);
  expect(html).toContain('aria-busy="true"');
  expect(html).toContain('kpi-card--hero');
});

it('hiện lỗi và nút thử lại trong tab', () => {
  state.result = { data: null, error: true, loading: false, retry: vi.fn() };
  const html = renderToStaticMarkup(<OverviewStatsTab {...props} />);
  expect(html).toContain('role="alert"');
  expect(html).toContain('Thử lại');
});

it('chỉ hiện so sánh ở thẻ có số kỳ trước', () => {
  render(5);
  const { data } = state.result as { data: OverviewStats };
  data.previousPeriod = { from: '2026-10-02', to: '2026-10-31' };
  data.summary.activeChildren = { value: 5, previous: null, changePercent: null };
  const cards = renderToStaticMarkup(<OverviewStatsTab {...props} />).match(/<article[\s\S]*?<\/article>/g)!;
  expect(cards[0]).toContain('Mới');
  expect(cards[0]).toContain('so với');
  expect(cards[1]).toContain('Bé đọc truyện');
  expect(cards[1]).not.toContain('kpi-card-change');
  expect(cards[1]).not.toContain('so với');
});

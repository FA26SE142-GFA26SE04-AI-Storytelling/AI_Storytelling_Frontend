import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { OverviewStatsTab } from '@/app/features/staff/admin-statistics/OverviewStatsTab';
import type { OverviewStats } from '@/app/types/adminStatistics';

vi.mock('@/app/features/staff/admin-statistics/FinanceFacts', () => ({ AccountFactsBlock: () => null }));
const state = vi.hoisted(() => ({ result: {} as Record<string, unknown>, access: 'Enabled' }));
vi.mock('@/app/features/staff/staffAccess', () => ({ useAccess: () => ({ state: state.access, reason: null }) }));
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
  onTab: vi.fn(),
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

it('mỗi thẻ có nút dẫn tới nơi xem chi tiết; thiếu quyền thì ẩn nút mở Tài khoản phụ huynh', () => {
  const labels = (html: string) => [...html.matchAll(/<button[^>]*class="stat-detail"[^>]*aria-label="([^"]*)"/g)].map(([, label]) => label);
  const tabs = ['Bé đọc truyện: xem chi tiết ở Bé học tập', 'Lượt đọc hoàn thành: xem chi tiết ở Bé học tập', 'Doanh thu: xem chi tiết ở Doanh thu'];
  expect(labels(render(1))).toEqual(['Phụ huynh hoạt động: xem chi tiết ở Tài khoản phụ huynh', ...tabs]);
  state.access = 'Hidden';
  expect(labels(render(1))).toEqual(tabs);
  state.access = 'Enabled';
});

it('bấm thẻ thì mở đúng tab hoặc trang', () => {
  render(1);
  type Details = Record<string, { onOpen: () => void }>;
  const [results] = (OverviewStatsTab(props) as ReactElement<{ children: ReactElement<{ details: Details }>[] }>).props.children;
  const { details } = results.props;
  details.activeParents.onOpen();
  expect(props.go).toHaveBeenCalledExactlyOnceWith('parents');
  details.activeChildren.onOpen();
  details.completedReadings.onOpen();
  details.revenue.onOpen();
  expect(props.onTab.mock.calls).toEqual([['learning'], ['learning'], ['revenue']]);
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

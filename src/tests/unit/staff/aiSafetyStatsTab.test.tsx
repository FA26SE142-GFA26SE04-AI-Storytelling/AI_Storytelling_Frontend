import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { AiSafetyStatsTab } from '@/app/features/staff/admin-statistics/AiSafetyStatsTab';
import type { AiSafetyStats } from '@/app/types/adminStatistics';

const state = vi.hoisted(() => ({ result: {} as Record<string, unknown> }));
vi.mock('@/app/features/staff/admin-statistics/useAdminStats', async (original) => ({
  ...await original<typeof import('@/app/features/staff/admin-statistics/useAdminStats')>(),
  useAdminStats: () => state.result,
}));

const period = { from: '2026-11-01', to: '2026-11-30' };
const metric = (value: number) => ({ value, previous: 0, changePercent: null });
const keys = ["humanApproved","approvalRate","avgReviewHours","guardrailBlocked"];
const props = {
  filter: { range: { ...period, preset: 'last30' as const }, groupBy: 'auto' as const },
  onShowAll: vi.fn(),
  filters: { scopes: [] },
};
function render(value: number, loading = false) {
  const data: AiSafetyStats = {
    period, previousPeriod: null, groupBy: 'day', series: [], previousSeries: null,
    summary: { ...Object.fromEntries(keys.map((key) => [key, metric(value)])),
      aiStoriesCreated: metric(140), contentReports: metric(2),
    },
    pipeline: [], byReviewOutcome: [], byReportReason: [], byAgeBand: [],
  };
  state.result = { data, loading, error: false, retry: vi.fn() };
  return renderToStaticMarkup(<AiSafetyStatsTab {...props} />);
}

it('hiện đúng bốn KPI, thẻ đầu nổi bật và khối phụ', () => {
  const html = render(1);
  expect([...html.matchAll(/<article class="(kpi-card[^"]*)" aria-label="([^"]*)"/g)].map(([, cls, label]) =>
    [cls, label?.replace(/ \d.*$/, '')],
  )).toEqual([["kpi-card kpi-card--hero","Truyện AI được người duyệt"],["kpi-card","Tỉ lệ duyệt"],["kpi-card","Thời gian duyệt TB"],["kpi-card","Yêu cầu bị chặn tự động"]]);
  expect(html).toContain('Quy trình an toàn: AI tạo → người duyệt → đến tay bé');
  expect(html).toContain('trên 140 truyện AI tạo ra');
});

it('hiện trạng thái trống khi cả bốn KPI bằng 0', () => {
  const html = render(0);
  expect(html).toContain('Chưa có dữ liệu trong kỳ này');
  expect(html).toContain('Xem toàn thời gian');
  expect(html).not.toContain('kpi-card');
});

it('giữ dữ liệu trong lúc tải lại', () => {
  const html = render(1, true);
  expect(html).toContain('aria-busy="true"');
  expect(html).toContain('kpi-card--hero');
});

it('hiện lỗi và nút thử lại trong tab', () => {
  state.result = { data: null, error: true, loading: false, retry: vi.fn() };
  const html = renderToStaticMarkup(<AiSafetyStatsTab {...props} />);
  expect(html).toContain('role="alert"');
  expect(html).toContain('Thử lại');
});

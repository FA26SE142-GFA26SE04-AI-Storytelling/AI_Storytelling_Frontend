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
function render(value: number, loading = false, { created = 140, reports = 2, ...rows }: {
  created?: number; reports?: number;
} & Partial<Pick<AiSafetyStats, 'byReportReason' | 'byReviewOutcome' | 'sampleSizes'>> = {}) {
  const data: AiSafetyStats = {
    period, previousPeriod: null, groupBy: 'day', series: [], previousSeries: null,
    summary: { ...Object.fromEntries(keys.map((key) => [key, metric(value)])),
      aiStoriesCreated: metric(created), contentReports: metric(reports),
    },
    pipeline: [], byReviewOutcome: [], byReportReason: [], byAgeBand: [], ...rows,
  };
  state.result = { data, loading, error: false, retry: vi.fn() };
  return renderToStaticMarkup(<AiSafetyStatsTab {...props} />);
}

it('hiện đúng bốn KPI, thẻ đầu nổi bật và khối phụ', () => {
  const html = render(1);
  expect([...html.matchAll(/<article class="(kpi-card[^"]*)" aria-label="([^"]*)"/g)].map(([, cls, label]) =>
    [cls, label?.replace(/ \d.*$/, '')],
  )).toEqual([["kpi-card kpi-card--hero","Truyện AI được người duyệt"],["kpi-card","Tỉ lệ duyệt"],["kpi-card","Thời gian duyệt TB"],["kpi-card","Yêu cầu bị chặn tự động"]]);
  expect(html).toContain('Quy trình an toàn');
  expect(html).toContain('trên 140 truyện AI tạo ra');
  expect(html).toContain('Gồm cả truyện phụ huynh tải lên');
});

it('vẫn hiện báo cáo nội dung khi cả bốn KPI bằng 0', () => {
  const html = render(0, false, {
    created: 0, reports: 1, byReportReason: [{ key: 'Copyright', label: 'Copyright', value: 1, share: null }],
  });
  expect(html).toContain('Lý do báo cáo nội dung');
  expect(html).toContain('Vi phạm bản quyền');
  expect(html).not.toContain('Chưa có dữ liệu trong kỳ này');
});

it('phân biệt kết quả kiểm tra vùng xám với kết quả duyệt', () => {
  const html = render(1, false, {
    byReviewOutcome: ['Approved', 'Cleared', 'Blocked'].map((key) => ({ key, label: key, value: 1, share: null })),
  });
  for (const text of ['Đã duyệt', 'Cho qua sau kiểm tra', 'Chặn sau kiểm tra']) expect(html).toContain(text);
});

it('hiện trạng thái trống khi không có KPI, truyện AI hay báo cáo', () => {
  const html = render(0, false, { created: 0, reports: 0 });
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

it('phễu ghi rõ đếm theo yêu cầu, khác thẻ đếm theo truyện', () => {
  expect(render(1)).toContain('Đếm theo yêu cầu tạo truyện');
});

it('chưa có truyện hay hồ sơ nào được duyệt thì tỉ lệ và thời gian là gạch ngang', () => {
  const html = render(0, false, { sampleSizes: { approvalRate: metric(0), avgReviewHours: metric(0) } });
  expect(html).toContain('aria-label="Tỉ lệ duyệt chưa có dữ liệu"');
  expect(html).toContain('aria-label="Thời gian duyệt TB chưa có dữ liệu"');
});

it('đã từ chối hết thì tỉ lệ duyệt vẫn là 0%', () => {
  const html = render(0, false, { sampleSizes: { approvalRate: metric(3), avgReviewHours: metric(3) } });
  expect(html).toContain('aria-label="Tỉ lệ duyệt 0,0%');
});

import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
import { AiCostStatsTab } from '@/app/features/staff/admin-statistics/AiCostStatsTab';
import type { AiCostStats } from '@/app/types/adminStatistics';

const state = vi.hoisted(() => ({ result: {} as Record<string, unknown>, access: 'Allowed' }));
vi.mock('@/app/features/staff/admin-statistics/useAdminStats', async (original) => ({
  ...await original<typeof import('@/app/features/staff/admin-statistics/useAdminStats')>(),
  useAdminStats: () => state.result,
}));
vi.mock('@/app/features/staff/staffAccess', () => ({
  useAccess: () => ({ state: state.access, reason: null }),
}));
vi.mock('@/app/features/staff/StoryAiSettingsDialog', () => ({ default: () => null }));

const period = { from: '2026-11-14', to: '2026-12-14' };
const metric = (value: number) => ({ value, previous: 0, changePercent: null });
const BUDGET_KEYS = ['lt10', '10to30', '30to50', '50to100', 'exhausted'];
const props = (scopes: ('Parent' | 'Creator')[] = []) => ({
  filter: { range: { ...period, preset: 'last30' as const }, groupBy: 'auto' as const },
  onShowAll: vi.fn(),
  filters: { scopes },
});

function render(summary: Record<string, number> = {}, budget: Partial<AiCostStats['currentBudget']> = {},
  scopes: ('Parent' | 'Creator')[] = [], usage: number[] = [0, 0, 0, 0, 0], failures?: number[]) {
  const values: Record<string, number> = {
    totalCostVnd: 143, totalTokens: 6250, costPerCompletedStoryVnd: 0, p90TokensPerStory: 0, medianTokensPerStory: 0,
    failedTokenShare: 0.472, uncostedTokenShare: 0, costToRevenueRate: 0.0009, completedStories: 0,
    budgetExhausted: 0, toppedUp: 0, abandonedCharged: 0, abandonedRefunded: 0, ...summary,
  };
  const data: AiCostStats = {
    period, previousPeriod: null, groupBy: 'day', series: [], previousSeries: null,
    summary: Object.fromEntries(Object.entries(values).map(([key, value]) => [key, metric(value)])),
    byOperationTokens: [{ key: 'outline', label: 'Dàn ý', value: 6250, share: 1 }],
    byOperationCost: [{ key: 'outline', label: 'Dàn ý', value: 143, share: 1 }],
    byOutcome: [],
    byScope: [{ key: 'Parent', label: 'Phụ huynh', value: 143, share: 1 }, { key: 'Creator', label: 'Nhà sáng tạo', value: 0, share: 0 }],
    budgetUsage: BUDGET_KEYS.map((key, index) => ({ key, label: key, value: usage[index], share: null })),
    failuresBySource: failures && ['system', 'user', 'unknown'].map((key, index) => ({ key, label: key, value: failures[index], share: null })),
    currentBudget: {
      tokenBudgetPerCredit: 250000, inputPricePerMillionVnd: 7500, outputPricePerMillionVnd: 62500, ...budget,
    },
  };
  state.result = { data, loading: false, error: false, forbidden: false, retry: vi.fn() };
  return renderToStaticMarkup(<AiCostStatsTab {...props(scopes)} />);
}

beforeEach(() => { state.access = 'Allowed'; });

it('hiện đúng bốn KPI, thẻ đầu nổi bật', () => {
  const html = render();
  expect([...html.matchAll(/<article class="(kpi-card[^"]*)" aria-label="([^"]*)"/g)].map(([, cls, label]) =>
    [cls, label?.replace(/ \d.*$/, '')],
  )).toEqual([
    ['kpi-card kpi-card--hero', 'Chi phí AI'], ['kpi-card', 'Token đã dùng'],
    ['kpi-card', 'Chi phí / truyện hoàn thành'], ['kpi-card', 'Token / truyện (p90)'],
  ]);
});

it('dòng phụ hiện tỷ lệ doanh thu, token lỗi và số truyện hoàn thành', () => {
  const html = render();
  expect(html).toContain('0,09% doanh thu');
  expect(html).toContain('47,2% từ lần gọi lỗi');
  expect(html).toContain('trên 0 truyện hoàn thành');
  expect(html).not.toContain('doanh thu toàn hệ thống');
});

it('lọc phạm vi thì ghi rõ doanh thu toàn hệ thống', () => {
  expect(render({}, {}, ['Creator'])).toContain('doanh thu toàn hệ thống');
});

it('có token chưa có giá thì hiện ghi chú; không có thì không', () => {
  expect(render({ uncostedTokenShare: 0.25 })).toContain('25,0% token trong kỳ chưa có giá');
  expect(render()).not.toContain('chưa có giá');
});

it('chưa nhập giá thì nhắc nhập giá và hiện "Chưa nhập giá", không hiện 0 đ', () => {
  const html = render({ uncostedTokenShare: 1 }, { inputPricePerMillionVnd: 0, outputPricePerMillionVnd: 0 });
  expect(html).toContain('Nhập đơn giá trong Cài đặt tạo truyện AI');
  expect(html.match(/Chưa nhập giá/g)).toHaveLength(2);
  expect(html).not.toContain('0 đ / 1 triệu token');
});

it('hiện cấu hình hiện tại', () => {
  const html = render();
  expect(html).toContain('7.500 đ / 1 triệu token');
  expect(html).toContain('62.500 đ / 1 triệu token');
  expect(html).toContain('250.000 token / lượt');
  expect(html).toContain('chỉ khi hệ thống lỗi hoặc AI chưa tạo gì');
});

it('hiện lỗi theo nguồn; backend cũ hoặc không có lỗi thì ẩn khối', () => {
  const html = render({}, {}, [], undefined, [2, 1, 1]);
  const block = html.slice(html.indexOf('Lỗi theo nguồn'));
  const positions = ['Hệ thống', 'Người dùng', 'Chưa rõ'].map((label) => block.indexOf(label));
  expect(positions.every((position) => position > 0)).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  expect(render()).not.toContain('Lỗi theo nguồn');
  expect(render({}, {}, [], undefined, [0, 0, 0])).not.toContain('Lỗi theo nguồn');
});

it('mức dùng ngân sách giữ đúng thứ tự API, không sắp theo giá trị', () => {
  const html = render({}, {}, [], [1, 5, 2, 4, 3]);
  const positions = ['Dưới 10%', '10–30%', '30–50%', '50–100%', 'Hết ngân sách'].map((label) => html.indexOf(label));
  expect(positions.every((position) => position >= 0)).toBe(true);
  expect([...positions].sort((a, b) => a - b)).toEqual(positions);
});

it('token / truyện gồm cả học liệu nên không so với ngân sách lượt', () => {
  const p90Card = (html: string) => html.match(/<article class="([^"]*)" aria-label="Token \/ truyện \(p90\)/)?.[1];
  const html = render({ p90TokensPerStory: 300000 });
  expect(p90Card(html)).not.toContain('kpi-card--negative');
  expect(html).toContain('gồm cả học liệu');
  expect(html).not.toContain('· ngân sách');
});

it('chỉ người có payment.manage thấy nút chỉnh ngân sách', () => {
  const unpriced = () => render({ uncostedTokenShare: 1 }, { inputPricePerMillionVnd: 0, outputPricePerMillionVnd: 0 });
  expect(render()).toContain('Chỉnh ngân sách và đơn giá');
  expect(unpriced()).toMatch(/<button[^>]*>Nhập đơn giá/);
  state.access = 'Hidden';
  const html = unpriced();
  expect(html).not.toContain('Chỉnh ngân sách và đơn giá');
  expect(html).toContain('Nhập đơn giá trong Cài đặt tạo truyện AI');
  expect(html).not.toMatch(/<button[^>]*>Nhập đơn giá/);
});

it('bốn KPI bằng 0 thì hiện trạng thái chưa có dữ liệu', () => {
  const html = render({ totalCostVnd: 0, totalTokens: 0 });
  expect(html).toContain('Chưa có dữ liệu trong kỳ này');
  expect(html).not.toContain('kpi-card');
});

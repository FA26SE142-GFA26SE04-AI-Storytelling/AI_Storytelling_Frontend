import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';
import { AiCostStatsTab } from '@/app/features/staff/admin-statistics/AiCostStatsTab';
import type { AiCostStats } from '@/app/types/adminStatistics';

const state = vi.hoisted(() => ({ result: {} as Record<string, unknown>, access: 'Allowed' }));
vi.mock('@/app/features/staff/admin-statistics/useAdminStats', async (original) => ({
  ...await original<typeof import('@/app/features/staff/admin-statistics/useAdminStats')>(),
  useAdminStats: () => state.result,
}));
vi.mock('@/app/features/staff/admin-statistics/FinanceFacts', () => ({ AiCreditFactsBlock: () => <div>Khối lượt AI</div> }));
vi.mock('@/app/features/staff/staffAccess', () => ({
  useAccess: () => ({ state: state.access, reason: null }),
}));

const period = { from: '2026-11-14', to: '2026-12-14' };
const metric = (value: number) => ({ value, previous: 0, changePercent: null });
const BUDGET_KEYS = ['lt10', '10to30', '30to50', '50to100', 'exhausted'];
const props = (scopes: ('Parent' | 'Creator')[] = []) => ({
  filter: { range: { ...period, preset: 'last30' as const }, groupBy: 'auto' as const },
  onShowAll: vi.fn(),
  filters: { scopes },
});

function render(summary: Record<string, number> = {}, budget: Partial<AiCostStats['currentBudget']> = {},
  scopes: ('Parent' | 'Creator')[] = [], usage: number[] = [0, 0, 0, 0, 0], failures?: number[], extra: Partial<AiCostStats> = {}) {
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
    ...extra,
  };
  state.result = { data, loading: false, error: false, forbidden: false, retry: vi.fn() };
  return renderToStaticMarkup(<AiCostStatsTab {...props(scopes)} />);
}

beforeEach(() => { state.access = 'Allowed'; });

it('nút sửa giá và ngân sách dẫn tới nhóm Chi phí AI của trang Cấu hình hệ thống', () => {
  render();
  const go = vi.fn();
  type Edit = { props: { onEdit: () => void } };
  const view = AiCostStatsTab({ ...props(), go }) as { props: { side: Edit; notice: Edit } };
  view.props.side.props.onEdit();
  view.props.notice.props.onEdit();
  expect(go.mock.calls).toEqual(Array(2).fill(['system-settings', null, { group: 'ai-cost' }]));
});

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

it('đã nhập giá mà còn token cũ chưa có chi phí thì nói rõ là lần gọi trước khi nhập giá', () => {
  const html = render({ uncostedTokenShare: 0.25 });
  expect(html).toContain('25,0% token trong kỳ thuộc các lần gọi AI cũ, trước khi nhập đơn giá, nên chi phí đang thấp hơn thực tế.');
  expect(html).not.toContain('chưa có giá');
  expect(render()).not.toContain('thấp hơn thực tế');
});

it('chưa nhập giá thì nhắc nhập giá, không hiện 0 đ', () => {
  const html = render({ uncostedTokenShare: 1 }, { inputPricePerMillionVnd: 0, outputPricePerMillionVnd: 0 });
  expect(html).toContain('token trong kỳ chưa có giá nên chi phí đang thấp hơn thực tế.');
  expect(html).toContain('Nhập đơn giá trong Cài đặt tạo truyện AI');
  expect(html).toContain('Còn đơn giá chưa nhập');
  expect(html).not.toContain('0 đ / 1 triệu token');
});

it('cấu hình hiện tại chỉ ghi ngân sách khi đã đủ đơn giá', () => {
  const html = render();
  expect(html).toContain('Ngân sách: 250.000 token / lượt');
  expect(html).not.toContain('đ / 1 triệu token');
  expect(html).not.toContain('Còn đơn giá chưa nhập');
});

it('không còn khối lỗi theo nguồn vì đã có tab Lỗi AI', () => {
  expect(render({}, {}, [], undefined, [2, 1, 1])).not.toContain('Lỗi theo nguồn');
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
  expect(html).toContain('Khối lượt AI');
});

type StoryCost = Record<string, number>;
const fullCost: StoryCost = {
  costedStories: 3, fullCostPerStoryVnd: 21500, textCostPerStoryVnd: 500, imageCostPerStoryVnd: 15000,
  speechCostPerStoryVnd: 5000, otherMediaCostPerStoryVnd: 1000, maxCostPerStoryVnd: 30200, uncostedMediaCalls: 0,
};
const mediaPrices = { imageOutputPricePerMillionVnd: 1560000, speechOutputPricePerMillionVnd: 234000, speechToTextPricePerMinuteVnd: 416 };

function renderMedia(storyCost: StoryCost, prices: Partial<AiCostStats['currentBudget']> = mediaPrices) {
  render({ costPerCompletedStoryVnd: 700, completedStories: 9 }, prices);
  const data = (state.result as { data: AiCostStats }).data;
  data.storyCost = Object.fromEntries(Object.entries(storyCost).map(([key, value]) => [key, metric(value)]));
  data.byOperationCost.push({ key: 'image', label: 'image', value: 15000, share: 1 }, { key: 'wordTiming', label: 'wordTiming', value: 900, share: 1 });
  return renderToStaticMarkup(<AiCostStatsTab {...props()} />);
}

it('thẻ chi phí hiện chi phí trọn vẹn và số truyện đủ số liệu', () => {
  const card = renderMedia(fullCost).match(/<article[^>]*aria-label="Chi phí \/ truyện hoàn thành[\s\S]*?<\/article>/)?.[0] ?? '';
  expect(card).toContain('21.500');
  expect(card).toContain('trên 3 truyện hoàn thành đủ số liệu');
});

it('tách chi phí một truyện theo văn bản, ảnh, giọng đọc và nêu truyện tốn nhất', () => {
  const html = renderMedia(fullCost);
  const block = html.slice(html.indexOf('Chi phí trung bình một truyện'));
  for (const text of ['Văn bản', 'Ảnh', 'Giọng đọc', '15.000', '5.000', 'Truyện tốn nhất: 30.200']) expect(block).toContain(text);
});

it('chưa có truyện đủ số liệu thì nói rõ thẻ chỉ gồm phần văn bản', () => {
  const html = renderMedia({ ...fullCost, costedStories: 0, fullCostPerStoryVnd: 0, maxCostPerStoryVnd: 0 });
  expect(html).toContain('chỉ phần văn bản, chưa có truyện đủ số liệu');
  expect(html).toContain('Chưa có truyện đủ số liệu trong kỳ này');
  expect(html).not.toContain('Truyện tốn nhất');
});

it('có lần tạo ảnh, giọng đọc chưa có giá thì cảnh báo; thiếu giá thì nhắc nhập', () => {
  const html = renderMedia({ ...fullCost, uncostedMediaCalls: 12 }, { ...mediaPrices, speechToTextPricePerMinuteVnd: 0 });
  expect(html).toContain('12 lần tạo ảnh, giọng đọc trong kỳ chưa có giá nên chi phí đang thấp hơn thực tế');
  expect(html).toMatch(/<button[^>]*>Nhập đơn giá/);
  const priced = renderMedia({ ...fullCost, uncostedMediaCalls: 12 });
  expect(priced).toContain('12 lần tạo ảnh, giọng đọc trong kỳ thuộc các lần gọi AI cũ, trước khi nhập đơn giá');
  expect(priced).not.toMatch(/<button[^>]*>Nhập đơn giá/);
  expect(renderMedia(fullCost)).not.toContain('thấp hơn thực tế');
});

it('nhắc khi còn thiếu một giá media', () => {
  const html = renderMedia(fullCost, { ...mediaPrices, imageOutputPricePerMillionVnd: 0 });
  expect(html).toContain('Còn đơn giá chưa nhập');
  expect(renderMedia(fullCost)).not.toContain('Còn đơn giá chưa nhập');
});

it('nhãn các việc làm media bằng tiếng Việt', () => {
  const html = renderMedia(fullCost);
  expect(html).toContain('Tạo ảnh');
  expect(html).toContain('Căn chữ theo giọng đọc');
});

it('backend cũ chưa trả chi phí media thì giữ cách hiển thị cũ', () => {
  const html = render({ costPerCompletedStoryVnd: 700, completedStories: 9 });
  expect(html).toContain('trên 9 truyện hoàn thành');
  for (const text of ['Chi phí trung bình một truyện', 'Giá ảnh', 'Giá nghe lại', 'đủ số liệu']) expect(html).not.toContain(text);
});

it('gộp token vào chi phí theo việc', () => {
  const html = render({}, {}, [], undefined, undefined, {
    byOperationCost: [
      { key: 'outline', label: 'outline', value: 143, share: null },
      { key: 'image', label: 'image', value: 900, share: null },
    ],
  });
  expect(html).toContain('Chi phí theo việc');
  expect(html).toContain('Dàn ý · 6.250 token');
  expect(html).toContain('<span>Tạo ảnh</span>');
  expect(html).not.toContain('Token theo việc');
});

it('chưa có chi phí thì hiện token theo việc', () => {
  const html = render({}, {}, [], undefined, undefined, {
    byOperationCost: [{ key: 'outline', label: 'outline', value: 0, share: null }],
  });
  expect(html).toContain('Token theo việc');
  expect(html).not.toContain('Chi phí theo việc');
});

it('chi phí theo phạm vi chiếm trọn hàng khi có chi phí một truyện', () => {
  const scopeClass = (html: string) => html.slice(0, html.indexOf('Chi phí theo phạm vi')).match(/<section class="([^"]*)"/g)!.at(-1);
  expect(scopeClass(renderMedia(fullCost))).toContain('admin-stats-full');
  expect(scopeClass(render())).toContain('admin-stats-detail');
});

it('kỳ không có doanh thu thì nói rõ, không ghi 0% doanh thu', () => {
  const html = render({ costToRevenueRate: 0 }, {}, [], undefined, undefined, { revenueVnd: 0 });
  expect(html).toContain('chưa có doanh thu trong kỳ');
  expect(html).not.toContain('0,0% doanh thu');
  expect(render({}, {}, [], undefined, undefined, { revenueVnd: 157000 })).toContain('0,09% doanh thu');
});

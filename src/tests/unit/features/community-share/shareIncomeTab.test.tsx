import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ShareIncomeTab from '@/app/features/community-share/ShareIncomeTab';
import { CreatorIncomeTab } from '@/app/features/staff/CreatorIncomeTab';
import { defaultPeriod, lastMonths } from '@/app/lib/monthPeriods';
import { createHost } from '../../helpers/hookHost';
import { ok } from './fixtures';

const api = vi.hoisted(() => ({ revenue: vi.fn(), content: vi.fn(), payouts: vi.fn(), info: [] as string[] }));
vi.mock('react', async (original) => {
  const { hooks } = await import('../../helpers/hookHost');
  return { ...(await original<typeof import('react')>()), ...hooks, useMemo: (make: () => unknown) => make() };
});
vi.mock('@/app/components/stats/PeriodPicker', () => ({ default: () => null }));
vi.mock('@/app/components/stats/useMonthlyStats', () => ({ useMonthlyStats: () => [] }));
vi.mock('@/app/components/stats/MonthBars', () => ({ default: () => null }));
vi.mock('@/app/components/stats/RankedBars', () => ({ default: () => null }));
vi.mock('@/app/components/stats/StatsEmpty', () => ({ default: () => <p>chưa có số liệu</p> }));
vi.mock('@/app/components/stats/KpiCard', () => ({ default: ({ label, info }: { label: string; info?: string }) => <p>{label} {info}</p> }));
vi.mock('@/app/services/creatorStatisticsService', () => ({ creatorStatisticsService: { revenue: api.revenue, content: api.content } }));
vi.mock('@/app/services/creatorAdminService', async (original) => ({ ...(await original<object>()), creatorSelfService: { payouts: api.payouts } }));
vi.mock('@/app/services/parentIncomeService', () => ({ parentIncomeService: { enrollment: async () => ({ success: true, status: 200, message: '', data: { status: 'Approved', showPayouts: true } }) } }));
vi.mock('@/app/services/notificationRealtime', () => ({ subscribeActivity: () => () => {} }));

const revenue = (reads: number, vnd: number) => ok({ periodStart: '2026-12-01', periodEnd: '2026-12-24', readingFundRate: 0.4, creativeFundRate: 0.1, minimumReadSeconds: 60,
  validReadsPerStoryPerChildPerDay: 3, validReadsPerChildPerDay: 10, validReadsPerFamilyPerMonth: 200, myValidReads: reads, estimatedEarningsVnd: vnd, stories: [] });
let host: ReturnType<typeof createHost>;
const settle = async () => { for (let i = 0; i < 4; i++) await host.settle(); };
beforeEach(() => {
  api.revenue.mockResolvedValue(revenue(4, 9000));
  api.payouts.mockResolvedValue(ok({ balanceVnd: 0, payoutAccount: null, reminder: null, payouts: [], earnings: [] }));
});
afterEach(() => host.unmount());

it('hiện thu nhập và nơi nhập thông tin nhận tiền, không có chữ dành cho nhà sáng tạo', async () => {
  host = createHost(() => <ShareIncomeTab />);
  await settle();
  expect(host.text()).toContain('Thu nhập');
  expect(host.text()).toContain('Quỹ tác giả lấy');
  expect(host.text()).toContain('số dư ở phần Nhận tiền');
  expect(host.button('Nhập thông tin')).toBeDefined();
  expect(host.text()).not.toMatch(/Creator|Đối tác|nhà sáng tạo/i);
  expect(api.content).not.toHaveBeenCalled();
});

it('phụ huynh thấy phần nhận tiền trước, bảng chi tiết thu gọn sẵn', async () => {
  host = createHost(() => <ShareIncomeTab />);
  await settle();
  const headings = host.nodes().filter((n) => n.type === 'h3').map((n) => n.props.children);
  expect(headings.indexOf('Nhận tiền')).toBeGreaterThanOrEqual(0);
  expect(headings.indexOf('Thu nhập từ truyện chia sẻ')).toBeGreaterThan(headings.indexOf('Nhận tiền'));
  const details = host.find((type) => type === 'details');
  expect(details).toBeDefined();
  expect(details?.open).toBeFalsy();
  expect(host.text()).toContain('Lịch sử nhận tiền và các kỳ đã chốt');
});

it('chưa có lượt đọc thì không báo lỗi', async () => {
  api.revenue.mockResolvedValue(revenue(0, 0));
  host = createHost(() => <ShareIncomeTab />);
  await settle();
  expect(host.text()).toContain('chưa có số liệu');
  expect(host.find((_, p) => p.role === 'alert')).toBeUndefined();
});

it('đổi kỳ mà tải lỗi: không để số của kỳ cũ, có nút Thử lại', async () => {
  const months = lastMonths(6);
  let period = defaultPeriod();
  host = createHost(() => <CreatorIncomeTab period={period} months={months} audience="parent" />);
  await settle();
  expect(host.text()).toContain('Quỹ tác giả lấy');
  api.revenue.mockResolvedValue({ success: false, status: 500, message: 'Mất mạng', data: null });
  period = { ...period, start: '2026-01-01', end: '2026-01-31' };
  host.render(); await settle();
  expect(host.text()).toContain('Mất mạng');
  expect(host.text()).not.toContain('Quỹ tác giả lấy');
  expect(host.button('Thử lại')).toBeDefined();
});

it('khu nhà sáng tạo giữ nguyên câu chữ', async () => {
  const period = defaultPeriod(); const months = lastMonths(6);
  host = createHost(() => <CreatorIncomeTab period={period} months={months} />);
  await settle();
  expect(host.text()).toContain('Quỹ nhà sáng tạo lấy');
});

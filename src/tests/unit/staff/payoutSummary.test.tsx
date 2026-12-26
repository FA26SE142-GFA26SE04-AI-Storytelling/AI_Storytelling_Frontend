import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PayoutSummary } from '@/app/features/staff/PayoutSummary';
import { fmt } from '@/app/features/staff/ui';
import type { CreatorPayout, CreatorPayoutOverview } from '@/app/types/creatorAdmin';
import { createHost } from '../helpers/hookHost';

const api = vi.hoisted(() => ({ revenue: vi.fn() }));
vi.mock('react', async (original) => {
  const { hooks } = await import('../helpers/hookHost');
  return { ...(await original<typeof import('react')>()), ...hooks };
});
vi.mock('@/app/services/creatorStatisticsService', () => ({ creatorStatisticsService: { revenue: api.revenue } }));

const account = { bankName: 'Ngân hàng A', accountNumber: '001234', accountHolderName: 'CHỦ TÀI KHOẢN', updatedAt: '2026-12-01T00:00:00Z' };
const held = { ...account, holdUntil: '2026-12-29T08:00:00Z' };
const overview = (over: Partial<CreatorPayoutOverview> = {}): CreatorPayoutOverview => ({
  creatorUserId: 42, username: 'tacgia', fullName: 'Tác giả A', balanceVnd: 65_000, minimumPayoutVnd: 100_000, periodCloseDay: 8,
  hasPayoutAccount: true, reminder: null, payoutAccount: account, payouts: [], earnings: [], ...over,
});
const payout = (payoutId: number, amountVnd: number, status: CreatorPayout['status']) =>
  ({ payoutId, amountVnd, status }) as CreatorPayout;
const revenue = (unclosedEstimatedEarningsVnd?: number) =>
  ({ success: true, status: 200, message: '', data: { unclosedEstimatedEarningsVnd } });

let host: ReturnType<typeof createHost>;
let data: CreatorPayoutOverview;
const show = async (next: CreatorPayoutOverview = overview()) => {
  data = next;
  host = createHost(() => <PayoutSummary data={data} />);
  await host.settle();
};
const progress = () => host.find((_, p) => p.role === 'progressbar');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-26T03:00:00Z') });
  api.revenue.mockReset().mockResolvedValue(revenue(12_400));
});
afterEach(() => { host.unmount(); vi.useRealTimers(); });

it('hiện số dư, trạng thái, tiến độ và khoản chưa chốt', async () => {
  await show();
  expect(api.revenue).toHaveBeenCalledTimes(1);
  expect(api.revenue).toHaveBeenCalledWith('2026-11-01', '2026-12-26', expect.any(AbortSignal));
  for (const text of ['65.000 đ', 'Đang tích luỹ', 'Còn 35.000 đ nữa là đạt mức chi tối thiểu 100.000 đ.',
    '65%', '12.400 đ', 'Chưa nhận lần nào', 'từ ngày 8 của tháng sau']) expect(host.text()).toContain(text);
  expect(progress()).toMatchObject({ 'aria-label': 'Tiến độ tới mức chi tối thiểu', 'aria-valuenow': 65_000, 'aria-valuemax': 100_000 });
});

it.each([
  [{ balanceVnd: 0 }, 'Chưa có số dư', 'Số dư tăng khi thu nhập của kỳ được chốt.', true],
  [{ balanceVnd: 120_000, payoutAccount: null }, 'Thiếu thông tin nhận tiền', 'Nhập thông tin nhận tiền để được chi trả.', false],
  [{ balanceVnd: 120_000, payoutAccount: held }, 'Đang tạm giữ', `Lần chi được tạm giữ đến ${fmt(held.holdUntil)}.`, false],
  [{ balanceVnd: 120_000 }, 'Đủ điều kiện chi', 'Chờ quản trị viên chuyển khoản.', false],
])('trạng thái %#', async (over, label, sentence, hasBar) => {
  await show(overview(over));
  expect(host.text()).toContain(label);
  expect(host.text()).toContain(sentence);
  expect(Boolean(progress())).toBe(hasBar);
  expect(host.text()).not.toMatch(/Creator|nhà sáng tạo/i);
});

it('số dư âm: thanh ở mức 0', async () => {
  await show(overview({ balanceVnd: -500 }));
  expect(progress()).toMatchObject({ 'aria-valuenow': 0 });
  expect(host.text()).not.toContain('Còn ');
});

it('đã nhận không tính lần đã huỷ', async () => {
  await show(overview({ payouts: [payout(1, 100_000, 'Paid'), payout(2, 70_000, 'Cancelled'), payout(3, 150_000, 'Paid')] }));
  expect(host.text()).toContain('250.000 đ · 2 lần');
});

it('đang tải hiện "…"', async () => {
  api.revenue.mockReturnValue(new Promise(() => {}));
  await show();
  expect(host.text()).toContain('…');
  expect(host.text()).not.toContain('Chưa tải được');
});

it.each([
  ['success: false', () => Promise.resolve({ success: false, status: 500, message: 'Lỗi', data: null })],
  ['promise bị reject', () => Promise.reject(new Error('Mất mạng'))],
  ['thiếu trường unclosedEstimatedEarningsVnd', () => Promise.resolve(revenue())],
])('khoản chưa chốt lỗi (%s) không ảnh hưởng số dư', async (_kind, respond) => {
  api.revenue.mockImplementation(respond);
  await show();
  expect(host.text()).toContain('—');
  expect(host.text()).toContain('Chưa tải được');
  expect(host.text()).toContain('65.000 đ');
  expect(host.find((_, p) => p.role === 'alert')).toBeUndefined();
});

it('khoản chưa chốt bằng 0 hiện "0 đ", không phải lỗi', async () => {
  api.revenue.mockResolvedValue(revenue(0));
  await show();
  // So cả nội dung thẻ: "65.000 đ" cũng chứa chuỗi "0 đ".
  expect(host.nodes().some((n) => n.props.children === '0 đ')).toBe(true);
  expect(host.text()).not.toContain('Chưa tải được');
});

it('tổng quan mới thì bỏ số cũ, tải lại và bỏ qua kết quả về muộn', async () => {
  await show();
  expect(host.text()).toContain('12.400 đ');

  let answerSecond: (value: unknown) => void = () => {};
  api.revenue.mockReturnValueOnce(new Promise((resolve) => { answerSecond = resolve; }));
  data = overview();
  host.render(); await host.settle();
  expect(host.text()).not.toContain('12.400 đ');
  expect(host.text()).toContain('…');

  api.revenue.mockResolvedValueOnce(revenue(3_000));
  data = overview();
  host.render(); await host.settle();
  expect((api.revenue.mock.calls[1][2] as AbortSignal).aborted).toBe(true);
  answerSecond(revenue(9_999));
  await host.settle();
  expect(host.text()).toContain('3.000 đ');
  expect(host.text()).not.toContain('9.999 đ');
});

it('khoảng ngày theo giờ Việt Nam lúc rạng sáng ngày 1', async () => {
  vi.setSystemTime(new Date('2026-12-31T18:00:00Z'));
  await show();
  expect(api.revenue).toHaveBeenCalledWith('2026-12-01', '2027-01-01', expect.any(AbortSignal));
});

it('API cũ thiếu mức tối thiểu và ngày chốt', async () => {
  await show(overview({ minimumPayoutVnd: undefined, periodCloseDay: undefined }));
  expect(host.text()).not.toMatch(/NaN|undefined|mức chi tối thiểu|được chốt vào số dư từ ngày/);
  expect(host.text()).toContain('Số tiền là số trước thuế.');
  expect(progress()).toBeUndefined();
});

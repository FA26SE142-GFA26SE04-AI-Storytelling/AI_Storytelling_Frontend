import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ParentBalanceCard from '@/app/features/account/ParentBalanceCard';
import { createHost } from '../helpers/hookHost';

const access = vi.hoisted(() => ({ ready: true, state: 'Allowed' }));
const api = vi.hoisted(() => ({ revenue: vi.fn(), payouts: vi.fn(), listeners: new Set<() => void>() }));
vi.mock('react', async (original) => {
  const { hooks } = await import('../helpers/hookHost');
  return { ...(await original<typeof import('react')>()), ...hooks, useMemo: (make: () => unknown) => make() };
});
vi.mock('@/app/features/staff/staffAccess', () => ({
  useAccess: (code: string) => ({ state: code === 'parent.payout.view_own' ? access.state : 'Hidden', reason: null }),
  useAccessReady: () => access.ready,
}));
vi.mock('@/app/services/creatorStatisticsService', () => ({ creatorStatisticsService: { revenue: api.revenue } }));
vi.mock('@/app/services/creatorAdminService', async (original) => ({ ...(await original<object>()), creatorSelfService: { payouts: api.payouts } }));
vi.mock('@/app/services/notificationRealtime', () => ({
  subscribeActivity: (topics: string[], run: () => void) => {
    if (topics.includes('creator_payouts')) api.listeners.add(run);
    return () => { api.listeners.delete(run); };
  },
}));

const overview = (over: Record<string, unknown> = {}) => ({
  success: true, status: 200, message: '',
  data: { balanceVnd: 0, minimumPayoutVnd: 0, periodCloseDay: 8, payoutAccount: null, reminder: null, payouts: [], earnings: [], ...over },
});
const paid = { payoutId: 1, transferredOn: '2026-12-01', amountVnd: 20000, bankTransactionCode: 'FT1', bankName: 'VCB', accountNumber: '123456', status: 'Paid', cancelledAt: null, cancelReason: null };

let host: ReturnType<typeof createHost>;
const settle = async () => { for (let i = 0; i < 4; i++) await host.settle(); };
const open = async () => { host = createHost(() => <ParentBalanceCard />); await settle(); };
beforeEach(() => { vi.clearAllMocks(); api.listeners.clear(); Object.assign(access, { ready: true, state: 'Allowed' }); });
afterEach(() => host.unmount());

it('không hiện gì khi đang tải, khi lỗi và khi chưa từng có thu nhập', async () => {
  api.payouts.mockReturnValue(new Promise(() => {}));
  await open();
  expect(host.nodes()).toHaveLength(0);
  host.unmount();
  api.payouts.mockResolvedValue({ success: false, status: 403, message: 'Không có quyền', data: null });
  await open();
  expect(host.nodes()).toHaveLength(0);
  host.unmount();
  api.payouts.mockResolvedValue(overview());
  await open();
  expect(host.nodes()).toHaveLength(0);
});

it('còn số dư: nói tính năng đã ngừng, hiện số tiền và nơi nhập thông tin nhận tiền', async () => {
  api.payouts.mockResolvedValue(overview({ balanceVnd: 35000 }));
  await open();
  expect(host.text()).toContain('Số dư thu nhập');
  expect(host.text()).toContain('Tính năng chia sẻ truyện lên cộng đồng đã ngừng. Bạn vẫn nhận được số dư còn lại.');
  expect(host.text()).toContain('35.000');
  expect(host.button('Nhập thông tin')).toBeDefined();
});

it('hết số dư nhưng đã từng nhận tiền thì vẫn xem được lịch sử', async () => {
  api.payouts.mockResolvedValue(overview({ payouts: [paid] }));
  await open();
  expect(host.text()).toContain('Số dư thu nhập');
  expect(host.text()).toContain('20.000');
  // Phụ huynh không kiếm thêm được nữa nên không hứa số dư sẽ tăng.
  expect(host.text()).not.toContain('Số dư tăng khi');
  expect(host.text()).not.toContain('Bạn vẫn nhận được số dư còn lại');
});

it('không nói mức chi tối thiểu, không gọi hay hiện thu nhập ước tính', async () => {
  api.payouts.mockResolvedValue(overview({ balanceVnd: 35000, minimumPayoutVnd: 200000 }));
  await open();
  expect(host.text()).not.toContain('mức chi tối thiểu');
  expect(host.text()).not.toContain('Chưa chốt (ước tính)');
  expect(host.text()).toContain('Thiếu thông tin nhận tiền');
  expect(api.revenue).not.toHaveBeenCalled();
});

it('kỳ cuối vừa chốt vào số dư thì thẻ tự hiện', async () => {
  api.payouts.mockResolvedValue(overview());
  await open();
  expect(host.nodes()).toHaveLength(0);
  api.payouts.mockResolvedValue(overview({ balanceVnd: 35000 }));
  api.listeners.forEach((run) => run());
  await settle();
  expect(host.text()).toContain('35.000');
});

it('phản hồi cũ về sau không che số dư mới', async () => {
  let answerFirst = (_: unknown) => {};
  api.payouts.mockReturnValueOnce(new Promise((resolve) => { answerFirst = resolve; }));
  await open();
  api.payouts.mockResolvedValue(overview({ balanceVnd: 35000 }));
  api.listeners.forEach((run) => run());
  await settle();
  expect(host.text()).toContain('35.000');
  answerFirst(overview());
  await settle();
  expect(host.text()).toContain('35.000');
});

it('lần tải lại bị lỗi thì vẫn nhận phản hồi trước đó', async () => {
  let answerFirst = (_: unknown) => {};
  api.payouts.mockReturnValueOnce(new Promise((resolve) => { answerFirst = resolve; }));
  await open();
  api.payouts.mockResolvedValueOnce({ success: false, status: 500, message: 'Lỗi', data: null });
  api.listeners.forEach((run) => run());
  await settle();
  api.payouts.mockResolvedValue(overview({ balanceVnd: 35000 }));
  answerFirst(overview({ balanceVnd: 35000 }));
  await settle();
  expect(host.text()).toContain('Số dư thu nhập');
});

it('thiếu quyền xem chi trả: không gọi API, không hiện thẻ, kể cả khi có thông báo chi trả', async () => {
  access.state = 'Hidden';
  api.payouts.mockResolvedValue(overview({ balanceVnd: 35000 }));
  await open();
  api.listeners.forEach((run) => run());
  await settle();
  expect(api.payouts).not.toHaveBeenCalled();
  expect(host.nodes()).toHaveLength(0);
});

it('quyền tải xong sau khi mở trang: chờ rồi mới gọi API', async () => {
  access.ready = false;
  api.payouts.mockResolvedValue(overview());
  await open();
  expect(api.payouts).not.toHaveBeenCalled();
  access.ready = true;
  await settle();
  expect(api.payouts).toHaveBeenCalledTimes(1);
});

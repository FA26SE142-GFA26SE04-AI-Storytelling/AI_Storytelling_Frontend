import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createHost } from '../helpers/hookHost';

const env = vi.hoisted(() => ({ tab: '', ready: true, payouts: true }));
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  ...(await import('../helpers/hookHost')).hooks,
}));
vi.mock('@/app/features/staff/staffAccess', () => ({
  useAccess: (code: string) => ({ state: code !== 'creator.payout.view_own' || env.payouts ? 'Allowed' : 'Hidden', reason: null }),
  useAccessReady: () => env.ready,
}));
vi.mock('@/app/lib/urlQuery', () => ({ useUrlQuery: () => [new URLSearchParams(env.tab ? { tab: env.tab } : {}), () => {}] }));
vi.mock('@/app/features/staff/ui', () => ({ Page: 'div' }));
vi.mock('@/app/components/stats/PeriodPicker', () => ({ default: () => <p>[chọn kỳ]</p> }));
vi.mock('@/app/components/stats/StatTabs', () => ({
  default: ({ items, value }: { items: { id: string; label: string }[]; value: string }) => <p>{`[tab ${items.map((x) => x.label).join('|')}; ${value}]`}</p>,
}));
vi.mock('@/app/features/staff/creator-statistics/CreatorOverviewTab', () => ({ CreatorOverviewTab: () => <p>[trang tổng quan]</p> }));
vi.mock('@/app/features/staff/CreatorReadingTab', () => ({ CreatorReadingTab: () => null }));
vi.mock('@/app/features/staff/CreatorIncomeTab', () => ({ CreatorIncomeTab: () => null }));
vi.mock('@/app/features/staff/CreatorContentTab', () => ({ default: () => null }));
vi.mock('@/app/features/staff/CreatorPayoutsTab', () => ({ CreatorPayoutsTab: () => <p>[trang nhận tiền]</p> }));

import { CreatorStatistics } from '@/app/features/staff/CreatorStatistics';

let host: ReturnType<typeof createHost>;
const open = (over: Partial<typeof env>) => { Object.assign(env, over); host = createHost(() => <CreatorStatistics go={() => {}} target={null} />); return host.text(); };
beforeEach(() => { Object.assign(env, { tab: '', ready: true, payouts: true }); });
afterEach(() => host.unmount());

it('có quyền: thông báo mở thẳng tab Nhận tiền', () => {
  const text = open({ tab: 'payouts' });
  expect(text).toContain('Nhận tiền; payouts]');
  expect(text).toContain('[trang nhận tiền]');
  expect(text).not.toContain('[chọn kỳ]');
});

it('thiếu quyền: không có tab Nhận tiền, đường dẫn cũ về Tổng quan', () => {
  const text = open({ tab: 'payouts', payouts: false });
  expect(text).not.toContain('Nhận tiền');
  expect(text).not.toContain('[trang nhận tiền]');
  expect(text).toContain('; overview]');
  expect(text).toContain('[trang tổng quan]');
  expect(text).toContain('[chọn kỳ]');
});

it('đang tải quyền ở tab Nhận tiền: chờ, chưa mở tab nào', async () => {
  const text = open({ tab: 'payouts', ready: false });
  expect(text).toContain('Đang tải…');
  expect(text).not.toContain('[trang');
  env.ready = true;
  await host.settle();
  expect(host.text()).toContain('[trang nhận tiền]');
});

it('đang tải quyền ở trang thường: hiện Tổng quan ngay, chưa hứa tab Nhận tiền', () => {
  const text = open({ ready: false });
  expect(text).toContain('[trang tổng quan]');
  expect(text).not.toContain('Nhận tiền');
});

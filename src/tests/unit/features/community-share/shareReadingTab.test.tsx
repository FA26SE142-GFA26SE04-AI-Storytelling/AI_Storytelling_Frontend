import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import CommunityShareWorkspace from '@/app/features/community-share/CommunityShareWorkspace';
import ShareReadingTab from '@/app/features/community-share/ShareReadingTab';
import { CreatorReadingTab } from '@/app/features/staff/CreatorReadingTab';
import { defaultPeriod, lastMonths } from '@/app/lib/monthPeriods';
import { createHost } from '../../helpers/hookHost';
import { ok } from './fixtures';

const api = vi.hoisted(() => ({ reading: vi.fn(), content: vi.fn(), setQuery: vi.fn(), query: '' }));
vi.mock('react', async (original) => {
  const { hooks } = await import('../../helpers/hookHost');
  return { ...(await original<typeof import('react')>()), ...hooks, useMemo: (make: () => unknown) => make() };
});
vi.mock('@/app/lib/urlQuery', () => ({ useUrlQuery: () => [new URLSearchParams(api.query), api.setQuery] }));
vi.mock('@/app/features/community-share/ShareList', () => ({ default: () => <p>danh sách</p> }));
vi.mock('@/app/features/community-share/ShareIncomeTab', () => ({ default: () => <p>thu nhập của tôi</p> }));
vi.mock('@/app/features/community-share/ShareEditor', () => ({ default: () => null }));
vi.mock('@/app/components/stats/PeriodPicker', () => ({ default: () => null }));
vi.mock('@/app/components/stats/useMonthlyStats', () => ({ useMonthlyStats: () => [] }));
vi.mock('@/app/components/stats/MonthBars', () => ({ default: () => null }));
vi.mock('@/app/components/stats/StatsEmpty', () => ({ default: () => <p>chưa có số liệu</p> }));
vi.mock('@/app/components/stats/KpiCard', () => ({ default: ({ label, metric }: { label: string; metric: { value: number } }) => <p>{label}: {metric.value}</p> }));
vi.mock('@/app/services/creatorStatisticsService', () => ({ creatorStatisticsService: { reading: api.reading, content: api.content } }));
vi.mock('@/app/services/parentIncomeService', () => ({ parentIncomeService: { enrollment: async () => ({ success: true, status: 200, message: '', data: { status: 'Approved', showPayouts: true } }) } }));
vi.mock('@/app/services/notificationRealtime', () => ({ subscribeActivity: () => () => {} }));

const row = { storyId: 70, title: 'Ếch con', ageBand: 'Age6To8', genre: 'Ngụ ngôn', isPublished: true, views: 9, favorites: 2, completedReadings: 6, validReads: 4, completionRate: 0.67 };
const reading = (rows = [row]) => ok({ periodStart: '2026-12-01', periodEnd: '2026-12-24', views: 9 * rows.length, favorites: 2 * rows.length, completedReadings: 6 * rows.length,
  validReads: 4 * rows.length, completionRate: rows.length ? 0.67 : 0, stories: rows });
let host: ReturnType<typeof createHost>;
const settle = async () => { for (let i = 0; i < 4; i++) await host.settle(); };
beforeEach(() => { vi.clearAllMocks(); api.query = ''; api.reading.mockResolvedValue(reading()); });
afterEach(() => host.unmount());

it('hiện lượt đọc theo truyện, không có chữ dành cho nhà sáng tạo, không gọi thống kê nội dung', async () => {
  host = createHost(() => <ShareReadingTab />);
  await settle();
  for (const text of ['Lượt đọc hợp lệ: 4', 'Lượt xem: 9', 'Đọc xong: 6', 'Tỉ lệ đọc xong', 'Ếch con']) expect(host.text()).toContain(text);
  expect(host.text()).not.toMatch(/Creator|Đối tác|nhà sáng tạo/i);
  expect(api.content).not.toHaveBeenCalled();
});

it('chưa có lượt đọc thì không báo lỗi', async () => {
  api.reading.mockResolvedValue(reading([]));
  host = createHost(() => <ShareReadingTab />);
  await settle();
  expect(host.text()).toContain('chưa có số liệu');
  expect(host.find((_, p) => p.role === 'alert')).toBeUndefined();
});

it('đổi kỳ mà tải lỗi: không để số của kỳ cũ, có nút Thử lại', async () => {
  const months = lastMonths(6);
  let period = defaultPeriod();
  host = createHost(() => <CreatorReadingTab period={period} months={months} />);
  await settle();
  expect(host.text()).toContain('Lượt xem: 9');
  api.reading.mockResolvedValue({ success: false, status: 500, message: 'Mất mạng', data: null });
  period = { ...period, start: '2026-01-01', end: '2026-01-31' };
  host.render(); await settle();
  expect(host.text()).toContain('Mất mạng');
  expect(host.text()).not.toContain('Lượt xem: 9');
  expect(host.button('Thử lại')).toBeDefined();
});

it('màn chia sẻ có ba tab và mở đúng tab theo địa chỉ', async () => {
  const open = (query: string) => { api.query = query; host = createHost(() => <CommunityShareWorkspace go={() => {}} />); return host.text(); };
  expect(open('')).toContain('danh sách');
  host.button('Lượt đọc')!.onClick();
  expect(api.setQuery).toHaveBeenLastCalledWith({ tab: 'reading' });
  host.button('Truyện chia sẻ')!.onClick();
  expect(api.setQuery).toHaveBeenLastCalledWith({ tab: null });
  host.unmount();
  expect(open('tab=income')).toContain('thu nhập của tôi');
  host.unmount();
  open('tab=reading'); await settle();
  expect(host.text()).toContain('Lượt xem: 9');
});

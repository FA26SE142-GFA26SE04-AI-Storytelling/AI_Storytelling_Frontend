import { beforeEach, expect, it, vi } from 'vitest';
import { apiRequest } from '@/app/services/apiClient';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import { moderationStatisticsService } from '@/app/services/moderationStatisticsService';

vi.mock('@/app/services/apiClient', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/app/services/apiClient')>(),
  apiRequest: vi.fn(),
}));

beforeEach(() => vi.clearAllMocks());

const period = { from: '2026-11-01', to: '2026-11-30', compare: false };
const tabRoutes = [
  ['getOverview', 'overview'],
  ['getLearning', 'learning'],
  ['getAiSafety', 'ai-safety'],
  ['getAiCost', 'ai-cost'],
  ['getAiErrors', 'ai-errors'],
  ['getRevenue', 'revenue'],
  ['getCreators', 'creators'],
] as const;

it.each(tabRoutes)('%s gọi route %s và gửi đúng compare của nơi gọi', async (operation, route) => {
  for (const compare of [true, false]) await adminStatisticsService[operation]({ ...period, compare });
  const urls = vi.mocked(apiRequest).mock.calls.map(([path]) => path.split('?'));
  expect(urls.map(([pathname]) => pathname)).toEqual(Array(2).fill(`/AdminStatistics/${route}`));
  expect(urls.map(([, query]) => new URLSearchParams(query).getAll('compare'))).toEqual([['true'], ['false']]);
});

it('thống kê bé đọc của Moderator cũng gửi đúng compare của nơi gọi', async () => {
  for (const compare of [true, false]) await moderationStatisticsService.getLearning({ ...period, compare });
  expect(vi.mocked(apiRequest).mock.calls.map(([path]) => new URLSearchParams(path.split('?')[1]).get('compare')))
    .toEqual(['true', 'false']);
});

it('ai-cost gửi từng phạm vi bằng tham số lặp', async () => {
  await adminStatisticsService.getAiCost({ ...period, scopes: ['Parent', 'Creator'] });
  const [[path]] = vi.mocked(apiRequest).mock.calls;
  expect(new URLSearchParams(path.split('?')[1]).getAll('scopes')).toEqual(['Parent', 'Creator']);
});

it('gọi meta không kèm tham số', async () => {
  await adminStatisticsService.getMeta();
  expect(vi.mocked(apiRequest).mock.calls.map(([path]) => path)).toEqual(['/AdminStatistics/meta']);
});

it('gửi từng mã gói bằng tham số lặp và bỏ qua bộ lọc trống hoặc đã xoá', async () => {
  const signal = new AbortController().signal;
  await adminStatisticsService.getRevenue({
    from: '2026-11-01',
    to: '2026-11-30',
    compare: false,
    planIds: [1, 2],
    planTypes: [],
  }, signal);

  expect(apiRequest).toHaveBeenCalledExactlyOnceWith(
    '/AdminStatistics/revenue?from=2026-11-01&to=2026-11-30&compare=false&planIds=1&planIds=2',
    'Không tải được thống kê doanh thu.',
    { signal },
  );
});

it('không còn các hàm và alias của thống kê cũ', () => {
  for (const operation of ['getUsers', 'getContent', 'getCredits', 'users', 'content', 'credits', 'revenue', 'creators']) {
    expect(adminStatisticsService).not.toHaveProperty(operation);
  }
});

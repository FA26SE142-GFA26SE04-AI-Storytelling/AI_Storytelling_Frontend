import { expect, it, vi } from 'vitest';
import { apiRequest } from '@/app/services/apiClient';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';

vi.mock('@/app/services/apiClient', async (importOriginal) => ({
  ...await importOriginal<typeof import('@/app/services/apiClient')>(),
  apiRequest: vi.fn(),
}));

it('gửi từng mã gói bằng tham số lặp và bỏ qua bộ lọc trống', async () => {
  const signal = new AbortController().signal;
  await adminStatisticsService.revenue({
    from: '2026-11-01',
    to: '2026-11-30',
    compare: false,
    planIds: [1, 2],
    planTypes: [],
    statuses: [],
    confirmation: 'All',
  }, signal);

  expect(apiRequest).toHaveBeenCalledExactlyOnceWith(
    '/AdminStatistics/revenue?from=2026-11-01&to=2026-11-30&compare=false&planIds=1&planIds=2&confirmation=All',
    'Không tải được thống kê doanh thu.',
    { signal },
  );
});

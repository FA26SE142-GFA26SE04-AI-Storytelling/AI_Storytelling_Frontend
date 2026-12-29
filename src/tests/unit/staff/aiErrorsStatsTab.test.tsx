import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { AiErrorsStatsTab, DEFAULT_AI_ERRORS_FILTERS } from '@/app/features/staff/admin-statistics/AiErrorsStatsTab';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import type { AiErrorRow, AiErrorsStats } from '@/app/types/adminStatistics';

const state = vi.hoisted(() => ({ result: {} as Record<string, unknown> }));
vi.mock('@/app/features/staff/admin-statistics/useAdminStats', async (original) => ({
  ...await original<typeof import('@/app/features/staff/admin-statistics/useAdminStats')>(),
  useAdminStats: () => state.result,
}));

const period = { from: '2026-12-01', to: '2026-12-19' };
const metric = (value: number) => ({ value, previous: 0, changePercent: null });
const row = (over: Partial<AiErrorRow> = {}): AiErrorRow => ({
  step: 'media', stepLabel: 'Tranh và giọng đọc', category: 'providerBusy', categoryLabel: 'Dịch vụ AI quá tải',
  source: 'system', count: 12, users: 4, stories: 6, lastAt: '2026-12-19T06:00:00Z',
  codes: [{ code: 'GEMINI_IMAGE_HTTP_429', count: 10 }, { code: 'GEMINI_TTS_HTTP_429', count: 2 }], ...over,
});

function render(rows: AiErrorRow[], [errors, users, stories, system] = [12, 4, 6, 12]) {
  const data: AiErrorsStats = {
    period, previousPeriod: null, groupBy: 'day', series: [], previousSeries: null,
    summary: {
      totalErrors: metric(errors), affectedUsers: metric(users), affectedStories: metric(stories), systemErrors: metric(system),
    },
    bySource: ['system', 'user', 'unknown'].map((key, i) => ({ key, label: key, value: i === 0 ? errors : 0, share: null })),
    byStep: [{ key: 'media', label: 'media', value: errors, share: 1 }],
    rows,
  };
  state.result = { data, loading: false, error: false, forbidden: false, retry: vi.fn() };
  return renderToStaticMarkup(
    <AiErrorsStatsTab filter={{ range: { ...period, preset: 'last30' }, groupBy: 'auto' }} onShowAll={vi.fn()}
      filters={DEFAULT_AI_ERRORS_FILTERS} />,
  );
}

it('hiện đúng ba KPI, không lặp số đã có trong bảng', () => {
  const html = render([row()]);
  const labels = [...html.matchAll(/<article class="kpi-card[^"]*" aria-label="([^"]*)"/g)]
    .map(([, label]) => label.replace(/ \d.*$/, ''));
  expect(labels).toEqual(['Lỗi đã ghi nhận', 'Người gặp lỗi', 'Lỗi hệ thống']);
  expect(html).toContain('admin-stats-three-cards');
  expect(html).toContain('Lỗi theo nguồn');
  expect(html).not.toContain('Lỗi theo bước');
});

it('bảng hiện tên lỗi, bước, nguồn, số lượng và mã gốc kèm số lần', () => {
  const html = render([row()]);
  for (const text of ['Dịch vụ AI quá tải', 'Tranh và giọng đọc', 'Hệ thống', '19/12/2026',
    'GEMINI_IMAGE_HTTP_429 (10) · GEMINI_TTS_HTTP_429 (2)']) expect(html).toContain(text);
  expect(html).toContain('data-label="Người">4<');
  expect(html).toContain('data-label="Truyện">6<');
});

it('mã kỹ thuật nằm trong phần chi tiết, mặc định đóng', () => {
  const html = render([row()]);
  expect(html).toMatch(/<details[^>]*><summary[^>]*>Chi tiết kỹ thuật<\/summary>[^/]*GEMINI_IMAGE_HTTP_429 \(10\)[^/]*<\/small><\/details>/);
  expect(html).not.toMatch(/<details[^>]* open/);
});

it('dòng không có mã lỗi thì không có phần chi tiết', () => {
  expect(render([row({ codes: [] })])).not.toContain('<details');
});

it('ghi rõ giới hạn của số liệu ở đầu tab, trước các thẻ', () => {
  const html = render([row()]);
  expect(html).toContain('không phải tổng số lỗi hay tỉ lệ lỗi');
  expect(html.indexOf('không phải tổng số lỗi')).toBeLessThan(html.indexOf('kpi-card'));
  expect(html).toContain('Lỗi đã bị ghi đè khi thử lại có thể không có ở đây.');
  expect(html).toContain('Yêu cầu bị chặn vì nội dung không phù hợp nằm ở tab AI &amp; an toàn.');
});

it('khoá lạ dùng nhãn từ API', () => {
  const html = render([row({ category: 'brandNew', categoryLabel: 'Nhóm mới', step: 'newStep', stepLabel: 'Bước mới' })]);
  expect(html).toContain('Nhóm mới');
  expect(html).toContain('Bước mới');
});

it('kỳ không có lỗi hiện trạng thái trống chung, không hiện bảng', () => {
  const html = render([], [0, 0, 0, 0]);
  expect(html).not.toContain('Lỗi hay gặp');
  expect(html).not.toContain('<table');
});

it('gọi đúng endpoint và gửi đủ bộ lọc', async () => {
  const fetchMock = vi.fn(async (..._args: unknown[]) => new Response(JSON.stringify({ success: true, data: null }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  try {
    await adminStatisticsService.getAiErrors({ ...period, compare: true, scopes: ['Parent'], steps: ['Idea', 'Media'], sources: ['User'] });
  } finally {
    vi.unstubAllGlobals();
  }
  const url = new URL(String(fetchMock.mock.calls[0][0]), 'http://localhost');
  expect(url.pathname).toMatch(/\/AdminStatistics\/ai-errors$/);
  expect(url.searchParams.getAll('steps')).toEqual(['Idea', 'Media']);
  expect(url.searchParams.getAll('sources')).toEqual(['User']);
});

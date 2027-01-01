import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { LearningStatsTab } from '@/app/features/staff/admin-statistics/LearningStatsTab';
import { chartNote } from '@/app/features/staff/admin-statistics/statLabels';
import type { LearningStats } from '@/app/types/adminStatistics';

const state = vi.hoisted(() => ({ result: {} as Record<string, unknown> }));
vi.mock('@/app/features/staff/admin-statistics/useAdminStats', async (original) => ({
  ...await original<typeof import('@/app/features/staff/admin-statistics/useAdminStats')>(),
  useAdminStats: () => state.result,
}));

const period = { from: '2026-11-01', to: '2026-11-30' };
const metric = (value: number) => ({ value, previous: 0, changePercent: null });
const keys = ["completedReadings","avgMinutesPerChild","quizAccuracy","wordsCollected"];
const props = {
  filter: { range: { ...period, preset: 'last30' as const }, groupBy: 'auto' as const },
  onShowAll: vi.fn(),
  filters: { ageBands: [], storySources: [] },
};
function render(value: number, loading = false, breakdowns: Partial<LearningStats> = {}) {
  const data: LearningStats = {
    period, previousPeriod: null, groupBy: 'day', series: [], previousSeries: null,
    summary: { ...Object.fromEntries(keys.map((key) => [key, metric(value)])),
      activeChildren: metric(12),
    },
    quizScoreBands: [], byAgeBand: [], byFeeling: [], topStories: [],
    ...breakdowns,
  };
  state.result = { data, loading, error: false, retry: vi.fn() };
  return renderToStaticMarkup(<LearningStatsTab {...props} />);
}

it('hiện đúng bốn KPI, thẻ đầu nổi bật và khối phụ', () => {
  const html = render(1);
  expect([...html.matchAll(/<article class="(kpi-card[^"]*)" aria-label="([^"]*)"/g)].map(([, cls, label]) =>
    [cls, label?.replace(/ \d.*$/, '')],
  )).toEqual([["kpi-card kpi-card--hero","Lượt đọc hoàn thành"],["kpi-card","Phút đọc / bé"],["kpi-card","Tỉ lệ trả lời đúng"],["kpi-card","Từ mới đã học"]]);
  expect(html).toContain('Điểm quiz mỗi lượt đọc');
  expect(html).toContain('trên 12 bé');
});

it('thẻ và biểu đồ tỉ lệ trả lời đúng ghi số câu trả lời', () => {
  expect(render(1)).not.toContain('câu trả lời');
  const summary = (answers: number) => ({ ...Object.fromEntries(keys.map((key) => [key, metric(1)])), activeChildren: metric(12), quizAnswers: metric(answers) });
  expect(render(1, false, { summary: summary(15) })).toContain('trên 15 câu trả lời');
  expect(render(1, false, { summary: summary(0) })).toContain('chưa có câu trả lời');
  expect(chartNote('quizAccuracy', { quizAccuracy: 0, quizAnswers: 3 })).toBe('3 câu trả lời');
  expect(chartNote('quizAccuracy', { quizAccuracy: 0, quizAnswers: 0 })).toBeUndefined();
  expect(chartNote('quizAccuracy', { quizAccuracy: 0 })).toBeUndefined();
  expect(chartNote('completedReadings', { completedReadings: 1, quizAnswers: 3 })).toBeUndefined();
});

it('hiện trạng thái trống khi cả bốn KPI bằng 0', () => {
  const html = render(0);
  expect(html).toContain('Chưa có dữ liệu trong kỳ này');
  expect(html).toContain('Xem toàn thời gian');
  expect(html).not.toContain('kpi-card');
});

it('giữ dữ liệu trong lúc tải lại', () => {
  const html = render(1, true);
  expect(html).toContain('aria-busy="true"');
  expect(html).toContain('kpi-card--hero');
});

it('hiện lỗi và nút thử lại trong tab', () => {
  state.result = { data: null, error: true, loading: false, retry: vi.fn() };
  const html = renderToStaticMarkup(<LearningStatsTab {...props} />);
  expect(html).toContain('role="alert"');
  expect(html).toContain('Thử lại');
});

it('giữ thứ tự các khoảng điểm quiz dù số lượt khác nhau', () => {
  const html = render(1, false, {
    quizScoreBands: ['0-49', '50-69', '70-89', '90-100'].map((key, i) => ({
      key, label: key, value: [1, 8, 3, 5][i], share: null,
    })),
  });
  expect([...html.matchAll(/<span>(Dưới 50%|50–69%|70–89%|Từ 90%)<\/span>/g)].map((match) => match[1]))
    .toEqual(['Dưới 50%', '50–69%', '70–89%', 'Từ 90%']);
});

it('hiện đủ mười truyện được đọc nhiều nhất', () => {
  const html = render(1, false, {
    topStories: Array.from({ length: 10 }, (_, i) => ({
      storyId: i + 1, title: `Truyện ${i + 1}`, source: 'Ai', scope: 'Parent', completedReadings: 100 - i,
    })),
  });
  expect(html.match(/<span>Truyện \d+ · Truyện gia đình<\/span>/g)).toHaveLength(10);
  expect(html).not.toContain('>Khác<');
});

it.each([
  [{ scope: 'Creator', authorName: 'Lan Anh' }, 'Ếch con · Lan Anh'],
  [{ scope: 'Creator', authorName: 'Phụ huynh' }, 'Ếch con · Phụ huynh'],
  [{ scope: 'Parent', authorName: null }, 'Ếch con · Truyện gia đình'],
  [{ scope: 'Creator', authorName: null }, 'Ếch con'],
  [{ scope: 'Creator', authorName: ' ' }, 'Ếch con'],
  [{ scope: 'Creator' }, 'Ếch con'],
])('truyện đọc nhiều %j có nhãn %s', (author, label) => {
  const html = render(1, false, {
    topStories: [{ storyId: 1, title: 'Ếch con', source: 'Ai', completedReadings: 5, ...author }],
  });
  expect(html).toContain(`<span>${label}</span>`);
});

it('phần trăm của truyện tính trên tổng lượt đọc trong kỳ, không phải tổng danh sách', () => {
  const html = render(200, false, {
    topStories: [{ storyId: 1, title: 'Ếch con', source: 'Ai', scope: 'Parent', completedReadings: 50 }],
  });
  expect(html).toContain('25,0 %');
});

it('dịch cảm xúc chưa chọn', () => {
  const html = render(1, false, { byFeeling: [{ key: 'None', label: 'None', value: 5, share: null }] });
  expect(html).toContain('>Không chọn<');
  expect(html).not.toContain('>None<');
});

it('hiện số lượt đọc theo độ tuổi, giữ thứ tự độ tuổi', () => {
  const html = render(1, false, { byAgeBand: [
    { key: 'Age_6_8', label: '6-8', value: 1158, share: null }, { key: 'Age_9_12', label: '9-12', value: 2000, share: null },
  ] });
  expect(html).toContain('1.158');
  expect(html.indexOf('6-8 tuổi')).toBeGreaterThan(-1);
  expect(html.indexOf('6-8 tuổi')).toBeLessThan(html.indexOf('9-12 tuổi'));
});

it('thẻ trung bình và tỉ lệ không có đường nhỏ, vì ngày trống bị vẽ thành 0', () => {
  const series = ['2026-11-01', '2026-11-02'].map((day) => ({
    bucketStart: day, bucketEnd: day,
    values: { completedReadings: 1, avgMinutesPerChild: 3, quizAccuracy: 50, wordsCollected: 2, activeChildren: 1 },
  }));
  const html = render(1, false, { series });
  expect([...html.matchAll(/aria-label="Xu hướng ([^"]*)"/g)].map(([, label]) => label)).toEqual(['Lượt đọc hoàn thành', 'Từ mới đã học']);
});

it('không có câu trả lời hoặc không có bé đọc thì hiện gạch ngang', () => {
  const summary = { completedReadings: metric(0), avgMinutesPerChild: metric(0), quizAccuracy: metric(0), wordsCollected: metric(2),
    activeChildren: metric(0), quizAnswers: metric(0) };
  const html = render(0, false, { summary });
  expect(html).toContain('aria-label="Phút đọc / bé chưa có dữ liệu"');
  expect(html).toContain('aria-label="Tỉ lệ trả lời đúng chưa có dữ liệu"');
});

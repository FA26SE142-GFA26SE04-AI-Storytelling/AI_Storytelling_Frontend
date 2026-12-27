import { isValidElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MonthPeriod, Period } from '@/app/lib/monthPeriods';
import type {
  CreatorContentStatisticsDto,
  CreatorReadingStatisticsDto,
  CreatorRevenueStatisticsDto,
} from '@/app/types/backendContracts';

// Hook host to run useState and useEffect synchronously in Node environment
const host = vi.hoisted(() => {
  type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
  const slots: Slot[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];

  const reading = vi.fn();
  const revenue = vi.fn();
  const content = vi.fn();
  const showToast = vi.fn();
  let reduceMotion = false;
  const prefersReducedMotion = vi.fn(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  return {
    reading,
    revenue,
    content,
    showToast,
    prefersReducedMotion,
    setReduceMotion(value: boolean) {
      reduceMotion = value;
    },
    reduceMotion() {
      return reduceMotion;
    },
    begin() {
      cursor = 0;
      effects = [];
    },
    commit() {
      effects.forEach((effect) => effect());
    },
    reset() {
      slots.forEach((slot) => slot.cleanup?.());
      slots.length = 0;
      effects = [];
    },
    useState<T>(initial: T | (() => T)) {
      const index = cursor++;
      if (slots[index] === undefined) {
        const val = typeof initial === 'function' ? (initial as () => T)() : initial;
        slots[index] = { value: val };
      }
      return [
        slots[index].value as T,
        (next: T | ((current: T) => T)) => {
          slots[index].value =
            typeof next === 'function'
              ? (next as (current: T) => T)(slots[index].value as T)
              : next;
        },
      ] as const;
    },
    useRef<T>(initial: T) {
      const index = cursor++;
      slots[index] ??= { value: { current: initial } };
      return slots[index].value as { current: T };
    },
    useEffect(effect: () => void | (() => void), deps?: readonly unknown[]) {
      const index = cursor++;
      const previous = slots[index];
      if (!previous?.deps || !deps || deps.some((value, i) => !Object.is(value, previous.deps?.[i]))) {
        effects.push(() => {
          previous?.cleanup?.();
          slots[index] = { deps, cleanup: effect() || undefined };
        });
      }
    },
    useCallback<T extends (...args: unknown[]) => unknown>(fn: T, deps: readonly unknown[]) {
      const index = cursor++;
      const previous = slots[index];
      if (!previous?.deps || deps.some((value, i) => !Object.is(value, previous.deps?.[i]))) {
        slots[index] = { deps, value: fn };
      }
      return (slots[index].value ?? fn) as T;
    },
  };
});

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useState: host.useState,
  useRef: host.useRef,
  useEffect: host.useEffect,
  useCallback: host.useCallback,
}));

vi.mock('@/app/services/creatorStatisticsService', () => ({
  creatorStatisticsService: {
    reading: host.reading,
    revenue: host.revenue,
    content: host.content,
  },
}));

vi.mock('@/app/lib/motion', () => ({
  useGrowBars: () => ({ current: null }),
  usePop: () => ({ current: null }),
  prefersReducedMotion: host.prefersReducedMotion,
}));

vi.mock('@/app/lib/toast', () => ({
  showToast: host.showToast,
}));

import { previousPeriod } from '@/app/features/staff/creator-statistics/creatorStatsPeriods';
import { CreatorReadingTab } from '@/app/features/staff/CreatorReadingTab';
import { CreatorIncomeTab } from '@/app/features/staff/CreatorIncomeTab';
import Pager from '@/app/components/Pager';
import StatsEmpty from '@/app/components/stats/StatsEmpty';
import CreatorContentTab from '@/app/features/staff/CreatorContentTab';

type Node = import('react').ReactElement<Record<string, unknown>>;

function nodes(tree: ReactNode, predicate: (node: Node) => boolean): Node[] {
  if (Array.isArray(tree)) return tree.flatMap((child) => nodes(child, predicate));
  if (!isValidElement<Record<string, unknown>>(tree)) return [];
  if (typeof tree.type === 'function') {
    try {
      const rendered = (tree.type as (props: unknown) => ReactNode)(tree.props);
      return [
        ...(predicate(tree as Node) ? [tree as Node] : []),
        ...nodes(rendered, predicate),
      ];
    } catch {
      // ignore
    }
  }
  return [
    ...(predicate(tree as Node) ? [tree as Node] : []),
    ...nodes(tree.props.children as ReactNode, predicate),
  ];
}

function allText(tree: ReactNode): string {
  if (typeof tree === 'string' || typeof tree === 'number') return String(tree);
  if (!tree || typeof tree !== 'object') return '';
  if (Array.isArray(tree)) return tree.map(allText).join(' ');
  if (isValidElement<Record<string, unknown>>(tree)) {
    if (typeof tree.type === 'function') {
      try {
        const rendered = (tree.type as (props: unknown) => ReactNode)(tree.props);
        return allText(rendered);
      } catch {
        return allText(tree.props.children as ReactNode);
      }
    }
    return allText(tree.props.children as ReactNode);
  }
  return '';
}

const tick = async () => {
  for (let i = 0; i < 5; i++) {
    await Promise.resolve();
  }
};

const testPeriod: Period = {
  preset: 'thisMonth',
  start: '2026-11-01',
  end: '2026-11-30',
};

const testMonths: MonthPeriod[] = [
  { key: '2026-06', label: 'T6/2026', start: '2026-06-01', end: '2026-06-30' },
  { key: '2026-07', label: 'T7/2026', start: '2026-07-01', end: '2026-07-31' },
  { key: '2026-08', label: 'T8/2026', start: '2026-08-01', end: '2026-08-31' },
  { key: '2026-09', label: 'T9/2026', start: '2026-09-01', end: '2026-09-30' },
  { key: '2026-10', label: 'T10/2026', start: '2026-10-01', end: '2026-10-31' },
  { key: '2026-11', label: 'T11/2026', start: '2026-11-01', end: '2026-11-30' },
];

const readingFixture: CreatorReadingStatisticsDto = {
  views: 120,
  favorites: 7,
  completedReadings: 30,
  validReads: 25,
  completionRate: 0.25,
  periodStart: '2026-11-01',
  periodEnd: '2026-11-30',
  stories: [
    {
      storyId: 1,
      title: 'Ếch con',
      ageBand: '6-8',
      genre: null,
      isPublished: true,
      views: 80,
      favorites: 4,
      completedReadings: 20,
      validReads: 18,
      completionRate: 0.25,
    },
    {
      storyId: 2,
      title: 'Đầm sen',
      ageBand: '9-10',
      genre: 'Phiêu lưu',
      isPublished: true,
      views: 40,
      favorites: 3,
      completedReadings: 10,
      validReads: 7,
      completionRate: 0.25,
    },
  ],
};

const revenueFixture: CreatorRevenueStatisticsDto = {
  readingFundRate: 0.3,
  creativeFundRate: 0.1,
  addOnFundRate: 0.25,
  minimumReadSeconds: 30,
  validReadsPerStoryPerChildPerDay: 3,
  validReadsPerChildPerDay: 10,
  validReadsPerFamilyPerMonth: 200,
  myValidReads: 25,
  estimatedEarningsVnd: 250000,
  closedEarningsVnd: 200000,
  unclosedEstimatedEarningsVnd: 50000,
  closedThrough: '2026-11-20',
  periodStart: '2026-11-01',
  periodEnd: '2026-11-30',
  stories: [
    {
      storyId: 1,
      title: 'Ếch con',
      validReads: 18,
      estimatedEarningsVnd: 180000,
    },
    {
      storyId: 2,
      title: 'Đầm sen',
      validReads: 7,
      estimatedEarningsVnd: 70000,
    },
  ],
};

const contentFixture: CreatorContentStatisticsDto = {
  periodStart: '2026-11-01',
  periodEnd: '2026-11-30',
  draft: 3,
  ready: 2,
  pendingReview: 1,
  published: 12,
  submissionsApproved: 5,
  submissionsRejected: 1,
  submissionsChangesRequested: 2,
  submissionsWithdrawn: 0,
  remainingAiCredits: 8,
  remainingSubmitCredits: 4,
  tier: 'Creator',
  partnerProgress: {
    windowStart: '2026-08-14',
    windowEnd: '2026-11-12',
    isEligible: true,
    criteria: [
      { key: 'published_stories', current: 12, target: 10, met: true },
      { key: 'completion_rate', current: 0.75, target: 0.6, met: true },
      { key: 'valid_reads', current: 1500, target: 1000, met: true },
      { key: 'no_violation_removals', current: 0, target: 0, met: true },
    ],
  },
};

function renderReading(period = testPeriod, months = testMonths, beforeCommit?: (tree: ReactNode) => void) {
  host.begin();
  const tree = CreatorReadingTab({ period, months });
  beforeCommit?.(tree);
  host.commit();
  return tree;
}

function attachSelectionTarget(tree: ReactNode, scrollIntoView: ReturnType<typeof vi.fn>, focus: ReturnType<typeof vi.fn>) {
  const [selection] = nodes(tree, (node) => node.props.className === 'creator-reading-selection');
  const ref = selection?.props.ref as { current: unknown } | undefined;
  if (ref) ref.current = { scrollIntoView, focus };
}

function renderIncome(period = testPeriod, months = testMonths) {
  host.begin();
  const tree = CreatorIncomeTab({ period, months });
  host.commit();
  return tree;
}

async function loadIncome() {
  renderIncome();
  await tick();
  // The hook host stores state updates without scheduling a React render.
  return renderIncome();
}

function renderContent(period = testPeriod) {
  host.begin();
  const tree = CreatorContentTab({ period });
  host.commit();
  return tree;
}

describe('Creator Statistics Tabs', () => {
  beforeEach(() => {
    host.setReduceMotion(false);
    vi.stubGlobal('window', {
      matchMedia: vi.fn(() => ({ matches: host.reduceMotion(), addEventListener: vi.fn(), removeEventListener: vi.fn() })),
      requestAnimationFrame: vi.fn(() => 0),
      cancelAnimationFrame: vi.fn(),
    });
    host.reading.mockResolvedValue({
      success: true,
      message: '',
      data: readingFixture,
    });
    host.revenue.mockResolvedValue({
      success: true,
      message: '',
      data: revenueFixture,
    });
    host.content.mockResolvedValue({
      success: true,
      message: '',
      data: contentFixture,
    });
  });

  afterEach(() => {
    host.reset();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  describe('CreatorReadingTab', () => {
    it('cuộn và focus tới phần đang xem riêng khi chọn một truyện', async () => {
      const scrollIntoView = vi.fn();
      const focus = vi.fn();
      renderReading();
      await tick();
      const tree = renderReading();
      const [detail] = nodes(tree, (node) => node.type === 'button' && allText(node) === 'Xem riêng');
      (detail.props.onClick as () => void)();
      renderReading(testPeriod, testMonths, (nextTree) => attachSelectionTarget(nextTree, scrollIntoView, focus));

      expect(scrollIntoView).toHaveBeenCalledTimes(1);
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
      expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    });

    it('chia bảng 20 truyện mỗi trang, KPI vẫn cộng đủ, đổi sắp xếp thì về trang 1', async () => {
      const [base] = readingFixture.stories;
      host.reading.mockResolvedValue({
        success: true,
        data: {
          ...readingFixture,
          stories: Array.from({ length: 21 }, (_, i) => ({ ...base, storyId: i + 1, title: `Truyện ${i + 1}`, validReads: 100 - i })),
        },
      });
      const rows = (tree: ReactNode) => nodes(tree, (node) => node.type === 'button' && allText(node) === 'Xem riêng').length;
      const pagerOf = (tree: ReactNode) => nodes(tree, (node) => typeof node.props.onPage === 'function')[0]?.props;
      renderReading();
      await tick();
      let tree = renderReading();
      expect(rows(tree)).toBe(20);
      expect(pagerOf(tree)).toMatchObject({ page: 1, totalPages: 2 });
      const [kpi] = nodes(tree, (node) => node.props.label === 'Lượt đọc hợp lệ');
      expect(kpi.props.metric).toMatchObject({ value: 1890 });

      vi.stubGlobal('document', { getElementById: () => null });
      (pagerOf(tree)!.onPage as (page: number) => void)(2);
      tree = renderReading();
      expect(rows(tree)).toBe(1);
      const [table] = nodes(tree, (node) => typeof node.props.onSort === 'function');
      (table.props.onSort as (key: string) => void)('title');
      tree = renderReading();
      expect(rows(tree)).toBe(20);
    });

    it('không cuộn khi xem tất cả', async () => {
      const scrollIntoView = vi.fn();
      const focus = vi.fn();
      renderReading();
      await tick();
      const tree = renderReading();
      const [detail] = nodes(tree, (node) => node.type === 'button' && allText(node) === 'Xem riêng');
      (detail.props.onClick as () => void)();
      const selected = renderReading(testPeriod, testMonths, (nextTree) => attachSelectionTarget(nextTree, scrollIntoView, focus));
      const [reset] = nodes(selected, (node) => node.type === 'button' && allText(node) === 'Xem tất cả');
      (reset.props.onClick as () => void)();
      renderReading(testPeriod, testMonths, (nextTree) => attachSelectionTarget(nextTree, scrollIntoView, focus));

      expect(scrollIntoView).toHaveBeenCalledTimes(1);
    });

    it('không cuộn khi mở tab lần đầu', async () => {
      const scrollIntoView = vi.fn();
      const focus = vi.fn();
      renderReading(testPeriod, testMonths, (tree) => attachSelectionTarget(tree, scrollIntoView, focus));
      await tick();

      expect(scrollIntoView).not.toHaveBeenCalled();
      expect(focus).not.toHaveBeenCalled();
    });

    it('cuộn lại truyện đang chọn mà không tải thêm dữ liệu', async () => {
      const scrollIntoView = vi.fn();
      const focus = vi.fn();
      renderReading();
      await tick();
      let tree = renderReading();
      let [detail] = nodes(tree, (node) => node.type === 'button' && allText(node) === 'Xem riêng');
      (detail.props.onClick as () => void)();
      tree = renderReading(testPeriod, testMonths, (nextTree) => attachSelectionTarget(nextTree, scrollIntoView, focus));
      await tick();
      tree = renderReading(testPeriod, testMonths, (nextTree) => attachSelectionTarget(nextTree, scrollIntoView, focus));
      const readingCalls = host.reading.mock.calls.length;
      [detail] = nodes(tree, (node) => node.type === 'button' && allText(node) === 'Xem riêng');
      (detail.props.onClick as () => void)();
      renderReading(testPeriod, testMonths, (nextTree) => attachSelectionTarget(nextTree, scrollIntoView, focus));

      expect(scrollIntoView).toHaveBeenCalledTimes(2);
      expect(scrollIntoView).toHaveBeenLastCalledWith({ behavior: 'smooth', block: 'start' });
      expect(host.reading).toHaveBeenCalledTimes(readingCalls);
    });

    it('cuộn tức thì khi hệ thống bật giảm chuyển động', async () => {
      const scrollIntoView = vi.fn();
      const focus = vi.fn();
      host.setReduceMotion(true);
      renderReading();
      await tick();
      const tree = renderReading();
      const [detail] = nodes(tree, (node) => node.type === 'button' && allText(node) === 'Xem riêng');
      (detail.props.onClick as () => void)();
      renderReading(testPeriod, testMonths, (nextTree) => attachSelectionTarget(nextTree, scrollIntoView, focus));

      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
    });

    it('hiện tuổi cụ thể trong cột độ tuổi của bảng', async () => {
      host.reading.mockResolvedValue({
        success: true,
        data: {
          ...readingFixture,
          stories: [{ ...readingFixture.stories[0], targetAge: 7 }, readingFixture.stories[1]],
        },
      });
      renderReading();
      await tick();
      const tree = renderReading();
      const ageCells = nodes(tree, (node) => node.type === 'td' && node.props['data-label'] === 'Độ tuổi');
      expect(allText(ageCells[0])).toBe('7 tuổi');
    });

    it('mặc định hiện cả truyện đã gỡ, chọn đang xuất bản thì ẩn và tính lại tổng', async () => {
      host.reading.mockResolvedValue({
        success: true,
        data: {
          ...readingFixture,
          views: 200,
          validReads: 43,
          stories: [
            readingFixture.stories[1],
            { ...readingFixture.stories[0], storyId: 3, title: 'Truyện đã gỡ', isPublished: false },
            readingFixture.stories[0],
          ],
        },
      });
      renderReading();
      await tick();
      const tree = renderReading();
      const titles = (view: ReactNode) =>
        nodes(view, (node) => node.type === 'td' && node.props['data-label'] === 'Truyện').map(allText);
      expect(titles(tree)).toContain('Truyện đã gỡ');
      expect(allText(tree)).toContain('200');
      // Chưa lọc thì khớp tổng của API, là số Tổng quan đang hiện.
      const [validReads] = nodes(tree, (node) => node.props.label === 'Lượt đọc hợp lệ' && node.props.metric !== undefined);
      expect(validReads.props.metric).toMatchObject({ value: 43 });
      const [status] = nodes(tree, (node) => node.type === 'select' && node.props['aria-label'] === 'Trạng thái');
      (status.props.onChange as (event: unknown) => void)({ target: { value: 'published' } });
      const published = renderReading();
      expect(titles(published)).toEqual(['Ếch con', 'Đầm sen']);
      expect(allText(published)).toContain('120');
    });

    it('ghi rõ khi số tổng chỉ tính truyện khớp bộ lọc và gọi tỉ lệ cùng tên với Tổng quan', async () => {
      const note = 'Các ô số và phễu chỉ tính truyện khớp bộ lọc. Biểu đồ 6 tháng tính tất cả truyện.';
      renderReading();
      await tick();
      const tree = renderReading();
      expect(allText(tree)).not.toContain(note);
      const labels = nodes(tree, (node) => node.props.metric !== undefined).map((node) => node.props.label);
      expect(labels).toEqual(['Lượt đọc hợp lệ', 'Lượt xem', 'Đọc xong', 'Tỉ lệ đọc xong']);

      const setStatus = (view: ReactNode, value: string) => {
        const [status] = nodes(view, (node) => node.type === 'select' && node.props['aria-label'] === 'Trạng thái');
        (status.props.onChange as (event: unknown) => void)({ target: { value } });
        return renderReading();
      };
      expect(allText(setStatus(tree, 'unpublished'))).toContain(note);
      expect(allText(setStatus(tree, 'all'))).not.toContain(note);

      // Đang xem riêng một truyện thì số tổng chỉ của truyện đó, không còn theo bộ lọc.
      const published = setStatus(tree, 'published');
      expect(allText(published)).toContain(note);
      const [detail] = nodes(published, (node) => node.type === 'button' && allText(node) === 'Xem riêng');
      (detail.props.onClick as () => void)();
      expect(allText(renderReading())).not.toContain(note);
    });

    it('xếp lựa chọn trạng thái với "Tất cả" đứng đầu', async () => {
      renderReading();
      await tick();
      const [status] = nodes(renderReading(), (node) => node.type === 'select' && node.props['aria-label'] === 'Trạng thái');
      expect(nodes(status, (node) => node.type === 'option').map(allText)).toEqual(['Tất cả', 'Đang xuất bản', 'Đã gỡ']);
    });

    it('hiện thay đổi của tỉ lệ đọc xong theo điểm phần trăm', async () => {
      const [story] = readingFixture.stories;
      host.reading.mockImplementation(async (start: string) => ({
        success: true,
        data: {
          ...readingFixture,
          stories: [{ ...story, views: 100, completedReadings: start === testPeriod.start ? 60 : 50 }],
        },
      }));
      renderReading();
      await tick();
      const [rate] = nodes(renderReading(), (node) => node.props.label === 'Tỉ lệ đọc xong' && node.props.metric !== undefined);
      expect(allText(rate)).toContain('60%');
      expect(allText(rate)).toContain('10,0 điểm');
      expect(allText(rate)).not.toContain('20,0 %');
    });

    it('giữ tổng và biểu đồ của truyện xem riêng khi bộ lọc ẩn dòng', async () => {
      renderReading();
      await tick();
      const tree = renderReading();
      const [detail] = nodes(tree, (node) => node.type === 'button' && allText(node) === 'Xem riêng');
      host.reading.mockClear();
      (detail.props.onClick as () => void)();
      const selected = renderReading();
      expect(allText(selected)).toMatch(/Đang xem riêng:.*Ếch con/);
      expect(host.reading).toHaveBeenCalledTimes(testMonths.length);
      for (const month of testMonths) {
        expect(host.reading).toHaveBeenCalledWith(month.start, month.end, expect.any(AbortSignal), 1);
      }

      const [search] = nodes(selected, (node) => node.type === 'input' && node.props.type === 'search');
      (search.props.onChange as (event: unknown) => void)({ target: { value: 'không có kết quả' } });
      const filtered = renderReading();
      expect(allText(filtered)).toContain('Không có truyện nào khớp bộ lọc.');
      const [views] = nodes(filtered, (node) => node.props.label === 'Lượt xem' && node.props.metric !== undefined);
      expect((views.props.metric as { value: number }).value).toBe(80);
      expect(host.reading).toHaveBeenCalledTimes(testMonths.length);

      const [reset] = nodes(filtered, (node) => node.type === 'button' && allText(node) === 'Xem tất cả');
      (reset.props.onClick as () => void)();
      const [selectedBars] = nodes(selected, (node) => node.props.title === 'Lượt đọc hợp lệ 6 tháng gần nhất');
      expect(selectedBars.props.selectedKey).toBe('2026-11');
      expect(allText(selected)).toContain('Mỗi cột là trọn một tháng; các ô số phía trên tính trong kỳ 01/11–30/11. Chỉ tính truyện «Ếch con');

      const all = renderReading();
      expect(allText(all)).toContain('Tính trên tất cả truyện');
      const [emptyViews] = nodes(all, (node) => node.props.label === 'Lượt xem' && node.props.metric !== undefined);
      expect((emptyViews.props.metric as { value: number }).value).toBe(0);
    });

    it('(a) displays views, "120", "Ếch con" and places "Ếch con" before "Đầm sen" sorted by validReads descending', async () => {
      renderReading();
      await tick();
      const tree = renderReading();

      const text = allText(tree);
      expect(text).toContain('Lượt xem');
      expect(text).toContain('120');
      expect(text).toContain('Ếch con');
      expect(text).toContain('Đầm sen');

      // 'Ếch con' (18 validReads) stands BEFORE 'Đầm sen' (7 validReads) in markup
      const echIndex = text.indexOf('Ếch con');
      const damSenIndex = text.indexOf('Đầm sen');
      expect(echIndex).toBeGreaterThanOrEqual(0);
      expect(damSenIndex).toBeGreaterThanOrEqual(0);
      expect(echIndex).toBeLessThan(damSenIndex);

      // Verify row ordering in table cells directly
      const storyCells = nodes(
        tree,
        (node) => node.type === 'td' && node.props['data-label'] === 'Truyện',
      );
      expect(storyCells.length).toBe(2);
      expect(allText(storyCells[0])).toContain('Ếch con');
      expect(allText(storyCells[1])).toContain('Đầm sen');
    });

    it('(c) calls showToast and hides "120" when reading service returns success: false', async () => {
      host.reading.mockResolvedValue({
        success: false,
        message: 'Lỗi tải lượt đọc',
        data: null,
      });

      renderReading();
      await tick();
      const tree = renderReading();

      expect(host.showToast).toHaveBeenCalledWith('Lỗi tải lượt đọc', 'err');
      const text = allText(tree);
      expect(text).not.toContain('120');
    });
  });

  describe('CreatorIncomeTab', () => {
    it('hero shows closed and unclosed parts', async () => {
      renderIncome();
      await tick();
      const tree = renderIncome();

      expect(allText(tree)).toContain('Đã chốt 200.000 đ · Ước tính chưa chốt 50.000 đ');
    });

    it('hero says fully closed when nothing is unclosed', async () => {
      host.revenue.mockResolvedValue({
        success: true,
        data: {
          ...revenueFixture,
          closedEarningsVnd: 250000,
          unclosedEstimatedEarningsVnd: 0,
          closedThrough: testPeriod.end,
        },
      });

      const tree = await loadIncome();
      expect(allText(tree)).toContain('Đã chốt toàn bộ');
    });

    it('hero falls back when backend has no closed fields', async () => {
      const { closedEarningsVnd: _closed, unclosedEstimatedEarningsVnd: _unclosed, closedThrough: _through, ...legacyRevenue } = revenueFixture;
      host.revenue.mockResolvedValue({ success: true, data: legacyRevenue });

      const tree = await loadIncome();
      expect(allText(tree)).toContain('Ước tính tới hôm nay, chưa chốt');
    });

    it('(b) displays "250.000 đ", "25" and hides platform fund', async () => {
      renderIncome();
      await tick();
      const tree = renderIncome();

      const text = allText(tree);
      expect(text).toContain('250.000 đ');
      expect(text).toContain('25');
      expect(text).not.toContain('Quỹ nhà sáng tạo kỳ');
      expect(text).not.toContain('tổng lượt của mọi nhà sáng tạo');
      const findKpiGrid = (element: ReactNode): Node | undefined => {
        if (Array.isArray(element)) return element.map(findKpiGrid).find(Boolean);
        if (!isValidElement<Record<string, unknown>>(element)) return undefined;
        if (element.props.className === 'crs-kpis' || element.props.className === 'crs-kpis crs-kpis-3') {
          return element as Node;
        }
        return findKpiGrid(element.props.children as ReactNode);
      };
      const kpiGrid = findKpiGrid(tree);
      const cards = kpiGrid?.props.children as ReactNode[];
      const labels = cards.map((card) => isValidElement<{ label: string }>(card) ? card.props.label : '');
      expect(labels).toEqual(['Thu nhập', 'Lượt hợp lệ của bạn', 'Thu nhập mỗi lượt hợp lệ']);
      expect(nodes(tree, (node) => node.type === 'th').map(allText)).toContain('Thu nhập');
      expect(nodes(tree, (node) => node.type === 'th').map(allText)).not.toContain('Thu nhập ước tính');
      const [tooltip] = nodes(tree, (node) => node.type === 'span' && node.props.className === 'info-tip');
      expect(tooltip?.props.title).toContain('mỗi gia đình tối đa 200 lượt mỗi tháng');
      expect(tooltip?.props.title).toContain('chia đều theo những ngày gói còn hạn trong kỳ');
      expect(tooltip?.props.title).toContain('trích từ tiền Gói Đọc (hiện nay 30%), Gói Sáng tạo (hiện nay 10%) và Gói bổ sung có lượt đọc (hiện nay 25%) theo tỷ lệ lúc mua');
    });

    it('ranks story shares against the whole income, not only the top five', async () => {
      const amounts = [29500, 23600, 5900, 5900, 5900, 5900, 5900, 5900, 982];
      host.revenue.mockResolvedValue({
        success: true,
        data: {
          ...revenueFixture,
          estimatedEarningsVnd: 89482,
          stories: amounts.map((estimatedEarningsVnd, index) => ({ storyId: index + 1, title: `Truyện ${index + 1}`, validReads: 1, estimatedEarningsVnd })),
        },
      });

      const tree = await loadIncome();
      const shares = nodes(tree, (node) => node.props.className === 'ranked-bars-share').map((node) => allText(node).replace(/\s+/g, ' ').trim());
      expect(shares).toEqual(['33,0 %', '26,4 %', '6,6 %', '6,6 %', '6,6 %']);
    });

    it('pages the story table by 20 and puts stories with reads before idle ones', async () => {
      const stories = Array.from({ length: 21 }, (_, index) => ({
        storyId: index + 1, title: `Truyện ${index + 1}`, validReads: 0, estimatedEarningsVnd: 0,
      }));
      stories[20] = { ...stories[20], validReads: 3 };
      stories[10] = { ...stories[10], validReads: 1, estimatedEarningsVnd: 982 };
      host.revenue.mockResolvedValue({ success: true, data: { ...revenueFixture, estimatedEarningsVnd: 982, stories } });
      const titles = (tree: ReactNode) => nodes(tree, (node) => node.type === 'td' && node.props['data-label'] === 'Truyện').map((node) => allText(node).trim());
      const pager = (tree: ReactNode) => nodes(tree, (node) => node.type === Pager)[0].props as { page: number; totalPages: number; onPage: (page: number) => void };
      vi.stubGlobal('document', { getElementById: () => null });

      const first = await loadIncome();
      expect(titles(first)).toHaveLength(20);
      expect(titles(first).slice(0, 3)).toEqual(['Truyện 11', 'Truyện 21', 'Truyện 1']);
      expect(pager(first)).toMatchObject({ page: 1, totalPages: 2 });

      pager(first).onPage(2);
      const second = renderIncome();
      expect(titles(second)).toEqual(['Truyện 20']);

      const otherPeriod = { ...testPeriod, start: '2026-10-01', end: '2026-10-31' };
      renderIncome(otherPeriod);
      await tick();
      expect(pager(renderIncome(otherPeriod)).page).toBe(1);
    });

    it('shows forfeited reads and estimated earnings in the notice and story table', async () => {
      host.revenue.mockResolvedValue({
        success: true,
        data: {
          ...revenueFixture,
          forfeitedValidReads: 4,
          forfeitedEarningsVnd: 12000,
          stories: [{ ...revenueFixture.stories[0], forfeitedValidReads: 4, forfeitedEarningsVnd: 12000 }],
        },
      });

      const tree = await loadIncome();
      expect(allText(tree)).toContain('12.000 đ');
      expect(allText(tree)).toContain('4');
      expect(allText(tree)).toContain('~12.000 đ');
    });

    it('keeps the forfeiture notice hidden and shows a dash for legacy revenue data', async () => {
      const { forfeitedValidReads: _reads, forfeitedEarningsVnd: _earnings, ...legacy } = revenueFixture;
      host.revenue.mockResolvedValue({ success: true, data: legacy });

      const tree = await loadIncome();
      expect(nodes(tree, (node) => node.props.role === 'status')).toHaveLength(0);
      expect(nodes(tree, (node) => node.type === 'td' && node.props['data-label'] === 'Bị trừ do vi phạm').map(allText)).toEqual(['—', '—']);
    });

    it('shows the violation removal badge with the archived reason label', async () => {
      host.revenue.mockResolvedValue({
        success: true,
        data: {
          ...revenueFixture,
          stories: [{ ...revenueFixture.stories[0], removedForViolationAt: '2026-11-12T00:00:00Z', archivedReason: 'SafetyConcern' }],
        },
      });

      const tree = await loadIncome();
      expect(allText(tree)).toContain('Đã gỡ & khóa');
      expect(allText(tree)).toContain('Không an toàn');

      host.reset();
      host.revenue.mockResolvedValue({
        success: true,
        data: {
          ...revenueFixture,
          stories: [{ ...revenueFixture.stories[0], removedForViolationAt: '2026-11-12T00:00:00Z', archivedReason: null }],
        },
      });
      const noReasonTree = await loadIncome();
      const [badge] = nodes(noReasonTree, (node) => node.props.className === 'crs-removed-badge');
      expect(allText(badge).trim()).toBe('Đã gỡ & khóa');
    });

    it('shows the forfeiture notice when all other income metrics are zero', async () => {
      host.revenue.mockResolvedValue({
        success: true,
        data: { ...revenueFixture, myValidReads: 0, estimatedEarningsVnd: 0, forfeitedValidReads: 2, forfeitedEarningsVnd: 0, stories: [] },
      });

      const tree = await loadIncome();
      expect(nodes(tree, (node) => String(node.props?.className).includes('crs-forfeit-notice'))).toHaveLength(1);
      expect(allText(tree)).toContain('2');
      expect(allText(tree)).toContain('0 đ');
    });

    it('shows StatsEmpty when creator has no valid reads even if fund > 0', async () => {
      host.revenue.mockResolvedValue({
        success: true,
        message: '',
        data: { ...revenueFixture, myValidReads: 0, estimatedEarningsVnd: 0, stories: [] },
      });

      const tree = await loadIncome();

      expect(nodes(tree, (node) => node.type === StatsEmpty)).toHaveLength(1);
      expect(nodes(tree, (node) => String(node.props?.className).includes('crs-kpis'))).toHaveLength(0);
    });

    it('giải thích lượt đọc hợp lệ theo giới hạn API trả về', async () => {
      host.revenue.mockResolvedValue({
        success: true,
        message: '',
        data: {
          ...revenueFixture,
          validReadsPerStoryPerChildPerDay: 4,
          validReadsPerChildPerDay: 7,
          validReadsPerFamilyPerMonth: 50,
        },
      });

      const tree = await loadIncome();
      const [tooltip] = nodes(tree, (node) => node.type === 'span' && node.props.className === 'info-tip');

      expect(tooltip?.props.title).toContain('đọc hết truyện');
      expect(tooltip?.props.title).toContain('tối đa 4 lượt mỗi truyện mỗi ngày');
      expect(tooltip?.props.title).toContain('7 lượt mỗi ngày');
      expect(tooltip?.props.title).toContain('tối đa 50 lượt mỗi tháng');
    });

    it('calls showToast and hides "250.000 đ" when revenue service returns success: false', async () => {
      host.revenue.mockResolvedValue({
        success: false,
        message: 'Lỗi tải thu nhập',
        data: null,
      });

      renderIncome();
      await tick();
      const tree = renderIncome();

      expect(host.showToast).toHaveBeenCalledWith('Lỗi tải thu nhập', 'err');
      const text = allText(tree);
      expect(text).not.toContain('250.000 đ');
    });
  });

  describe('CreatorContentTab', () => {
    it.each([[3, '▲'], [20, '▼']])('tổng gửi duyệt so với kỳ trước (%i lần được duyệt) hiện %s, không có màu tốt/xấu', async (approved, arrow) => {
      host.content.mockImplementation(async (start: string) => ({
        success: true,
        data: { ...contentFixture, submissionsApproved: start === testPeriod.start ? 5 : approved },
      }));
      renderContent();
      await tick();
      const [change] = nodes(renderContent(), (node) =>
        node.type === 'span' && String(node.props.className).startsWith('kpi-card-change '));
      expect(allText(change)).toContain(arrow);
      expect(change.props.className).not.toMatch(/is-good|is-bad/);
    });

    it('uses the configured partner progress window in the InfoTip', async () => {
      host.content.mockResolvedValue({
        success: true,
        message: '',
        data: {
          ...contentFixture,
          partnerProgress: { ...contentFixture.partnerProgress, windowDays: 30 },
        },
      });

      renderContent();
      await tick();
      const tree = renderContent();
      const [tooltip] = nodes(tree, (node) => node.type === 'span' && node.props.className === 'info-tip' && String(node.props.title).startsWith('Tính'));

      expect(tooltip?.props.title).toBe('Tính trong 30 ngày gần nhất. Đạt cả 4 tiêu chí để lên hạng đối tác.');
    });

    it('does not guess a partner window when the API omits windowDays', async () => {
      renderContent();
      await tick();
      const tree = renderContent();
      const [tooltip] = nodes(tree, (node) => node.type === 'span' && node.props.className === 'info-tip' && String(node.props.title).startsWith('Tính'));

      expect(tooltip?.props.title).toBe('Tính trong những ngày gần nhất theo cấu hình. Đạt cả 4 tiêu chí để lên hạng đối tác.');
      expect(tooltip?.props.title).not.toContain('90');
    });
    it('shows published count, the 4 partner criteria and the "Đủ điều kiện" badge when isEligible is true', async () => {
      renderContent();
      await tick();
      const tree = renderContent();

      const text = allText(tree);
      expect(text).toContain('Đã xuất bản');
      expect(text).toContain('12');
      expect(text).toContain('Truyện đã xuất bản');
      expect(text).toContain('Tỉ lệ đọc xong');
      expect(text).toContain('Lượt đọc hợp lệ');
      expect(text).toContain('Không bị gỡ vì vi phạm');
      expect(text).toContain('Đủ điều kiện');
    });

    it.each([['PartnerCreator', 'Nhà sáng tạo đối tác'], ['Creator', 'Nhà sáng tạo thường']])(
      'shows the tier pill for tier %s from the creator API', async (tier, label) => {
        host.content.mockResolvedValue({ success: true, message: '', data: { ...contentFixture, tier } });

        renderContent();
        await tick();
        const tree = renderContent();
        const [pill] = nodes(tree, (node) => node.type === 'span' && node.props.className === 'pill cct-tier');

        expect(allText(pill)).toContain(label);
      });

    it('shows the configured violation removal limit and current count', async () => {
      host.content.mockResolvedValue({
        success: true,
        message: '',
        data: {
          ...contentFixture,
          partnerProgress: {
            ...contentFixture.partnerProgress,
            criteria: contentFixture.partnerProgress.criteria.map((criterion) =>
              criterion.key === 'no_violation_removals'
                ? { ...criterion, current: 1, target: 2, met: true }
                : criterion,
            ),
          },
        },
      });

      renderContent();
      await tick();
      const tree = renderContent();

      expect(allText(tree)).toContain('Bị gỡ vì vi phạm tối đa 2 truyện');
      expect(allText(tree)).toContain('1/2 truyện');
    });

    it.each([
      { tier: 'PartnerCreator', current: 1, target: 1, partner: true, warned: true },
      { tier: 'PartnerCreator', current: 1, target: 2, partner: true, warned: false },
      { tier: 'PartnerCreator', current: 0, target: 0, partner: true, warned: false },
      { tier: 'PartnerCreator', current: 2, target: 1, partner: true, warned: false },
      { tier: 'Creator', current: 1, target: 1, partner: false, warned: false },
    ])('explains keeping the partner tier: $tier with $current/$target removals', async ({ tier, current, target, partner, warned }) => {
      host.content.mockResolvedValue({
        success: true,
        message: '',
        data: {
          ...contentFixture,
          tier,
          partnerProgress: {
            ...contentFixture.partnerProgress,
            windowDays: 90,
            criteria: contentFixture.partnerProgress.criteria.map((criterion) =>
              criterion.key === 'no_violation_removals' ? { ...criterion, current, target, met: current <= target } : criterion,
            ),
          },
        },
      });

      renderContent();
      await tick();
      const tree = renderContent();
      const text = allText(tree);
      const [tooltip] = nodes(tree, (node) => node.type === 'span' && node.props.className === 'info-tip' && String(node.props.title).startsWith('Tính'));

      expect(text.includes('Tiêu chí giữ hạng đối tác')).toBe(partner);
      expect(text.includes('Tiến độ lên nhà sáng tạo đối tác')).toBe(!partner);
      expect(tooltip?.props.title).toBe(partner
        ? 'Tính trong 90 ngày gần nhất. Không đạt đủ 4 tiêu chí hai tháng liền, hoặc số truyện bị gỡ vì vi phạm vượt giới hạn, thì mất hạng đối tác.'
        : 'Tính trong 90 ngày gần nhất. Đạt cả 4 tiêu chí để lên hạng đối tác.');
      expect(text.includes('Đã chạm giới hạn. Thêm một truyện bị gỡ vì vi phạm sẽ mất hạng đối tác.')).toBe(warned);
    });

    it('keeps the zero violation limit wording and count', async () => {
      renderContent();
      await tick();
      const tree = renderContent();

      expect(allText(tree)).toContain('Không bị gỡ vì vi phạm');
      expect(allText(tree)).toContain('Không có');
    });

    it('hides "Đủ điều kiện" and calls showToast when isEligible is false / service fails', async () => {
      host.content.mockResolvedValue({
        success: true,
        message: '',
        data: {
          ...contentFixture,
          partnerProgress: {
            ...contentFixture.partnerProgress,
            isEligible: false,
          },
        },
      });

      renderContent();
      await tick();
      const tree = renderContent();
      expect(allText(tree)).not.toContain('Đủ điều kiện');

      host.reset();
      host.content.mockResolvedValue({
        success: false,
        message: 'Lỗi tải nội dung',
        data: null,
      });

      renderContent();
      await tick();
      expect(host.showToast).toHaveBeenCalledWith('Lỗi tải nội dung', 'err');
      const text2 = allText(renderContent());
      expect(text2).not.toContain('Đã xuất bản');
    });
  });
});

describe('So sánh thống kê nhà sáng tạo', () => {
  const today = new Date(2026, 11, 3);
  const comparison = previousPeriod(testPeriod, today)!;
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(today);
    host.reading.mockResolvedValue({ success: true, data: readingFixture });
    host.revenue.mockResolvedValue({ success: true, data: revenueFixture });
    host.content.mockResolvedValue({ success: true, data: contentFixture });
  });

  afterEach(() => {
    host.reset();
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('hiện phễu lượt đọc theo thứ tự và số liệu', async () => {
    renderReading();
    await tick();
    const rows = nodes(renderReading(), (node) => node.props.className === 'funnel-chart-row');
    expect(rows.map(allText)).toEqual([
      expect.stringMatching(/Lượt xem.*120/),
      expect.stringMatching(/Đọc xong.*30/),
      expect.stringMatching(/Lượt hợp lệ.*25/),
    ]);
  });

  it('tính thay đổi lượt xem từ số kỳ trước', async () => {
    host.reading.mockImplementation(async (start: string, end: string) => ({
      success: true,
      data: start === comparison.start && end === comparison.end
        ? { ...readingFixture, stories: readingFixture.stories.map((story) => ({ ...story, views: story.views / 2 })) }
        : readingFixture,
    }));
    renderReading();
    await tick();
    expect(allText(renderReading())).toContain('100,0 %');
  });

  it('giữ số và nhãn so sánh cũ trong lúc đổi kỳ', async () => {
    renderReading();
    await tick();
    renderReading();

    const nextPeriod: Period = { preset: 'custom', start: '2026-12-01', end: '2026-12-03' };
    host.reading.mockReturnValue(new Promise(() => {}));
    const pending = renderReading(nextPeriod);

    expect(pending.props['aria-busy']).toBe(true);
    expect(allText(pending)).toContain('120');
    expect(allText(pending)).toContain('so với cùng kỳ tháng trước (01/10–30/10)');
    expect(allText(pending)).toContain('0,0 %');
  });

  it('hiện dấu gạch ngang và không báo lỗi khi chỉ kỳ trước thất bại', async () => {
    host.reading.mockImplementation(async (start: string, end: string, _signal: AbortSignal, ...scope: unknown[]) =>
      scope.length === 0 && start === comparison.start && end === comparison.end
        ? { success: false, message: 'Lỗi kỳ trước' }
        : { success: true, data: readingFixture });
    renderReading();
    await tick();
    const tree = renderReading();
    expect(host.reading).toHaveBeenCalledWith(comparison.start, comparison.end, expect.any(AbortSignal));
    const pills = nodes(tree, (node) => node.props.className === 'kpi-card-change kpi-card-change--none');
    expect(pills.map((pill) => allText(pill).trim())).toEqual(Array(4).fill('—'));
    expect(host.showToast).not.toHaveBeenCalled();
  });

  it('ẩn so sánh trên cả bốn thẻ trạng thái nội dung', async () => {
    renderContent();
    await tick();
    const cards = nodes(renderContent(), (node) => node.type === 'article');
    expect(cards).toHaveLength(4);
    for (const card of cards) {
      expect(nodes(card, (node) => String(node.props.className).includes('kpi-card-change'))).toHaveLength(0);
    }
  });

  it('hiện thu nhập mỗi lượt hợp lệ và so sánh với kỳ trước', async () => {
    const label = 'Thu nhập mỗi lượt hợp lệ';
    host.revenue.mockImplementation(async (start: string, end: string) => ({
      success: true,
      data: start === comparison.start && end === comparison.end
        ? { ...revenueFixture, estimatedEarningsVnd: 3009, myValidReads: 10 }
        : { ...revenueFixture, estimatedEarningsVnd: 6187, myValidReads: 15 },
    }));

    const tree = await loadIncome();
    const [card] = nodes(tree, (node) => node.props.label === label && node.props.metric !== undefined);
    expect(card?.props.metric).toMatchObject({ value: 412, previous: 300 });
    expect(allText(card)).toContain('412 đ');
  });
});

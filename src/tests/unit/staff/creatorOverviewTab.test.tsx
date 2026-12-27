import { isValidElement, type ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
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

  return {
    reading,
    revenue,
    content,
    showToast,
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
  };
});

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useState: host.useState,
  useRef: host.useRef,
  useEffect: host.useEffect,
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
  prefersReducedMotion: () => true,
}));

vi.mock('@/app/lib/toast', () => ({
  showToast: host.showToast,
}));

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
  preset: 'lastMonth',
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

import KpiCard from '@/app/components/stats/KpiCard';
import { CreatorOverviewTab } from '@/app/features/staff/creator-statistics/CreatorOverviewTab';

const go = vi.fn();
const onOpenTab = vi.fn();

function renderOverview() {
  host.begin();
  const tree = CreatorOverviewTab({ period: testPeriod, months: testMonths, go, onOpenTab });
  host.commit();
  return tree;
}

async function loadOverview() {
  renderOverview();
  await tick();
  return renderOverview();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 3));
  host.reading.mockResolvedValue({ success: true, data: readingFixture });
  host.revenue.mockResolvedValue({ success: true, data: { ...revenueFixture, myValidReads: 42 } });
  host.content.mockResolvedValue({ success: true, data: contentFixture });
});

afterEach(() => {
  host.reset();
  vi.clearAllMocks();
  vi.useRealTimers();
});

it('hiện bốn KPI theo thứ tự và lấy lượt hợp lệ từ reading', async () => {
  const cards = nodes(await loadOverview(), (node) => node.type === KpiCard);
  expect(cards.map(({ props }) => props.label)).toEqual([
    'Lượt đọc hợp lệ', 'Thu nhập', 'Tỉ lệ đọc xong', 'Truyện đã xuất bản',
  ]);
  expect(cards[0].props.hero).toBe(true);
  expect(cards[0].props.metric).toMatchObject({ value: 25 });
  const incomeCard = cards.find(({ props }) => props.label === 'Thu nhập');
  expect(incomeCard?.props.sub).toBe('Đã chốt 200.000 đ · Ước tính chưa chốt 50.000 đ');
  expect(incomeCard?.props.sub).not.toBe('Ước tính, chốt khi hết tháng');
});

it('tính phần trăm truyện nổi bật trên tổng lượt hợp lệ, không chỉ 5 truyện đầu', async () => {
  const validReads = [6, 4, 3, 2, 2, 1, 1, 1];
  host.reading.mockResolvedValue({ success: true, data: {
    ...readingFixture,
    validReads: 20,
    stories: validReads.map((value, index) => ({
      ...readingFixture.stories[0], storyId: index + 1, title: `Truyện ${index + 1}`, validReads: value,
    })),
  } });
  const shares = nodes(await loadOverview(), (node) => node.props.className === 'ranked-bars-share')
    .map((node) => allText(node).replace(/\s+/g, ' ').trim());
  expect(shares).toEqual(['30,0 %', '20,0 %', '15,0 %', '10,0 %', '10,0 %']);
});

it('tải kỳ hiện tại và kỳ trước cho lượt đọc và thu nhập', async () => {
  await loadOverview();
  for (const api of [host.reading, host.revenue]) {
    expect(api).toHaveBeenCalledWith('2026-11-01', '2026-11-30', expect.any(AbortSignal));
    expect(api).toHaveBeenCalledWith('2026-10-01', '2026-10-31', expect.any(AbortSignal));
  }
});

it('hiện thay đổi của tỉ lệ đọc xong theo điểm phần trăm', async () => {
  host.reading.mockImplementation(async (start: string) => ({
    success: true,
    data: { ...readingFixture, completionRate: start === testPeriod.start ? 0.6 : 0.5 },
  }));
  const [rate] = nodes(await loadOverview(), (node) => node.props.label === 'Tỉ lệ đọc xong' && node.props.metric !== undefined);
  expect(allText(rate)).toContain('60%');
  expect(allText(rate)).toContain('10,0 điểm');
  expect(allText(rate)).not.toContain('20,0 %');
});

it('mở truyện của tôi từ việc cần gửi duyệt', async () => {
  const [button] = nodes(await loadOverview(), (node) =>
    node.type === 'button' && allText(node).includes('truyện đã sẵn sàng'));
  (button.props.onClick as () => void)();
  expect(go).toHaveBeenCalledWith('my-stories');
});

it('hiện trạng thái rỗng và giữ việc nên làm', async () => {
  host.reading.mockResolvedValue({ success: true, data: {
    ...readingFixture, validReads: 0, completionRate: 0, stories: [],
  } });
  host.revenue.mockResolvedValue({ success: true, data: { ...revenueFixture, estimatedEarningsVnd: 0 } });
  host.content.mockResolvedValue({ success: true, data: { ...contentFixture, published: 0 } });
  const tree = await loadOverview();
  expect(allText(tree)).toContain('Chưa có dữ liệu trong kỳ này');
  expect(allText(tree)).toContain('Việc nên làm');
});

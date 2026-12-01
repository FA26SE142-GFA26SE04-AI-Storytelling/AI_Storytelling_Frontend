import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminStatistics } from '@/app/features/staff/admin-statistics/AdminStatistics';
import { formatMetric } from '@/app/features/staff/admin-statistics/statLabels';
import type {
  UsersStatsTab as UsersData,
  ContentStatsTab as ContentData,
  CreditsStatsTab as CreditsData,
} from '@/app/types/adminStatistics';

const host = vi.hoisted(() => {
  type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
  const slots: Slot[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  return {
    revenue: vi.fn(),
    users: vi.fn(),
    content: vi.fn(),
    credits: vi.fn(),
    showToast: vi.fn(),
    render<T>(component: () => T) {
      cursor = 0;
      effects = [];
      const tree = component();
      effects.forEach((effect) => effect());
      return tree;
    },
    reset() {
      slots.forEach((slot) => slot.cleanup?.());
      slots.length = 0;
    },
    useState<T>(initial: T | (() => T)) {
      const slot = slots[cursor++] ??= {
        value: typeof initial === 'function' ? (initial as () => T)() : initial,
      };
      return [slot.value as T, (next: T | ((current: T) => T)) => {
        slot.value = typeof next === 'function' ? (next as (current: T) => T)(slot.value as T) : next;
      }] as const;
    },
    useEffect(effect: () => void | (() => void), deps?: readonly unknown[]) {
      const slot = slots[cursor++] ??= {};
      if (!deps || !slot.deps || deps.some((value, index) => !Object.is(value, slot.deps?.[index]))) {
        effects.push(() => {
          slot.cleanup?.();
          slot.deps = deps;
          slot.cleanup = effect() || undefined;
        });
      }
    },
  };
});

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useState: host.useState,
  useEffect: host.useEffect,
  useEffectEvent: (callback: unknown) => callback,
  useId: () => 'test-id',
}));
vi.mock('@/app/services/adminStatisticsService', () => ({
  adminStatisticsService: { revenue: host.revenue, users: host.users, content: host.content, credits: host.credits },
}));
vi.mock('@/app/lib/toast', () => ({ showToast: host.showToast }));
vi.mock('@/app/lib/motion', () => ({
  useRiseIn: () => ({ current: null }),
  usePop: () => ({ current: null }),
  useDrawDonut: () => ({ current: null }),
}));

afterEach(() => {
  host.reset();
  vi.resetAllMocks();
});

type Props = {
  children?: ReactNode;
  onClick?: () => void;
  onChange?: (event: { target: { checked: boolean; value: string } }) => void;
  className?: string;
  value?: string;
};

function renderTree(node: ReactNode): ReactNode {
  if (Array.isArray(node)) return node.map(renderTree);
  if (!isValidElement<Props>(node)) return node;
  if (typeof node.type === 'function') {
    return renderTree((node.type as (props: Props) => ReactNode)(node.props));
  }
  return cloneElement(node, { children: renderTree(node.props.children) });
}

function elements(node: ReactNode): ReactElement<Props>[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (!isValidElement<Props>(node)) return [];
  return [node, ...elements(node.props.children)];
}

function textOf(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<Props>(node)) {
    return textOf(node.props.children);
  }
  return typeof node === 'string' || typeof node === 'number' ? String(node) : '';
}

function button(tree: ReactNode, label: string) {
  const match = elements(tree).find((node) => node.type === 'button' && textOf(node) === label);
  if (!match) throw new Error(`Không tìm thấy nút ${label}`);
  return match.props;
}

const tick = () => new Promise<void>((resolve) => queueMicrotask(resolve));


const period = { from: '2026-11-01', to: '2026-11-30' };
const base = { period, previousPeriod: null, groupBy: 'day' as const, summary: {}, series: [] };
const users: UsersData = { ...base, byStatus: [], byPurchase: [] };
const content: ContentData = {
  ...base,
  byCategory: [], bySource: [], byScope: [],
  byStatusGroup: [{ key: 'InReview', label: 'InReview', value: 1, share: 1 }],
  categoryOptions: [{ id: 7, name: 'Phiêu lưu', type: null, isActive: false }],
  topStories: [
    { storyId: 1, title: 'Ếch học bơi', source: 'Ai', scope: 'Parent', completedReadings: 8 },
    { storyId: 2, title: 'Đầm sen', source: 'Manual', scope: 'Creator', completedReadings: 5 },
  ],
};
const credits: CreditsData = {
  ...base,
  summary: {
    granted: { value: 0, previous: null, changePercent: null },
    usageRate: { value: 0, previous: null, changePercent: null },
  },
  grantedBySource: [],
  usedBySource: [{ key: 'EventReward', label: 'EventReward', value: 2, share: 1 }],
};

const render = () => host.render(() => renderTree(<AdminStatistics />));

async function openTab(tab: string) {
  host.revenue.mockResolvedValue({ success: true, data: null });
  host.users.mockResolvedValue({ success: true, data: users });
  host.content.mockResolvedValue({ success: true, data: content });
  host.credits.mockResolvedValue({ success: true, data: credits });
  button(render(), tab).onClick!();
  render();
  await tick();
  return render();
}

function selectCheckbox(tree: ReactNode, label: string) {
  const option = elements(tree).find((node) => node.type === 'label' && textOf(node) === label);
  const checkbox = elements(option).find((node) => node.type === 'input');
  expect(checkbox).toBeDefined();
  checkbox!.props.onChange!({ target: { value: '', checked: true } });
  render();
}

describe('AdminStatistics tabs', () => {
  it.each([
    ['usageRate', 1.9, '1,9%'],
    ['approvalRate', 95.5, '95,5%'],
    ['conversionRate', 0, '0,0%'],
  ])('formats %s with one decimal', (key, value, formatted) => {
    expect(formatMetric(key, value)).toBe(formatted);
  });

  it('keeps chart metric button labels on one line', () => {
    const css = readFileSync(new URL('../../../app/styles/features/staff/admin-statistics/AdminStatistics.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.admin-stats-section\s+\.seg\s*\{[^}]*white-space:\s*nowrap/);
  });

  it('gửi Buyer khi chọn Đã mua', async () => {
    const tree = await openTab('Người dùng');
    const purchase = elements(tree).find((node) => node.type === 'select'
      && elements(node).some((option) => option.type === 'option' && textOf(option) === 'Đã mua'));
    expect(purchase).toBeDefined();
    const option = elements(purchase).find((node) => node.type === 'option' && textOf(node) === 'Đã mua');
    purchase!.props.onChange!({ target: { value: option!.props.value!, checked: false } });
    render();

    expect(host.users).toHaveBeenLastCalledWith(
      expect.objectContaining({ purchase: 'Buyer' }), expect.any(AbortSignal),
    );
  });

  it('gửi InReview khi chọn Đang duyệt', async () => {
    selectCheckbox(await openTab('Nội dung'), 'Đang duyệt');
    expect(host.content).toHaveBeenLastCalledWith(
      expect.objectContaining({ storyStatuses: ['InReview'] }), expect.any(AbortSignal),
    );
  });

  it('hiện hai hàng truyện trong bảng top truyện', async () => {
    const tree = await openTab('Nội dung');
    const table = elements(tree).find((node) => node.type === 'table'
      && elements(node).some((cell) => cell.type === 'th' && textOf(cell) === 'Tên truyện'));
    const body = elements(table).find((node) => node.type === 'tbody');
    const rows = elements(body).filter((node) => node.type === 'tr');
    expect(rows).toHaveLength(2);
    expect(rows.map(textOf)).toEqual([expect.stringContaining('Ếch học bơi'), expect.stringContaining('Đầm sen')]);
  });

  it('dịch nhóm InReview trong bảng phân tách', async () => {
    const tree = await openTab('Nội dung');
    expect(elements(tree).some((node) => node.type === 'td' && textOf(node) === 'Đang duyệt')).toBe(true);
  });

  it('lấy danh mục từ phản hồi và gửi ID dạng số', async () => {
    selectCheckbox(await openTab('Nội dung'), 'Phiêu lưu (ngừng dùng)');
    expect(host.content).toHaveBeenLastCalledWith(
      expect.objectContaining({ categoryIds: [7] }), expect.any(AbortSignal),
    );
  });

  it('hiện dấu gạch ở thẻ tỷ lệ sử dụng khi không có lượt cấp', async () => {
    const tree = await openTab('Lượt AI');
    const card = elements(tree).find((node) => node.props.className?.split(' ').includes('stat-card')
      && textOf(node).startsWith('Tỷ lệ sử dụng'));
    expect(textOf(card)).toContain('—');
  });

  it('dịch nguồn EventReward trong bảng phân tách', async () => {
    const tree = await openTab('Lượt AI');
    expect(elements(tree).some((node) => node.type === 'td' && textOf(node) === 'Thưởng sự kiện')).toBe(true);
  });
});

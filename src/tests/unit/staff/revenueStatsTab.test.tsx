import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import {
  DEFAULT_REVENUE_FILTERS,
  RevenueStatsTab,
} from '@/app/features/staff/admin-statistics/RevenueStatsTab';
import type { RevenueStatsTab as RevenueData } from '@/app/types/adminStatistics';

const host = vi.hoisted(() => {
  type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
  const slots: Slot[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  return {
    revenue: vi.fn(),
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
  adminStatisticsService: { revenue: host.revenue },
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
  onChange?: (event: { target: { checked: boolean } }) => void;
  className?: string;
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
const fixture: RevenueData = {
  period,
  previousPeriod: null,
  groupBy: 'day',
  summary: { revenue: { value: 99000, previous: 49000, changePercent: 102 } },
  series: [],
  byPlan: [],
  byPlanType: [],
  byStatus: [],
  byConfirmation: [],
  planOptions: [
    { id: 1, name: 'Gói tháng', type: 'Reading', isActive: true },
    { id: 2, name: 'Gói năm', type: 'Reading', isActive: false },
  ],
  revenueExcludedByStatusFilter: false,
};

function Harness() {
  const [filters, setFilters] = useState(DEFAULT_REVENUE_FILTERS);
  return <RevenueStatsTab common={{ ...period, compare: true }} filters={filters} onFilters={setFilters} />;
}

const render = () => elements(host.render(() => renderTree(<Harness />)));

async function loadFixture(data = fixture) {
  host.revenue.mockResolvedValue({ success: true, message: '', data });
  render();
  await tick();
  return render();
}

function selectPlan(label: string) {
  const option = render().find((node) => node.type === 'label' && textOf(node) === label);
  const checkbox = elements(option).find((node) => node.type === 'input');
  expect(checkbox).toBeDefined();
  checkbox!.props.onChange!({ target: { checked: true } });
}

describe('RevenueStatsTab', () => {
  it('không hiện số giao dịch trong donut doanh thu theo loại gói', async () => {
    const tree = await loadFixture({
      ...fixture,
      byPlanType: [{ key: 'Reading', label: 'Gói Đọc', value: 99000, share: 1 }],
    });
    const donut = tree.find((node) => node.props.className === 'rev-donut-card');

    expect(textOf(donut)).toContain('Gói Đọc');
    expect(textOf(donut)).not.toContain('giao dịch');
  });

  it('gửi cả hai ID khi chọn hai gói', async () => {
    await loadFixture();
    selectPlan('Gói tháng');
    selectPlan('Gói năm (ngừng bán)');
    render();

    expect(host.revenue).toHaveBeenLastCalledWith(
      expect.objectContaining({ planIds: [1, 2] }),
      expect.any(AbortSignal),
    );
  });

  it('giải thích khi bộ lọc trạng thái loại doanh thu', async () => {
    const tree = await loadFixture({ ...fixture, revenueExcludedByStatusFilter: true });
    expect(textOf(tree[0])).toContain('Doanh thu chỉ tính giao dịch đã thanh toán.');
  });

  it('hiện ▲ trong thẻ Doanh thu tăng so với kỳ trước', async () => {
    const tree = await loadFixture();
    const card = tree.find((node) => node.props.className?.split(' ').includes('stat-card')
      && textOf(node).startsWith('Doanh thu'));
    expect(textOf(card)).toContain('▲');
  });

  it('hiện lỗi, báo toast và tải lại khi bấm Thử lại', async () => {
    host.revenue.mockResolvedValue({ success: false, message: 'Lỗi thử', data: null });
    render();
    await tick();
    const tree = render();
    expect(textOf(tree[0])).toContain('Không tải được số liệu');
    expect(host.showToast).toHaveBeenCalledWith('Lỗi thử', 'err');

    button(tree, 'Thử lại').onClick!();
    render();
    expect(host.revenue).toHaveBeenCalledTimes(2);
  });
});

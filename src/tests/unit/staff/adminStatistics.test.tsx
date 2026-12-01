import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminStatistics } from '@/app/features/staff/admin-statistics/AdminStatistics';
import { useAdminStats } from '@/app/features/staff/admin-statistics/useAdminStats';
import { presetRange } from '@/app/lib/statPeriods';
import type { ApiResponse } from '@/app/types/auth';

const host = vi.hoisted(() => {
  type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
  const slots: Slot[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  return {
    revenue: vi.fn(),
    creators: vi.fn(),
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
  adminStatisticsService: { revenue: host.revenue, creators: host.creators },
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
  'aria-checked'?: boolean;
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

function renderPage() {
  return elements(host.render(() => renderTree(<AdminStatistics />)));
}

describe('AdminStatistics', () => {
  it('tải doanh thu một lần với bộ lọc Tháng này', () => {
    host.revenue.mockResolvedValue({ success: true, data: null });
    renderPage();
    renderPage();

    const { from, to } = presetRange('thisMonth');
    expect(host.revenue).toHaveBeenCalledExactlyOnceWith({
      from, to, compare: false, planIds: [], planTypes: [], statuses: [], confirmation: 'All',
    }, expect.any(AbortSignal));
  });

  it('giữ kỳ và bộ lọc doanh thu khi chuyển tab', () => {
    host.revenue.mockResolvedValue({ success: true, data: null });
    button(renderPage(), '7 ngày').onClick!();
    const paid = renderPage().find((node) => node.type === 'label' && textOf(node) === 'Đã thanh toán');
    const checkbox = elements(paid).find((node) => node.type === 'input');
    expect(checkbox).toBeDefined();
    checkbox!.props.onChange!({ target: { checked: true } });
    host.creators.mockResolvedValue({ success: true, data: null });
    button(renderPage(), 'Nhà sáng tạo').onClick!();
    renderPage();
    const { from, to } = presetRange('last7');
    expect(host.creators).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ from, to, pageIndex: 1 }),
      expect.any(AbortSignal),
    );
    button(renderPage(), 'Doanh thu').onClick!();
    expect(button(renderPage(), '7 ngày')['aria-checked']).toBe(true);
    expect(host.revenue).toHaveBeenLastCalledWith(
      expect.objectContaining({ from, to, statuses: ['Paid'] }),
      expect.any(AbortSignal),
    );
  });
});

describe('useAdminStats', () => {
  it('huỷ A và giữ dữ liệu B khi A về sau B', async () => {
    let finishA!: (response: ApiResponse<string>) => void;
    const load = vi.fn<(q: { id: string }, signal: AbortSignal) => Promise<ApiResponse<string>>>()
      .mockImplementationOnce(() => new Promise((resolve) => { finishA = resolve; }))
      .mockResolvedValue({ success: true, message: '', data: 'B' });
    const render = (id: string) => host.render(() => useAdminStats(load, { id }));

    render('A');
    const signalA = load.mock.calls[0][1];
    render('B');
    expect(signalA.aborted).toBe(true);
    await tick();
    expect(render('B').data).toBe('B');
    finishA({ success: true, message: '', data: 'A' });
    await tick();
    expect(render('B').data).toBe('B');
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('không tải khi query là null', () => {
    const load = vi.fn();
    host.render(() => useAdminStats(load, null));
    expect(load).not.toHaveBeenCalled();
  });
});

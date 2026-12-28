import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminStatistics } from '@/app/features/staff/admin-statistics/AdminStatistics';
import { useAdminStats } from '@/app/features/staff/admin-statistics/useAdminStats';
import { isAllZero } from '@/app/features/staff/admin-statistics/statLabels';
import { presetRange } from '@/app/lib/statPeriods';
import type { ApiResponse } from '@/app/types/auth';

const host = vi.hoisted(() => {
  type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
  const slots: Slot[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  return {
    getMeta: vi.fn(),
    getOverview: vi.fn(),
    getLearning: vi.fn(),
    getAiSafety: vi.fn(),
    getAiCost: vi.fn(),
    getRevenue: vi.fn(),
    getCreators: vi.fn(),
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
// Tab nằm trên URL: thay useUrlQuery bằng state của host để test không cần router Next.
vi.mock('@/app/lib/urlQuery', () => ({
  useUrlQuery: () => {
    const [query, setQuery] = host.useState(new URLSearchParams());
    return [query, (patch: Record<string, string | null>) => setQuery((current: URLSearchParams) => {
      const next = new URLSearchParams(current);
      for (const [key, value] of Object.entries(patch)) { if (value) next.set(key, value); else next.delete(key); }
      return next;
    })] as const;
  },
}));
vi.mock('@/app/services/adminStatisticsService', () => ({
  adminStatisticsService: {
    getRevenue: host.getRevenue, getCreators: host.getCreators, getMeta: host.getMeta,
    getOverview: host.getOverview, getLearning: host.getLearning, getAiSafety: host.getAiSafety,
  },
}));
vi.mock('@/app/features/staff/staffAccess', () => ({ useAccess: () => ({ state: 'Enabled', reason: null }) }));
vi.mock('@/app/components/brand/Frog', () => ({ default: () => null }));
vi.mock('@/app/lib/toast', () => ({ showToast: host.showToast }));
vi.mock('@/app/lib/motion', () => ({
  useGrowBars: () => ({ current: null }),
  prefersReducedMotion: () => true,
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
  onChange?: (event: { target: { checked?: boolean; value?: string } }) => void;
  'aria-checked'?: boolean;
  'aria-selected'?: boolean;
  role?: string;
  disabled?: boolean;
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
    host.getRevenue.mockResolvedValue({ success: true, data: null });
    button(renderPage(), 'Tháng này').onClick!();
    button(renderPage(), 'Doanh thu').onClick!();
    renderPage();
    renderPage();

    const { from, to } = presetRange('thisMonth');
    expect(host.getRevenue).toHaveBeenCalledExactlyOnceWith({
      from, to, compare: true, planIds: [], planTypes: [],
    }, expect.any(AbortSignal));
  });

  it('giữ kỳ và bộ lọc doanh thu khi chuyển tab', () => {
    host.getRevenue.mockResolvedValue({ success: true, data: null });
    button(renderPage(), 'Doanh thu').onClick!();
    button(renderPage(), '7 ngày').onClick!();
    const reading = renderPage().find((node) => node.type === 'label' && textOf(node) === 'Gói Đọc');
    const checkbox = elements(reading).find((node) => node.type === 'input');
    expect(checkbox).toBeDefined();
    checkbox!.props.onChange!({ target: { checked: true } });
    host.getCreators.mockResolvedValue({ success: true, data: null });
    button(renderPage(), 'Tác giả').onClick!();
    renderPage();
    const { from, to } = presetRange('last7');
    expect(host.getCreators).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ from, to, pageIndex: 1 }),
      expect.any(AbortSignal),
    );
    expect(host.getCreators.mock.calls[0][0]).not.toHaveProperty('planTypes');
    button(renderPage(), 'Doanh thu').onClick!();
    expect(button(renderPage(), '7 ngày')['aria-checked']).toBe(true);
    expect(host.getRevenue).toHaveBeenLastCalledWith({
      from, to, compare: true, planIds: [], planTypes: ['Reading'],
    }, expect.any(AbortSignal));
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

describe('Khung thống kê v2', () => {
  it('mở Toàn cảnh với kỳ 30 ngày, tải meta một lần và giữ nhóm kỳ khi đổi tab', async () => {
    host.getMeta.mockRejectedValue(new Error('meta'));
    host.getOverview.mockResolvedValue({ success: true, data: null });
    host.getLearning.mockResolvedValue({ success: true, data: null });
    const page = renderPage();
    const tabs = page.filter(({ props }) => props.role === 'tab');
    expect(tabs.map(textOf)).toEqual(['Toàn cảnh', 'Bé học tập', 'AI & an toàn', 'Chi phí AI', 'Lỗi AI', 'Doanh thu', 'Tác giả']);
    expect(textOf(tabs.find(({ props }) => props['aria-selected']))).toBe('Toàn cảnh');
    expect(button(page, '30 ngày')['aria-checked']).toBe(true);
    await tick();
    expect(button(renderPage(), 'Toàn thời gian').disabled).toBe(true);
    expect(host.getMeta).toHaveBeenCalledTimes(1);
    const { from, to } = presetRange('last30');
    expect(host.getOverview).toHaveBeenCalledExactlyOnceWith({ from, to, compare: true }, expect.any(AbortSignal));

    page.find((node) => node.type === 'select')!.props.onChange!({ target: { value: 'week' } });
    button(renderPage(), 'Bé học tập').onClick!();
    renderPage();
    expect(host.getLearning).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ from, to, groupBy: 'week', compare: true }), expect.any(AbortSignal),
    );
    expect(host.getMeta).toHaveBeenCalledTimes(1);
  });

  it('kiểm tra số hiện tại của đúng các KPI', () => {
    const summary = {
      first: { value: 0, previous: 4, changePercent: -100 },
      second: { value: 1, previous: 0, changePercent: null },
    };
    expect(isAllZero(summary, ['first'])).toBe(true);
    expect(isAllZero(summary, ['first', 'second'])).toBe(false);
  });
});

it('chuyển sang Toàn thời gian từ trạng thái trống và chỉ tải lại Toàn cảnh một lần', async () => {
  const { from, to } = presetRange('last30');
  const period = { from, to };
  const zero = { value: 0, previous: null, changePercent: null };
  host.getMeta.mockResolvedValue({ success: true, data: { dataStartDate: period.from, today: period.to } });
  host.getOverview.mockResolvedValue({
    success: true,
    data: {
      period, groupBy: 'day', previousPeriod: null, series: [], previousSeries: null, funnel: [],
      summary: { activeParents: zero, activeChildren: zero, completedReadings: zero, revenue: zero },
    },
  });
  renderPage();
  await tick();
  button(renderPage(), 'Xem toàn thời gian').onClick!();
  expect(button(renderPage(), 'Toàn thời gian')['aria-checked']).toBe(true);
  expect(host.getOverview).toHaveBeenCalledTimes(2);
  expect(host.getOverview).toHaveBeenLastCalledWith({ ...period, compare: false }, expect.any(AbortSignal));
});

it('mỗi thay đổi bộ lọc tải một lần và giữ lựa chọn riêng của từng tab', () => {
  const pending = new Promise(() => {});
  host.getOverview.mockReturnValue(pending);
  host.getLearning.mockReturnValue(pending);
  host.getAiSafety.mockReturnValue(pending);
  button(renderPage(), 'Bé học tập').onClick!();
  const setCheckbox = (label: string) => {
    const row = renderPage().find((node) => node.type === 'label' && textOf(node) === label);
    elements(row).find(({ type }) => type === 'input')!.props.onChange!({ target: { checked: true } });
    renderPage();
  };
  setCheckbox('6–8 tuổi');
  setCheckbox('AI');
  expect(host.getLearning).toHaveBeenCalledTimes(3);
  expect(host.getLearning).toHaveBeenLastCalledWith(
    expect.objectContaining({ ageBands: ['Age_6_8'], storySources: ['Ai'] }), expect.any(AbortSignal),
  );
  button(renderPage(), 'AI & an toàn').onClick!();
  setCheckbox('Truyện gia đình');
  expect(host.getAiSafety).toHaveBeenCalledTimes(2);
  expect(host.getAiSafety).toHaveBeenLastCalledWith(
    expect.objectContaining({ scopes: ['Parent'] }), expect.any(AbortSignal),
  );
  button(renderPage(), 'Bé học tập').onClick!();
  renderPage();
  expect(host.getLearning).toHaveBeenCalledTimes(4);
  expect(host.getLearning).toHaveBeenLastCalledWith(
    expect.objectContaining({ ageBands: ['Age_6_8'], storySources: ['Ai'] }), expect.any(AbortSignal),
  );
  expect(host.getOverview).toHaveBeenCalledTimes(1);
});

it('gửi lại truy vấn của tab khi bấm Thử lại', async () => {
  host.getOverview.mockRejectedValue(new Error('overview'));
  renderPage();
  await tick();
  button(renderPage(), 'Thử lại').onClick!();
  renderPage();
  expect(host.getOverview).toHaveBeenCalledTimes(2);
  expect(host.getOverview.mock.calls[1][0]).toEqual(host.getOverview.mock.calls[0][0]);
});

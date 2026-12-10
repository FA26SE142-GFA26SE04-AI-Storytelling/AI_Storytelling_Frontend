import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminStatistics } from '@/app/features/staff/admin-statistics/AdminStatistics';
import { presetRange } from '@/app/lib/statPeriods';
import type { RevenueStats as RevenueData } from '@/app/types/adminStatistics';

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
vi.mock('@/app/components/brand/Frog', () => ({ default: () => null }));
vi.mock('@/app/features/staff/admin-statistics/OverviewStatsTab', () => ({ OverviewStatsTab: () => null }));
vi.mock('@/app/features/staff/admin-statistics/FinanceFacts', () => ({ RevenueFactsBlock: () => null }));
vi.mock('@/app/services/adminStatisticsService', () => ({
  adminStatisticsService: { getRevenue: host.revenue, getMeta: vi.fn() },
}));
vi.mock('@/app/lib/toast', () => ({ showToast: host.showToast }));
vi.mock('@/app/lib/motion', () => ({
  useRiseIn: () => ({ current: null }),
  prefersReducedMotion: () => true,
  useGrowBars: () => ({ current: null }),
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
  popover?: string;
  'aria-pressed'?: boolean;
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

const period = { from: '2026-11-01', to: '2026-11-30' };
const metric = (value: number) => ({ value, previous: null, changePercent: null });
const fixture: RevenueData = {
  period,
  previousPeriod: null,
  groupBy: 'day',
  summary: {
    revenue: { value: 99000, previous: 49000, changePercent: 102 },
    buyingParents: metric(3), averageOrderValue: metric(33000), repeatRate: metric(10),
    creatorFund: metric(12000), pendingTransactions: metric(3),
  },
  previousSeries: null,
  series: [],
  byPlan: [{ key: '1', label: 'Gói tháng', value: 99000, share: 1 }],
  byPlanType: [{ key: 'Reading', label: 'Gói Đọc', value: 99000, share: 1 }],
  planOptions: [
    { id: 1, name: 'Gói tháng', type: 'Reading', isActive: true },
    { id: 2, name: 'Gói năm', type: 'Reading', isActive: false },
  ],
};

const render = () => elements(host.render(() => renderTree(<AdminStatistics />)));

function openRevenue() {
  button(render(), 'Doanh thu').onClick!();
  render();
}

async function loadFixture(data = fixture) {
  host.revenue.mockResolvedValue({ success: true, message: '', data });
  openRevenue();
  await tick();
  return render();
}

function selectFilterOption(label: string) {
  const option = render().find((node) => node.type === 'label' && textOf(node) === label);
  const checkbox = elements(option).find((node) => node.type === 'input');
  expect(checkbox).toBeDefined();
  checkbox!.props.onChange!({ target: { checked: true } });
}

describe('RevenueStatsTab', () => {
  it('hiện bốn KPI theo thứ tự, có hero và hai nhóm doanh thu bằng tiền', async () => {
    const tree = await loadFixture();
    const cards = tree.filter((node) => node.type === 'article' && node.props.className?.includes('kpi-card'));
    expect(cards.map((card) => elements(card).find((node) => node.props.className === 'kpi-card-label')).map(textOf))
      .toEqual(['Doanh thu', 'Phụ huynh trả phí', 'Giá trị TB / giao dịch', 'Tỉ lệ mua lại']);
    expect(cards[0].props.className).toContain('kpi-card--hero');
    expect(textOf(cards[0])).toContain('▲');
    expect(tree.some((node) => node.type === 'table' || node.props.className === 'rev-donut-card')).toBe(false);
    const content = textOf(tree[0]);
    for (const label of ['Theo loại gói', 'Theo gói', '99.000 đ', 'Quỹ nhà sáng tạo', '12.000 đ']) {
      expect(content).toContain(label);
    }
    expect(content).toContain('Phần trích từ Gói Đọc và Gói Sáng tạo, chia đều theo những ngày gói còn hạn trong kỳ.');
    expect(content).not.toContain('Giao dịch chờ thanh toán');
    button(tree, 'Giao dịch đã thanh toán').onClick!();
    expect(button(render(), 'Giao dịch đã thanh toán')['aria-pressed']).toBe(true);
    expect(host.revenue).toHaveBeenCalledTimes(1);
  });

  it('đặt Gói và Loại gói trong popover Lọc', async () => {
    const tree = await loadFixture();
    const popover = tree.find((node) => node.props.popover === 'auto');
    expect(textOf(popover)).toContain('Gói');
    expect(textOf(popover)).toContain('Loại gói');
    expect(textOf(popover)).not.toMatch(/Trạng thái|Xác nhận/);
    button(tree, 'Lọc');
  });

  it('hiện trạng thái rỗng khi cả bốn KPI bằng 0', async () => {
    const tree = await loadFixture({
      ...fixture,
      summary: { revenue: metric(0), buyingParents: metric(0), averageOrderValue: metric(0), repeatRate: metric(0) },
    });
    expect(textOf(tree[0])).toContain('Chưa có dữ liệu');
    expect(tree.some((node) => node.props.className?.includes('kpi-card'))).toBe(false);
  });

  it('gửi cả hai ID khi chọn hai gói', async () => {
    await loadFixture();
    expect(host.revenue).toHaveBeenCalledTimes(1);
    selectFilterOption('Gói tháng');
    render();
    expect(host.revenue).toHaveBeenCalledTimes(2);
    selectFilterOption('Gói năm (ngừng bán)');
    render();
    expect(host.revenue).toHaveBeenCalledTimes(3);

    expect(host.revenue).toHaveBeenLastCalledWith(
      expect.objectContaining({ planIds: [1, 2] }),
      expect.any(AbortSignal),
    );
  });

  it('tải Doanh thu một lần với kỳ Tháng này đã chọn', () => {
    host.revenue.mockResolvedValue({ success: true, data: fixture });
    button(render(), 'Tháng này').onClick!();
    openRevenue();
    render();
    const { from, to } = presetRange('thisMonth');
    expect(host.revenue).toHaveBeenCalledExactlyOnceWith({
      from, to, compare: true, planIds: [], planTypes: [],
    }, expect.any(AbortSignal));
  });

  it('giữ kỳ và Loại gói khi chuyển qua Toàn cảnh rồi trở lại Doanh thu', async () => {
    await loadFixture();
    button(render(), '7 ngày').onClick!();
    selectFilterOption('Gói Đọc');
    render();
    button(render(), 'Toàn cảnh').onClick!();
    render();
    const { from, to } = presetRange('last7');
    host.revenue.mockClear();
    openRevenue();
    expect(button(render(), '7 ngày')['aria-checked']).toBe(true);
    expect(host.revenue).toHaveBeenCalledExactlyOnceWith({
      from, to, compare: true, planIds: [], planTypes: ['Reading'],
    }, expect.any(AbortSignal));
  });

  it('hiện lỗi, báo toast và tải lại khi bấm Thử lại', async () => {
    host.revenue.mockResolvedValue({ success: false, message: 'Lỗi thử', data: null });
    openRevenue();
    await tick();
    const tree = render();
    expect(textOf(tree[0])).toContain('Không tải được số liệu');
    expect(host.showToast).toHaveBeenCalledWith('Lỗi thử', 'err');

    button(tree, 'Thử lại').onClick!();
    render();
    expect(host.revenue).toHaveBeenCalledTimes(2);
  });
});

import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminStatistics } from '@/app/features/staff/admin-statistics/AdminStatistics';
import { presetRange } from '@/app/lib/statPeriods';
import type { CreatorsStatsQuery, CreatorsStatsTab as CreatorsData } from '@/app/types/adminStatistics';
import type { AdminCreatorStatisticsRow } from '@/app/types/creatorAdmin';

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
  vi.useRealTimers();
  vi.resetAllMocks();
});

type Props = {
  children?: ReactNode;
  onClick?: () => void;
  onChange?: (event: { target: { checked: boolean; value: string } }) => void;
  className?: string;
  type?: string;
  value?: string;
  disabled?: boolean;
  'aria-sort'?: string;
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

const common = { from: '2026-12-01', to: '2026-12-31', compare: false };
const creator: AdminCreatorStatisticsRow = {
  creatorUserId: 7, username: 'ech', fullName: 'Ếch Xanh', status: 'Active', tier: 'Partner',
  storiesCreated: 3, publishedStories: 2, views: 10, favorites: 4, completedReadings: 2,
  validReads: 2, estimatedEarningsVnd: 1000,
};

function mockCreators() {
  host.creators.mockImplementation(async (query: CreatorsStatsQuery) => {
    const data: CreatorsData = {
      period: { from: query.from, to: query.to }, previousPeriod: null, groupBy: 'day',
      summary: {}, series: [], byTier: [],
      creators: {
        items: [creator], pageIndex: query.pageIndex, pageSize: 20, totalCount: 60, totalPages: 3,
        hasPreviousPage: query.pageIndex > 1, hasNextPage: query.pageIndex < 3,
      },
    };
    return { success: true, data };
  });
}

async function mountTab() {
  const { CreatorsStatsTab, DEFAULT_CREATORS_FILTERS } = await import(
    '@/app/features/staff/admin-statistics/CreatorsStatsTab'
  );
  mockCreators();
  let filters = { ...DEFAULT_CREATORS_FILTERS, pageIndex: 3 };
  const render = () => host.render(() => renderTree(
    <CreatorsStatsTab common={common} filters={filters} onFilters={(next) => { filters = next; }} />,
  ));
  render();
  await Promise.resolve();
  expect(host.creators).toHaveBeenLastCalledWith(expect.objectContaining({ pageIndex: 3 }), expect.any(AbortSignal));
  return render;
}

function expectQuery(fields: Partial<CreatorsStatsQuery>) {
  expect(host.creators).toHaveBeenLastCalledWith(expect.objectContaining(fields), expect.any(AbortSignal));
}

describe('CreatorsStatsTab', () => {
  it('hiện chữ đang gõ ngay và chỉ tìm từ trang 1 sau 300 ms', async () => {
    const render = await mountTab();
    vi.useFakeTimers();
    const searchInput = () => elements(render()).find((node) => node.type === 'input' && node.props.type === 'search');
    searchInput()!.props.onChange!({ target: { value: 'ech', checked: false } });
    expect(searchInput()?.props.value).toBe('ech');
    vi.advanceTimersByTime(299);
    render();
    expect(host.creators).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    render();
    expect(host.creators).toHaveBeenCalledTimes(2);
    expectQuery({ search: 'ech', pageIndex: 1 });
  });

  it('chọn cấp Đối tác khi đang ở trang 3 thì về trang 1', async () => {
    const render = await mountTab();
    const partner = elements(render()).find((node) => node.type === 'label' && textOf(node) === 'Đối tác');
    const checkbox = elements(partner).find((node) => node.type === 'input');
    checkbox!.props.onChange!({ target: { checked: true, value: '' } });
    render();
    expectQuery({ tiers: ['Partner'], pageIndex: 1 });
  });

  it('bấm cột Lượt xem lần lượt sắp xếp giảm dần và tăng dần', async () => {
    const render = await mountTab();
    const headers = () => elements(render()).filter((node) => node.type === 'th');
    const views = () => headers().find((node) => textOf(node) === 'Lượt xem');
    button(views(), 'Lượt xem').onClick!();
    expect(views()?.props['aria-sort']).toBe('descending');
    expectQuery({ sortBy: 'Views', sortDir: 'Desc', pageIndex: 1 });
    button(views(), 'Lượt xem').onClick!();
    expect(views()?.props['aria-sort']).toBe('ascending');
    expectQuery({ sortBy: 'Views', sortDir: 'Asc', pageIndex: 1 });
    expect(headers().filter((node) => node.props['aria-sort'])).toHaveLength(1);
  });

  it('giữ tiêu đề tĩnh và nội dung cũ khi bảng không nhận sort', async () => {
    const { CreatorStatsTable } = await import('@/app/features/staff/admin-statistics/CreatorStatsTable');
    const table = renderTree(<CreatorStatsTable rows={[creator]} />);
    const nodes = elements(table);
    expect(nodes.filter((node) => node.type === 'th').map(textOf)).toEqual([
      'Nhà sáng tạo', 'Cấp', 'Truyện tạo trong kỳ', 'Đang công khai', 'Lượt xem', 'Yêu thích', 'Đọc hợp lệ', 'Thu nhập dự kiến',
    ]);
    expect(nodes.some((node) => node.type === 'button')).toBe(false);
    expect(nodes.some((node) => node.props['aria-sort'])).toBe(false);
    expect(nodes.some((node) => node.props.className === 'pill ok' && textOf(node) === 'Đối tác')).toBe(true);
    expect(textOf(table)).toContain('ech · Đang hoạt động');
  });

  it('hiện Trang 1 / 1 và vô hiệu hóa nút Sau khi không có nhà sáng tạo', async () => {
    host.revenue.mockResolvedValue({ success: true, data: null });
    host.creators.mockResolvedValue({
      success: true,
      data: {
        period: common, previousPeriod: null, groupBy: 'day', summary: {}, series: [], byTier: [],
        creators: {
          items: [], totalCount: 0, totalPages: 0, pageIndex: 1, pageSize: 20,
          hasPreviousPage: false, hasNextPage: false,
        },
      } satisfies CreatorsData,
    });
    const render = () => host.render(() => renderTree(<AdminStatistics />));
    button(render(), 'Nhà sáng tạo').onClick!();
    render();
    await Promise.resolve();

    const tree = render();
    expect(elements(tree).filter((node) => node.type === 'span').map(textOf)).toContain('Trang 1 / 1');
    expect(button(tree, 'Sau').disabled).toBe(true);
  });

  it('đổi kỳ chung khi đang ở trang 3 thì tải trang 1 theo kỳ mới', async () => {
    host.revenue.mockResolvedValue({ success: true, data: null });
    mockCreators();
    const render = () => host.render(() => renderTree(<AdminStatistics />));
    button(render(), 'Nhà sáng tạo').onClick!();
    render();
    await Promise.resolve();
    button(render(), 'Sau').onClick!();
    render();
    await Promise.resolve();
    button(render(), 'Sau').onClick!();
    render();
    await Promise.resolve();
    expect(textOf(render())).toContain('Trang 3 / 3');
    expectQuery({ pageIndex: 3 });
    host.creators.mockClear();
    button(render(), '7 ngày').onClick!();
    render();
    expect(host.creators).toHaveBeenCalledTimes(1);
    const { from, to } = presetRange('last7');
    expectQuery({ from, to, pageIndex: 1 });
  });
});

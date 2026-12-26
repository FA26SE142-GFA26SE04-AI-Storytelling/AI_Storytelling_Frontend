import { readFileSync } from 'node:fs';
import { cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminStatistics } from '@/app/features/staff/admin-statistics/AdminStatistics';
import { money } from '@/app/components/stats/statFormat';
import { presetRange } from '@/app/lib/statPeriods';
import type { CreatorsStatsQuery, CreatorsStats as CreatorsData } from '@/app/types/adminStatistics';
import type { AdminCreatorStatisticsRow } from '@/app/types/creatorAdmin';

const host = vi.hoisted(() => {
  type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
  const slots: Slot[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  return {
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
vi.mock('@/app/services/adminStatisticsService', () => ({
  adminStatisticsService: { getCreators: host.creators, getMeta: vi.fn() },
}));
vi.mock('@/app/lib/toast', () => ({ showToast: host.showToast }));
vi.mock('@/app/lib/motion', () => ({
  useRiseIn: () => ({ current: null }),
  prefersReducedMotion: () => true,
  useGrowBars: () => ({ current: null }),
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
  'aria-pressed'?: boolean;
  popover?: string;
  title?: string;
  'data-label'?: string;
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

const metric = (value: number) => ({ value, previous: null, changePercent: null });
const summary = {
  validReads: metric(10), publishedStories: metric(3), creatorFund: metric(12000), aiCreditsUsed: metric(5),
  totalCreators: metric(7), partnerCreators: metric(2),
};
const series = ['2026-12-01', '2026-12-02'].map((date) => ({
  bucketStart: date, bucketEnd: date, values: { validReads: 5, storiesCreated: 2, aiCreditsUsed: 2 },
}));

function mockCreators(extra: Partial<CreatorsData> = {}) {
  host.creators.mockImplementation(async (query: CreatorsStatsQuery) => {
    const data: CreatorsData = {
      period: { from: query.from, to: query.to }, previousPeriod: null, groupBy: 'day',
      summary, series, previousSeries: null,
      byTier: [{ key: 'Partner', label: 'Partner', value: 2, share: 1 }],
      creditsUsedBySource: [{ key: 'Trial', label: 'Trial', value: 5, share: 1 }],
      creators: {
        items: [creator], pageIndex: query.pageIndex, pageSize: 20, totalCount: 60, totalPages: 3,
        hasPreviousPage: query.pageIndex > 1, hasNextPage: query.pageIndex < 3,
      },
      ...extra,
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
  const tabProps = { filter: { range: { ...common, preset: 'last30' }, groupBy: 'auto' } } as const;
  const render = () => host.render(() => renderTree(
    <CreatorsStatsTab {...tabProps} filters={filters} onFilters={(next) => { filters = next; }} />,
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
  it('hiện ba KPI theo thứ tự, với xu hướng cho các chỉ số có chuỗi thời gian', async () => {
    const render = await mountTab();
    const tree = render();
    const cards = elements(tree).filter((node) => node.type === 'article' && node.props.className?.includes('kpi-card'));
    expect(cards.map((card) => elements(card).find((node) => node.props.className === 'kpi-card-label')).map(textOf))
      .toEqual(['Lượt đọc hợp lệ', 'Truyện đang công khai', 'Quỹ tác giả']);
    expect(cards.map((card) => textOf(card).includes('Toàn hệ thống, không theo bộ lọc tác giả'))).toEqual([false, false, true]);
    expect(textOf(cards[1])).toContain('Tính tại thời điểm xem');
    expect(cards[0].props.className).toContain('kpi-card--hero');
    expect(textOf(cards[0])).toContain('7 nhà sáng tạo · 2 đối tác');
    expect(cards.map((card) => elements(card).some((node) => node.type === 'svg' && node.props.className === 'kpi-sparkline')))
      .toEqual([true, false, false]);
    for (const text of ['Theo cấp', 'Lượt AI đã dùng', 'Cấp dùng thử (tài khoản mới)']) expect(textOf(tree)).not.toContain(text);
    const detail = elements(tree).find((node) => node.props.className?.includes('admin-stats-creators-table'));
    const detailElements = elements(detail);
    const tableIndex = detailElements.findIndex((node) => node.type === 'table');
    const searchIndex = detailElements.findIndex((node) => node.props.type === 'search');
    const paginationIndex = detailElements.findIndex((node) => node.props.className?.includes('admin-stats-pagination'));
    expect(searchIndex).toBeGreaterThan(0);
    expect(paginationIndex).toBeGreaterThan(searchIndex);
    expect(tableIndex).toBeGreaterThan(paginationIndex);
    button(tree, 'Truyện được tạo').onClick!();
    expect(button(render(), 'Truyện được tạo')['aria-pressed']).toBe(true);
    expect(host.creators).toHaveBeenCalledTimes(1);
  });

  it('hiện thu nhập và lượt đọc theo loại tác giả khi backend trả', async () => {
    const render = await mountTab();
    expect(textOf(render())).not.toContain('theo loại tác giả');
    mockCreators({
      parentAuthors: 4,
      earningsByRole: [{ key: 'ContentCreator', label: 'x', value: 8000, share: 0.8 }, { key: 'User', label: 'y', value: 2000, share: 0.2 }],
      validReadsByRole: [{ key: 'ContentCreator', label: 'x', value: 9, share: 0.9 }, { key: 'User', label: 'y', value: 1, share: 0.1 }],
    });
    button(render(), 'Trước').onClick!();
    render();
    await Promise.resolve();
    const text = textOf(render());
    expect(text).toContain('Thu nhập theo loại tác giả');
    expect(text).toContain('Lượt đọc hợp lệ theo loại tác giả');
    expect(text).toContain(`Phụ huynh${money(2000)}`);
    expect(text).toContain('7 nhà sáng tạo · 2 đối tác · 4 phụ huynh');
  });

  it('lọc riêng phụ huynh thì gửi authorRoles, về trang 1 và xoá được bộ lọc', async () => {
    mockCreators();
    const render = () => host.render(() => renderTree(<AdminStatistics />));
    button(render(), 'Tác giả').onClick!();
    render();
    await Promise.resolve();
    button(render(), 'Sau').onClick!();
    render();
    await Promise.resolve();
    const popover = elements(render()).find((node) => node.props.popover === 'auto');
    const parent = elements(popover).find((node) => node.type === 'label' && textOf(node) === 'Phụ huynh');
    elements(parent).find((node) => node.type === 'input')!.props.onChange!({ target: { checked: true, value: '' } });
    render();
    expectQuery({ authorRoles: ['User'], pageIndex: 1 });
    await Promise.resolve();
    const clear = elements(render()).find((node) => node.type === 'button' && /^Xo[áa]/.test(textOf(node)));
    clear!.props.onClick!();
    render();
    expectQuery({ authorRoles: [], pageIndex: 1 });
  });

  it('hiện trạng thái rỗng khi cả ba KPI bằng 0', async () => {
    const render = await mountTab();
    host.creators.mockResolvedValueOnce({
      success: true, data: {
        period: common, previousPeriod: null, groupBy: 'day',
        summary: { validReads: metric(0), publishedStories: metric(0), creatorFund: metric(0), aiCreditsUsed: metric(0) },
        series: [], previousSeries: null, byTier: [], creditsUsedBySource: [], creators: { items: [], pageIndex: 2, pageSize: 20, totalCount: 0, totalPages: 0, hasNextPage: false, hasPreviousPage: false },
      },
    });
    button(render(), 'Trước').onClick!();
    render();
    await Promise.resolve();
    expect(textOf(render())).toContain('Chưa có dữ liệu');
    expect(elements(render()).some((node) => node.props.className?.includes('kpi-card'))).toBe(false);
  });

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
    mockCreators();
    const render = () => host.render(() => renderTree(<AdminStatistics />));
    button(render(), 'Tác giả').onClick!();
    for (let index = 0; index < 2; index++) {
      render();
      await Promise.resolve();
      button(render(), 'Sau').onClick!();
    }
    render();
    await Promise.resolve();
    expectQuery({ pageIndex: 3 });
    host.creators.mockClear();
    const popover = elements(render()).find((node) => node.props.popover === 'auto');
    expect(textOf(popover)).toContain('Cấp');
    expect(textOf(popover)).toContain('Trạng thái');
    expect(elements(popover).some((node) => node.props.type === 'search')).toBe(false);
    const partner = elements(popover).find((node) => node.type === 'label' && textOf(node) === 'Đối tác');
    const checkbox = elements(partner).find((node) => node.type === 'input');
    checkbox!.props.onChange!({ target: { checked: true, value: '' } });
    render();
    expectQuery({ tiers: ['Partner'], pageIndex: 1 });
    expect(host.creators).toHaveBeenCalledTimes(1);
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
      'Tác giả', 'Cấp', 'Truyện tạo trong kỳ', 'Đang công khai', 'Lượt xem', 'Yêu thích', 'Đọc hợp lệ', 'Thu nhập',
    ]);
    expect(nodes.some((node) => node.type === 'button')).toBe(false);
    expect(nodes.some((node) => node.props['aria-sort'])).toBe(false);
    expect(nodes.some((node) => node.props.className === 'pill ok' && textOf(node) === 'Đối tác')).toBe(true);
    expect(textOf(table)).toContain('ech · Đang hoạt động');
  });

  it('hiện thu nhập đã chốt và ước tính ngay trong ô khi có số liệu', async () => {
    const { CreatorStatsTable } = await import('@/app/features/staff/admin-statistics/CreatorStatsTable');
    const table = renderTree(<CreatorStatsTable rows={[{
      ...creator, estimatedEarningsVnd: 250000, closedEarningsVnd: 200000,
      unclosedEstimatedEarningsVnd: 50000,
    }]} />);
    const cells = elements(table).filter((node) => node.type === 'td');

    expect(elements(table).filter((node) => node.type === 'th').map(textOf).at(-1)).toBe('Thu nhập');
    const earningsCell = cells.find((node) => node.props['data-label'] === 'Thu nhập');
    expect(earningsCell?.props.title).toBeUndefined();
    expect(textOf(earningsCell)).toBe(`${money(250000)}Đã chốt ${money(200000)} · Ước tính ${money(50000)}`);
  });

  it('không hiện dòng thu nhập đã chốt khi thiếu số liệu đã chốt hoặc chưa chốt', async () => {
    const { CreatorStatsTable } = await import('@/app/features/staff/admin-statistics/CreatorStatsTable');
    const table = renderTree(<CreatorStatsTable rows={[creator]} />);
    const earningsCell = elements(table).find((node) => node.type === 'td' && node.props['data-label'] === 'Thu nhập');

    expect(textOf(earningsCell)).not.toContain('Đã chốt');
  });

  it('hiện Trang 1 / 1 và vô hiệu hóa nút Sau khi không có nhà sáng tạo', async () => {
    host.creators.mockResolvedValue({
      success: true,
      data: {
        period: common, previousPeriod: null, groupBy: 'day', summary: {}, series: [], previousSeries: null, byTier: [], creditsUsedBySource: [],
        creators: {
          items: [], totalCount: 0, totalPages: 0, pageIndex: 1, pageSize: 20,
          hasPreviousPage: false, hasNextPage: false,
        },
      } satisfies CreatorsData,
    });
    const render = () => host.render(() => renderTree(<AdminStatistics />));
    button(render(), 'Tác giả').onClick!();
    render();
    await Promise.resolve();

    const tree = render();
    expect(elements(tree).filter((node) => node.type === 'span').map(textOf)).toContain('Trang 1 / 1');
    expect(button(tree, 'Sau').disabled).toBe(true);
  });

  it('đổi kỳ chung khi đang ở trang 3 thì tải trang 1 theo kỳ mới', async () => {
    mockCreators();
    const render = () => host.render(() => renderTree(<AdminStatistics />));
    button(render(), 'Tác giả').onClick!();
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

it('thanh công cụ của bảng tác giả cao theo nội dung để phân trang không đè lên bảng khi xuống dòng', () => {
  const css = readFileSync(new URL('../../../app/styles/features/staff/admin-statistics/AdminStatistics.css', import.meta.url), 'utf8');
  const rule = /\.pane-tools\.admin-stats-table-tools\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
  expect(rule).toMatch(/(^|[\s;])height:\s*auto/);
  expect(rule).toMatch(/min-height:\s*42px/);
});

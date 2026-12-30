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
vi.mock('@/app/features/staff/admin-statistics/FinanceFacts', () => ({ AccountFactsBlock: () => null, AiCreditFactsBlock: () => null }));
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
  'aria-label'?: string;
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
    creatorFund: metric(12000), platformProfit: metric(87000), paidTransactions: metric(3), pendingTransactions: metric(3),
  },
  previousSeries: null,
  series: [{ bucketStart: '2026-11-01', bucketEnd: '2026-11-01', values: { revenue: 99000, paidTransactions: 3, creatorFund: 12000, platformProfit: 87000 } }],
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
  it('hiện sáu KPI theo thứ tự, doanh thu có số giao dịch đã thanh toán', async () => {
    const tree = await loadFixture();
    const cards = tree.filter((node) => node.type === 'article' && node.props.className?.includes('kpi-card'));
    expect(cards.map((card) => elements(card).find((node) => node.props.className === 'kpi-card-label')).map(textOf))
      .toEqual(['Doanh thu', 'Quỹ tác giả', 'Lợi nhuận nền tảng', 'Phụ huynh trả phí', 'Giá trị TB / giao dịch', 'Tỉ lệ mua lại']);
    expect(cards[0].props.className).toContain('kpi-card--hero');
    expect(textOf(cards[0])).toContain('▲');
    expect(tree.some((node) => node.props.className === 'rev-donut-card')).toBe(false);
    const content = textOf(tree[0]);
    for (const label of ['99.000 đ', '87.000 đ', '12.000 đ', 'từ 3 giao dịch đã thanh toán']) {
      expect(content).toContain(label);
    }
    expect(content).toContain('Phần trích từ các gói của phụ huynh, chia theo ngày dùng. Ngày đã chốt lấy đúng quỹ lúc chốt.');
    expect(tree.some((node) => node.type === 'h3' && textOf(node) === 'Theo gói')).toBe(false);
    expect(tree.some((node) => node.type === 'h3' && textOf(node) === 'Theo loại gói')).toBe(false);
    expect(content).toContain('Doanh thu trừ quỹ tác giả, chưa trừ chi phí vận hành.');
    expect(content).not.toContain('Giao dịch chờ thanh toán');
    expect(button(tree, 'Doanh thu & giao dịch')['aria-pressed']).toBe(true);
    expect(button(tree, 'Lợi nhuận nền tảng')['aria-pressed']).toBe(false);
    expect(() => button(tree, 'Giao dịch đã thanh toán')).toThrow();
    expect(host.revenue).toHaveBeenCalledTimes(1);
  });

  it('biểu đồ chiếm trọn hàng, không để khung bên trống', async () => {
    const tree = await loadFixture();
    expect(tree.some((node) => node.props.className?.includes('admin-stats-side'))).toBe(false);
    expect(tree.find((node) => node.props.className?.includes('admin-stats-series'))!.props.className).toContain('admin-stats-full');
  });

  it('hiện lợi nhuận âm với dấu trừ và lớp màu đỏ', async () => {
    const tree = await loadFixture({
      ...fixture,
      summary: { ...fixture.summary, platformProfit: metric(-15000) },
    });
    const card = tree.find((node) => node.type === 'article' && textOf(node).includes('Lợi nhuận nền tảng'))!;
    expect(textOf(card)).toContain('-15.000 đ');
    expect(card.props['aria-label']).toContain('-15.000 đồng');
    expect(card.props.className).toContain('kpi-card--negative');
  });

  it('lợi nhuận âm có câu giải thích, lợi nhuận dương thì không', async () => {
    const reason = 'Âm vì quỹ của các gói bán từ trước vẫn chia theo ngày dùng, còn doanh thu chỉ tính vào ngày trả tiền.';
    expect(textOf((await loadFixture())[0])).not.toContain(reason);
    host.reset();
    const tree = await loadFixture({ ...fixture, summary: { ...fixture.summary, platformProfit: metric(-15000) } });
    expect(textOf(tree[0])).toContain(reason);
  });

  it('kỳ không có người mua thì giá trị TB và tỉ lệ mua lại là gạch ngang', async () => {
    const tree = await loadFixture({ ...fixture, summary: { ...fixture.summary, revenue: metric(0), buyingParents: metric(0),
      averageOrderValue: metric(0), repeatRate: metric(0), repeatBuyingParents: metric(0), paidTransactions: metric(0) } });
    const labels = tree.filter((node) => node.type === 'article').map((node) => node.props['aria-label']);
    expect(labels).toContain('Giá trị TB / giao dịch chưa có dữ liệu');
    expect(labels).toContain('Tỉ lệ mua lại chưa có dữ liệu');
    expect(textOf(tree[0])).toContain('chưa có phụ huynh mua gói');
    expect(textOf(tree[0])).not.toContain('0 trên 0');
  });

  it('không tô đỏ lợi nhuận dương', async () => {
    const tree = await loadFixture();
    const card = tree.find((node) => node.type === 'article' && textOf(node).includes('Lợi nhuận nền tảng'))!;
    expect(card.props.className).not.toContain('kpi-card--negative');
  });

  it('không lặp quỹ nhà sáng tạo trong khối riêng', async () => {
    const tree = await loadFixture();
    expect(tree.some((node) => node.props.className?.includes('admin-stats-fund'))).toBe(false);
  });

  it('đặt Gói và Loại gói trong popover Lọc', async () => {
    const tree = await loadFixture();
    const popover = tree.find((node) => node.props.popover === 'auto');
    expect(textOf(popover)).toContain('Gói');
    expect(textOf(popover)).toContain('Loại gói');
    expect(textOf(popover)).not.toMatch(/Trạng thái|Xác nhận/);
    button(tree, 'Lọc');
  });

  it('hiện trạng thái rỗng khi mọi chỉ số doanh thu đều bằng 0', async () => {
    const tree = await loadFixture({
      ...fixture,
      summary: { revenue: metric(0), buyingParents: metric(0), averageOrderValue: metric(0), repeatRate: metric(0), creatorFund: metric(0), platformProfit: metric(0) },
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

  it('vẫn hiện chi trả khi mọi chỉ số bằng 0 nhưng còn nợ tác giả', async () => {
    const tree = await loadFixture({
      ...fixture,
      summary: { revenue: metric(0), buyingParents: metric(0), averageOrderValue: metric(0), repeatRate: metric(0), creatorFund: metric(0), platformProfit: metric(0) },
      creatorPayouts: {
        closedEarningsVnd: 0, closedFundVnd: 0, retainedFundVnd: 0, paidOutVnd: 0, payoutCount: 0, creatorsPaid: 0,
        outstandingBalanceVnd: 80000, creatorsWithBalance: 1,
      },
    });
    expect(textOf(tree[0])).toContain('Số dư còn nợ80.000 đ');
    expect(textOf(tree[0])).not.toContain('Chưa có dữ liệu trong kỳ này');
  });

  it('khối tình trạng và chi trả toàn số 0 thì vẫn là trạng thái trống', async () => {
    const tree = await loadFixture({
      ...fixture,
      summary: { revenue: metric(0), buyingParents: metric(0), averageOrderValue: metric(0), repeatRate: metric(0), creatorFund: metric(0), platformProfit: metric(0) },
      transactionHealth: {
        paid: 0, pending: 0, expired: 0, mismatchAmount: 0, mismatchAmountVnd: 0,
        manuallyMarkedPaid: 0, manuallyMarkedPaidVnd: 0, paymentSuccessRate: null,
      },
    });
    expect(textOf(tree[0])).toContain('Chưa có dữ liệu trong kỳ này');
  });

  it('thẻ tỉ lệ mua lại ghi số phụ huynh mua từ 2 lần', async () => {
    const tree = await loadFixture({
      ...fixture,
      summary: { ...fixture.summary, buyingParents: metric(11), repeatBuyingParents: metric(6) },
    });
    expect(textOf(tree[0])).toContain('6 trên 11 phụ huynh đã mua từ 2 lần');
  });

  it('khi lọc gói thì không nói quỹ lấy theo lúc chốt', async () => {
    await loadFixture();
    selectFilterOption('Gói Đọc');
    const content = textOf(render()[0]);
    expect(content).toContain('Phần trích từ các gói của phụ huynh, chia theo ngày dùng.');
    expect(content).not.toContain('Ngày đã chốt lấy đúng quỹ lúc chốt.');
  });

  it('bảng theo gói đứng trước tình trạng giao dịch và nói rõ quỹ là ước tính', async () => {
    const tree = await loadFixture({
      ...fixture,
      planDetails: [{ planId: 1, planName: 'Gói Đọc', planType: 'Reading', paidTransactions: 2, revenueVnd: 100000, creatorFundVnd: 30000, profitVnd: 70000, marginPercent: 70 }],
      transactionHealth: {
        paid: 2, pending: 0, expired: 0, mismatchAmount: 0, mismatchAmountVnd: 0,
        manuallyMarkedPaid: 0, manuallyMarkedPaidVnd: 0, paymentSuccessRate: 100,
      },
    });
    const text = textOf(tree[0]);
    expect(text.indexOf('Chi tiết theo gói')).toBeLessThan(text.indexOf('Tình trạng giao dịch'));
    expect(text).toContain('Quỹ trích của từng gói là số ước tính, không gồm quỹ chưa phân phối. Tổng có thể khác thẻ Quỹ tác giả và Lợi nhuận.');
  });

  it('hiện bảng chi tiết theo gói với đủ cột, số âm, tỉ suất rỗng và trạng thái không có dòng', async () => {
    const tree = await loadFixture({
      ...fixture,
      planDetails: [
        { planId: 1, planName: 'Gói Đọc', planType: 'Reading', paidTransactions: 2, revenueVnd: 100000, creatorFundVnd: 120000, profitVnd: -20000, marginPercent: -20 },
        { planId: 2, planName: 'Gói Add-on', planType: 'Addon', paidTransactions: 1, revenueVnd: 0, creatorFundVnd: 0, profitVnd: 0, marginPercent: null },
      ],
    });
    const section = tree.find((node) => node.type === 'section' && node.props.className?.includes('admin-revenue-plans'))!;
    const table = elements(section).find((node) => node.type === 'table')!;
    expect(textOf(section)).toContain('Chi tiết theo gói');
    expect(textOf(table)).toContain('GóiLoại góiGiao dịchDoanh thuQuỹ tríchLợi nhuậnTỉ suất');
    expect(textOf(table)).toContain('Gói Đọc');
    expect(textOf(table)).toContain('-20.000 đ');
    expect(elements(table).some((node) => node.type === 'td' && node.props.className?.includes('admin-stats-negative'))).toBe(true);
    expect(textOf(table)).toContain('—');
  });

  it('hiện trạng thái rỗng khi bảng chi tiết theo gói không có dòng', async () => {
    const emptyTree = await loadFixture({ ...fixture, planDetails: [] });
    expect(textOf(emptyTree[0])).toContain('Không có giao dịch trong kỳ.');
  });

  it('hiện đủ sáu chỉ số tình trạng giao dịch kèm số tiền', async () => {
    const tree = await loadFixture({
      ...fixture,
      transactionHealth: {
        paid: 8, pending: 3, expired: 2, mismatchAmount: 1, mismatchAmountVnd: 45000,
        manuallyMarkedPaid: 2, manuallyMarkedPaidVnd: 60000, paymentSuccessRate: 72.7,
      },
    });
    const text = textOf(tree[0]);
    for (const value of ['Tình trạng giao dịch', 'Đã thanh toán', 'Chờ thanh toán', 'Hết hạn', 'Sai số tiền', '45.000 đ', 'Admin xác nhận tay', '60.000 đ', 'Tỉ lệ thanh toán thành công', '72,7%']) {
      expect(text).toContain(value);
    }
  });

  it('hiện bốn chỉ số chi trả và ghi chú không áp dụng bộ lọc gói', async () => {
    const tree = await loadFixture({
      ...fixture,
      creatorPayouts: {
        closedEarningsVnd: 250000, closedFundVnd: 300000, retainedFundVnd: 50000,
        paidOutVnd: 120000, payoutCount: 3, creatorsPaid: 2,
        outstandingBalanceVnd: 80000, creatorsWithBalance: 4,
      },
    });
    const text = textOf(tree[0]);
    for (const value of ['Chi trả tác giả', 'Thu nhập đã chốt', 'Quỹ chưa phân phối', 'Đã chi', 'Số dư còn nợ', '3 lần cho 2 tác giả', '4 tác giả', 'Không áp dụng bộ lọc gói.']) {
      expect(text).toContain(value);
    }
  });

  it('ghi rõ số phụ huynh trong khối chi trả khi có', async () => {
    const payouts = {
      closedEarningsVnd: 0, closedFundVnd: 0, retainedFundVnd: 0, paidOutVnd: 120000, payoutCount: 3, creatorsPaid: 2,
      outstandingBalanceVnd: 80000, creatorsWithBalance: 4,
    };
    const some = textOf((await loadFixture({ ...fixture, creatorPayouts: { ...payouts, parentsPaid: 1, parentsWithBalance: 3 } }))[0]);
    expect(some).toContain('3 lần cho 2 tác giả (1 phụ huynh)');
    expect(some).toContain('4 tác giả (3 phụ huynh)');
  });

  it('hiện dòng phụ lợi nhuận có quỹ chưa phân phối', async () => {
    const undistributed = await loadFixture({
      ...fixture,
      summary: { ...fixture.summary, undistributedFund: metric(60000) },
    });
    expect(textOf(undistributed[0])).toContain('Doanh thu trừ quỹ tác giả, đã cộng lại 60.000 đ quỹ chưa phân phối. Chưa trừ chi phí vận hành.');

  });

  it('hiện dòng phụ lợi nhuận khi có bộ lọc gói', async () => {
    await loadFixture({ ...fixture, summary: { ...fixture.summary, undistributedFund: metric(0) } });
    selectFilterOption('Gói Đọc');
    const filtered = render();
    expect(textOf(filtered[0])).toContain('Doanh thu trừ quỹ tác giả của các gói đang lọc. Chưa trừ chi phí vận hành.');
  });

  it('giữ dòng phụ lợi nhuận hiện có khi không có quỹ chưa phân phối hoặc bộ lọc', async () => {
    const unchanged = await loadFixture();
    expect(textOf(unchanged[0])).toContain('Doanh thu trừ quỹ tác giả, chưa trừ chi phí vận hành.');
  });

  it('không hiện khối mới khi dữ liệu backend thiếu cả ba trường', async () => {
    const tree = await loadFixture();
    const text = textOf(tree[0]);
    expect(text).not.toContain('Chi tiết theo gói');
    expect(text).not.toContain('Tình trạng giao dịch');
    expect(text).not.toContain('Chi trả tác giả');
  });
});

describe('thẻ dễ hiểu nhầm', () => {
  const cardText = (tree: ReturnType<typeof render>, label: string) =>
    textOf(tree.find((node) => node.type === 'article' && textOf(node).startsWith(label)));
  const plan = (planType: string, paidTransactions: number) => ({
    planId: paidTransactions, planName: planType, planType, paidTransactions, revenueVnd: 1, creatorFundVnd: 0, profitVnd: 1, marginPercent: 100,
  });

  it('phụ huynh trả phí nói rõ không gồm giao dịch của nhà sáng tạo', async () => {
    const tree = await loadFixture({ ...fixture, planDetails: [plan('CreatorPack', 8), plan('Reading', 6)] });
    expect(cardText(tree, 'Phụ huynh trả phí')).toContain('không gồm 8 giao dịch của nhà sáng tạo');
  });

  it('không có giao dịch của nhà sáng tạo thì không ghi gì thêm', async () => {
    const tree = await loadFixture({ ...fixture, planDetails: [plan('Reading', 6)] });
    expect(cardText(tree, 'Phụ huynh trả phí')).not.toContain('nhà sáng tạo');
  });

  it.each([[5, '75,0 điểm'], [0, 'Mới']])('tỉ lệ mua lại từ 0%% khi kỳ trước có %i phụ huynh hiện "%s"', async (previousBuyers, text) => {
    const tree = await loadFixture({ ...fixture, summary: { ...fixture.summary,
      buyingParents: { value: 4, previous: previousBuyers, changePercent: null },
      repeatRate: { value: 75, previous: 0, changePercent: null } } });
    expect(cardText(tree, 'Tỉ lệ mua lại')).toContain(text);
  });

  it.each([[4, 'lệch 4 đ do số lẻ khi chia quỹ'], [707400, 'đã cộng lại 707.400 đ quỹ chưa phân phối']])('quỹ chưa phân phối %i đ', async (value, text) => {
    const tree = await loadFixture({ ...fixture, summary: { ...fixture.summary, undistributedFund: metric(value) } });
    expect(cardText(tree, 'Lợi nhuận nền tảng')).toContain(text);
  });
});

it('biểu đồ lợi nhuận cộng dồn tới đúng số trên thẻ', async () => {
  const tree = await loadFixture({ ...fixture, summary: { ...fixture.summary, platformProfit: metric(87004) } });
  button(tree, 'Lợi nhuận nền tảng').onClick!();
  const text = textOf(render()[0]);
  expect(text).toContain('Lợi nhuận nền tảng cộng dồn từ đầu kỳ');
  expect(text).toContain('+87.000 đ (doanh thu 99.000 đ, trừ quỹ tác giả 12.000 đ) · 3 giao dịch · cộng dồn 87.004 đ');
});

describe('giao dịch trong kỳ', () => {
  const list = (length: number, payersVisible = true) => ({
    totalCount: length,
    payersVisible,
    items: Array.from({ length }, (_, i) => ({
      id: i + 1, paidAt: `2026-11-${String(28 - i).padStart(2, '0')}T20:00:00Z`, planName: 'Gói Đọc', planType: 'Reading',
      amountVnd: 49000, payerName: payersVisible ? `Người mua ${i + 1}` : null,
    })),
  });
  const planDetails = [
    { planId: 1, planName: 'Gói Đọc', planType: 'Reading', paidTransactions: 8, revenueVnd: 392000, creatorFundVnd: 0, profitVnd: 392000, marginPercent: 100 },
    { planId: 2, planName: 'Gói cũ', planType: 'Legacy', paidTransactions: 0, revenueVnd: 0, creatorFundVnd: 500, profitVnd: -500, marginPercent: null },
  ];
  const breakdown = (tree: ReturnType<typeof render>) =>
    textOf(tree.find((node) => node.props.className === 'admin-revenue-breakdown'));

  it('hiện 6 giao dịch mới nhất, bấm nút thì hiện đủ', async () => {
    const tree = await loadFixture({ ...fixture, planDetails, transactions: list(8) });
    expect(breakdown(tree)).toContain('28/11/2026Người mua 1Gói Đọc49.000 đ');
    expect(breakdown(tree)).not.toContain('Người mua 7');
    button(tree, 'Xem thêm 2 giao dịch').onClick!();
    const expanded = render();
    expect(breakdown(expanded)).toContain('Người mua 8');
    button(expanded, 'Thu gọn');
  });

  it('thanh theo gói chỉ gồm gói có bán trong kỳ', async () => {
    const text = breakdown(await loadFixture({ ...fixture, planDetails, transactions: list(1) }));
    expect(text).toContain('Gói Đọc · 8 giao dịch392.000 đ');
    expect(text).not.toContain('Gói cũ');
  });

  it('không có quyền xem người mua thì bỏ cả cột', async () => {
    expect(breakdown(await loadFixture({ ...fixture, planDetails, transactions: list(2, false) }))).not.toContain('Người mua');
  });

  it('backend cũ chưa trả danh sách thì ẩn khối này', async () => {
    const tree = await loadFixture({ ...fixture, planDetails });
    expect(textOf(tree[0])).not.toContain('Giao dịch trong kỳ');
  });

  it('xem lợi nhuận thì không lặp khối doanh thu', async () => {
    const tree = await loadFixture({ ...fixture, planDetails, transactions: list(2) });
    button(tree, 'Lợi nhuận nền tảng').onClick!();
    expect(textOf(render()[0])).not.toContain('Giao dịch trong kỳ');
  });
});

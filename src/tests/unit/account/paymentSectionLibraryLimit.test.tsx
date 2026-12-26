import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MyQuotaDto, PaymentTransactionDto, SubscriptionPlanDto } from '@/app/types/backendContracts';

// Mock host to execute React state and effects synchronously in Node
const host = vi.hoisted(() => {
  type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
  const slots: Slot[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];

  return {
    creatorQuota: vi.fn(),
    myQuota: vi.fn(),
    plans: vi.fn(),
    myTransactions: vi.fn(),
    create: vi.fn(),
    confirmDialog: vi.fn(async () => true),
    showToast: vi.fn(),
    reducedMotion: false,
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
    useEffect(effect: () => void | (() => void), deps: readonly unknown[]) {
      const index = cursor++;
      const previous = slots[index];
      if (!previous?.deps || deps.some((value, i) => !Object.is(value, previous.deps?.[i]))) {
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

vi.mock('@/app/features/staff/staffAccess', () => ({ useAccessLookup: () => () => ({ state: 'Allowed', reason: null }) }));
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useState: host.useState,
  useRef: host.useRef,
  useEffect: host.useEffect,
  useCallback: host.useCallback,
}));

vi.mock('@/app/services/paymentService', () => ({
  paymentService: {
    creatorQuota: host.creatorQuota,
    myQuota: host.myQuota,
    plans: host.plans,
    myTransactions: host.myTransactions,
    create: host.create,
  },
}));

vi.mock('@/app/services/notificationRealtime', () => ({ subscribeNotifications: () => () => {} }));

vi.mock('@/app/lib/confirm', () => ({
  confirmDialog: host.confirmDialog,
}));

vi.mock('@/app/lib/toast', () => ({
  showToast: host.showToast,
}));

vi.mock('@/app/lib/motion', () => ({
  useGrowBars: () => ({ current: null }),
  usePop: () => ({ current: null }),
  prefersReducedMotion: () => host.reducedMotion,
}));

// PlanArt dùng Frog (có hook riêng) nên chỉ kiểm loại hình ở đây; hình thật kiểm trong planArt.test.
vi.mock('@/app/features/account/PlanArt', () => ({ default: ({ kind }: { kind: string }) => `[hình ${kind}]` }));

import AddOnCard from '@/app/features/account/AddOnCard';
import PaymentSection from '@/app/features/account/PaymentSection';

function allText(tree: ReactNode): string {
  if (typeof tree === 'string' || typeof tree === 'number') return String(tree);
  if (!tree || typeof tree !== 'object') return '';
  if (Array.isArray(tree)) return tree.map(allText).join('');
  if (isValidElement<Record<string, unknown>>(tree)) {
    if (typeof tree.type === 'function') {
      const rendered = (tree.type as (props: unknown) => ReactNode)(tree.props);
      return allText(rendered);
    }
    return allText(tree.props.children as ReactNode);
  }
  return '';
}

function findRenewButton(tree: ReactNode, label = 'Gia hạn'): (() => void) | undefined {
  if (Array.isArray(tree)) {
    for (const child of tree) {
      const button = findRenewButton(child, label);
      if (button) return button;
    }
  }
  if (isValidElement<{ children?: ReactNode; onClick?: () => void }>(tree)) {
    if (tree.type === 'button' && allText(tree.props.children) === label) {
      return tree.props.onClick;
    }
    if (typeof tree.type === 'function') return findRenewButton((tree.type as (props: unknown) => ReactNode)(tree.props), label);
    return findRenewButton(tree.props.children, label);
  }
}

/** Component con đầu tiên có tên `name` trong cây chưa vẽ. */
function byName<P>(tree: ReactNode, name: string): ReactElement<P> | undefined {
  if (Array.isArray(tree)) return tree.map((child) => byName<P>(child, name)).find(Boolean);
  if (!isValidElement<{ children?: ReactNode }>(tree)) return undefined;
  return typeof tree.type === 'function' && tree.type.name === name ? tree as unknown as ReactElement<P> : byName<P>(tree.props.children, name);
}

type ConfirmProps = { onClose: () => void };
/** Hộp xác nhận mua gói đang mở, sau khi vẽ lại trang. */
function confirmBox() {
  host.begin();
  return byName<ConfirmProps>(PaymentSection({}), 'PlanConfirm');
}
/** Bấm nút mua `label` trên trang, trả về hộp xác nhận vừa mở. */
function openConfirm(tree: ReactNode, label: string) {
  const buy = findRenewButton(tree, label);
  if (!buy) throw new Error(`Không thấy nút ${label}`);
  buy();
  const box = confirmBox();
  if (!box) throw new Error('Chưa mở hộp xác nhận');
  expect(host.confirmDialog).not.toHaveBeenCalled();
  expect(host.create).not.toHaveBeenCalled();
  return box;
}

/** Mọi phần tử có thẻ HTML `type`, kể cả phần nằm trong component con. */
function elements(tree: ReactNode, type: string): ReactElement<{ children?: ReactNode; className?: string; disabled?: boolean }>[] {
  if (Array.isArray(tree)) return tree.flatMap((child) => elements(child, type));
  if (!isValidElement<{ children?: ReactNode; className?: string; disabled?: boolean }>(tree)) return [];
  if (typeof tree.type === 'function') return elements((tree.type as (props: unknown) => ReactNode)(tree.props), type);
  return [...(tree.type === type ? [tree] : []), ...elements(tree.props.children, type)];
}

const benefits: NonNullable<MyQuotaDto['benefits']> = {
  weeklyNewLibraryStories: 24,
  newLibraryStoriesPeriod: 'Cycle',
  newLibraryStoriesPeriodStart: '2026-11-15T17:30:00Z',
  newLibraryStoriesResetsAt: '2026-12-15T17:30:00Z',
};

const baseQuota: MyQuotaDto = {
  plan: null,
  nextPlan: null,
  totalRemaining: 5,
  cycleCredits: 5,
  addOnCredits: 0,
  trialCredits: 0,
  otherCredits: 0,
};

const creativePlan: SubscriptionPlanDto = {
  id: 1,
  name: 'Gói Sáng tạo',
  planType: 'Creative',
  priceVnd: 100000,
  aiCredits: 30,
  audience: 'Parent',
  isPurchasable: true,
  lockedReason: null,
};

const readingPlan: SubscriptionPlanDto = {
  ...creativePlan,
  id: 2,
  name: 'Gói Đọc',
  planType: 'Reading',
  aiCredits: 0,
};

const planBenefits = {
  maxChildProfiles: 3,
  weeklyNewLibraryStories: 24,
  canCopyRoadmapTemplates: true,
  readAloudPerMonth: null,
  writingAssistPerDay: 0,
};

async function renderQuota(quota: MyQuotaDto) {
  host.myQuota.mockResolvedValue({ success: true, data: quota });
  host.begin();
  PaymentSection({});
  host.commit();
  await Promise.resolve();
  await Promise.resolve();
  host.begin();
  const tree = PaymentSection({});
  host.commit();
  return tree;
}

describe('PaymentSection library limit', () => {
  beforeEach(() => {
    host.plans.mockResolvedValue({ success: true, data: [creativePlan] });
    host.myTransactions.mockResolvedValue({ success: true, data: { items: [] } });
  });

  afterEach(() => {
    host.reset();
    vi.clearAllMocks();
  });

  it.each([
    {
      used: 24,
      nextPlan: null,
      confirm: 'Bắt đầu ngay khi thanh toán xongBạn đã dùng hết lượt đọc thư viện',
    },
    {
      used: 10,
      nextPlan: null,
      confirm: 'Bắt đầu từ 15/12/2026Lượt hiện tại giữ nguyên đến ngày đó. Hết lượt đọc sớm hơn thì chu kỳ mới bắt đầu ngay.',
    },
    {
      used: 24,
      nextPlan: {
        planType: 'Reading',
        planName: 'Gói Đọc',
        startAt: '2026-12-15T12:00:00Z',
        endAt: '2027-01-15T12:00:00Z',
      },
      confirm: 'Bắt đầu từ 15/1/2027Lượt hiện tại giữ nguyên đến ngày đó. Hết lượt đọc sớm hơn thì chu kỳ mới bắt đầu ngay.',
    },
  ] as const)('confirms Reading renewal with $used/24 used and nextPlan $nextPlan', async ({ used, nextPlan, confirm }) => {
    host.plans.mockResolvedValue({ success: true, data: [readingPlan] });
    const tree = await renderQuota({
      ...baseQuota,
      plan: {
        planType: 'Reading',
        planName: 'Gói Đọc',
        startAt: benefits.newLibraryStoriesPeriodStart,
        endAt: '2026-12-15T12:00:00Z',
      },
      nextPlan,
      benefits,
      newLibraryStoriesUsed: used,
    });

    const text = allText(openConfirm(tree, 'Gia hạn'));
    expect(text).toContain('Gia hạnGói Đọc100.000 đ');
    expect(text).toContain(confirm);
  });

  it('confirms unlimited Creative renewal without the early-start message', async () => {
    const endAt = '2026-12-15T12:00:00Z';
    const tree = await renderQuota({
      ...baseQuota,
      plan: {
        planType: 'Creative',
        planName: creativePlan.name,
        startAt: benefits.newLibraryStoriesPeriodStart,
        endAt,
      },
      benefits: { ...benefits, weeklyNewLibraryStories: null },
      newLibraryStoriesUsed: 24,
    });

    const end = new Date(endAt).toLocaleDateString('vi-VN');
    const text = allText(openConfirm(tree, 'Gia hạn'));
    expect(text).toContain(`Bắt đầu từ ${end}Lượt hiện tại giữ nguyên đến ngày đó.`);
    expect(text).not.toContain('sớm hơn');
  });

  /** Bấm nút mua của `plan` khi đang dùng gói `current`, trả về câu xác nhận. */
  async function confirmText(
    plan: SubscriptionPlanDto, newLimit: number | null, current: 'Reading' | 'Creative',
    currentBenefits: Partial<typeof benefits>, label: string,
  ): Promise<string> {
    host.plans.mockResolvedValue({ success: true, data: [{ ...plan, benefits: { ...planBenefits, weeklyNewLibraryStories: newLimit } }] });
    const tree = await renderQuota({
      ...baseQuota,
      plan: { planType: current, planName: 'Gói hiện tại', startAt: benefits.newLibraryStoriesPeriodStart, endAt: '2026-12-15T12:00:00Z' },
      benefits: { ...benefits, libraryLimitRule: 'Opens', ...currentBenefits },
      newLibraryStoriesUsed: 1,
    });
    return allText(openConfirm(tree, label));
  }

  it.each([
    ['gia hạn khi đang không giới hạn', creativePlan, 100, 'Creative', { weeklyNewLibraryStories: null }, 'Gia hạn', 'Chu kỳ mới có 100 lượt đọc thư viện, thay vì không giới hạn như hiện tại.'],
    ['gia hạn khi hạn mức giảm', creativePlan, 100, 'Creative', { weeklyNewLibraryStories: 150 }, 'Gia hạn', 'Chu kỳ mới có 100 lượt đọc thư viện, thay vì 150 lượt như hiện tại.'],
    ['chuyển sang gói ít lượt hơn', readingPlan, 60, 'Creative', { weeklyNewLibraryStories: null }, 'Chuyển gói', 'Chu kỳ mới có 60 lượt đọc thư viện, thay vì không giới hạn như hiện tại.'],
    ['nâng cấp mà mất quyền không giới hạn', creativePlan, 100, 'Reading', { weeklyNewLibraryStories: null }, 'Nâng cấp', 'Chu kỳ mới có 100 lượt đọc thư viện, thay vì không giới hạn như hiện tại.'],
  ] as const)('báo lượt đọc giảm: %s', async (_, plan, newLimit, current, currentBenefits, label, expected) => {
    expect(await confirmText(plan, newLimit, current, currentBenefits, label)).toContain(expected);
  });

  it.each([
    ['hạn mức bằng nhau', 100, { weeklyNewLibraryStories: 100 }],
    ['hạn mức tăng', 100, { weeklyNewLibraryStories: 60 }],
    ['gói mới không giới hạn', null, { weeklyNewLibraryStories: 60 }],
    ['phần chênh chỉ do Gói bổ sung', 100, { weeklyNewLibraryStories: 120, addOnLibraryStories: 20 }],
    ['cách tính cũ đếm truyện mới, không so được', 60, { weeklyNewLibraryStories: 100, libraryLimitRule: 'NewStories' as const }],
  ] as const)('không báo giảm khi %s', async (_, newLimit, currentBenefits) => {
    expect(await confirmText(creativePlan, newLimit, 'Creative', currentBenefits, 'Gia hạn')).not.toContain('thay vì');
  });

  it.each([
    ['ghi đủ các phần', { weeklyNewLibraryStories: 60, writingAssistPerDay: 5 }, readingPlan,
      ['60 lần đọc mỗi tháng cho cả nhà', 'Mỗi lần bắt đầu đọc một truyện tính 1 lần', '5 lượt trợ lý viết mỗi ngày', 'Lộ trình đọc mẫu cho bé'], ['truyện AI']],
    ['bỏ phần gói không có', { weeklyNewLibraryStories: 60, canCopyRoadmapTemplates: false }, readingPlan,
      ['60 lần đọc mỗi tháng cho cả nhà'], ['trợ lý viết', 'Lộ trình', 'truyện AI']],
    ['không giới hạn lượt đọc, có lượt AI', { weeklyNewLibraryStories: null, writingAssistPerDay: 20 }, creativePlan,
      ['Đọc không giới hạn', '30 truyện AI mỗi tháng', 'Lượt chưa dùng không chuyển sang tháng sau', '20 lượt trợ lý viết mỗi ngày'], ['tính 1 lần']],
  ] as const)('hộp xác nhận %s', async (_, extra, plan, shown, hidden) => {
    host.plans.mockResolvedValue({ success: true, data: [{ ...plan, benefits: { ...planBenefits, ...extra } }] });
    const text = allText(openConfirm(await renderQuota(baseQuota), 'Đăng ký'));
    expect(text).toContain(`Đăng ký${plan.name}100.000 đ / tháng`);
    expect(text).toContain('Dùng ngay khi thanh toán xongKhông tự gia hạn, không tự trừ tiền');
    for (const part of shown) expect(text).toContain(part);
    for (const part of hidden) expect(text).not.toContain(part);
  });

  it.each([
    { name: 'reads usage in cycle', period: 'Cycle', used: 12, limit: 60 },
    { name: 'reads usage in week for free', period: 'Week', used: 3, limit: 7 },
  ] as const)('shows $name', async ({ period, used, limit }) => {
    const readBenefits = {
      ...benefits, libraryLimitRule: 'Reads' as const, weeklyNewLibraryStories: limit, newLibraryStoriesPeriod: period,
    };
    const text = allText(await renderQuota({ ...baseQuota, benefits: readBenefits, newLibraryStoriesUsed: used }));
    expect(text).toContain(`Đã đọc ${used}/${limit} lầnLàm mới ngày 16/12/2026`);
  });

  it('shows reads exhausted hint', async () => {
    const readBenefits = { ...benefits, libraryLimitRule: 'Reads' as const, weeklyNewLibraryStories: 60 };
    const text = allText(await renderQuota({
      ...baseQuota,
      plan: {
        planType: 'Reading',
        planName: 'Gói Đọc',
        startAt: benefits.newLibraryStoriesPeriodStart,
        endAt: benefits.newLibraryStoriesResetsAt,
      },
      benefits: readBenefits,
      newLibraryStoriesUsed: 60,
    }));
    expect(text).toContain('Đã dùng hết lượt đọc thư viện. Đọc lại truyện cũ cũng tính lượt.');
    expect(text).toContain('Bạn có thể chọn Nâng cấp ở Gói Sáng tạo bên dưới.');
  });

  it('shows unlimited reads', async () => {
    host.plans.mockResolvedValue({ success: true, data: [] }); // thẻ gói cũng có câu này
    const readBenefits = { ...benefits, libraryLimitRule: 'Reads' as const, weeklyNewLibraryStories: null };
    const text = allText(await renderQuota({ ...baseQuota, benefits: readBenefits, newLibraryStoriesUsed: 12 }));
    expect(text).toContain('Không giới hạn');
    expect(text).not.toContain('Đã dùng hết lượt đọc thư viện.');
  });

  it.each([
    ['Opens', 'Đã dùng hết lượt đọc thư viện. Mỗi lần bắt đầu đọc một truyện tính 1 lượt; đọc tiếp truyện đang dở không tính.'],
    ['Reads', 'Đã dùng hết lượt đọc thư viện. Đọc lại truyện cũ cũng tính lượt.'],
  ] as const)('shows the exhausted hint for %s', async (libraryLimitRule, hint) => {
    const text = allText(await renderQuota({
      ...baseQuota,
      benefits: { ...benefits, libraryLimitRule },
      newLibraryStoriesUsed: 24,
    }));

    expect(text).toContain(hint);
    expect(text).toContain('Đã đọc 24/24 lần');
  });

  it('keeps new-story wording for NewStories rule', async () => {
    const legacyBenefits = { ...benefits, libraryLimitRule: 'NewStories' as const };
    const text = allText(await renderQuota({ ...baseQuota, benefits: legacyBenefits, newLibraryStoriesUsed: 5 }));
    expect(text).toContain('Truyện mới: 5/24Làm mới ngày 16/12/2026');
  });

  it.each([
    [60, '60 lần đọc mỗi tháng'], [29, '29 lần đọc mỗi tháng'], [null, 'Đọc không giới hạn'],
  ])('thẻ gói có %s lượt đọc ghi "%s"', async (weeklyNewLibraryStories, line) => {
    host.plans.mockResolvedValue({ success: true, data: [{ ...readingPlan, benefits: { ...planBenefits, weeklyNewLibraryStories } }] });
    expect(allText(elements(await renderQuota(baseQuota), 'article'))).toContain(line);
  });

  it.each([readingPlan, creativePlan])('thẻ $name ghi số bé theo cấu hình', async (plan) => {
    host.plans.mockResolvedValue({ success: true, data: [{ ...plan, benefits: planBenefits }] });
    expect(allText(elements(await renderQuota(baseQuota), 'article'))).toContain('Tối đa 3 bé');
  });

  it.each([
    { plan: readingPlan, ai: 'Không kèm truyện AI' },
    { plan: creativePlan, ai: '30 truyện AI mỗi tháng' },
  ])('thẻ $plan.name vẫn đủ ba ý khi Backend không trả quyền lợi', async ({ plan, ai }) => {
    host.plans.mockResolvedValue({ success: true, data: [plan] });
    const text = allText(elements(await renderQuota(baseQuota), 'article'));
    expect(text).toContain('Đọc không giới hạn');
    expect(text).toContain('Tối đa 4 bé');
    expect(text).toContain(ai);
  });

  it('falls back to new-story wording without rule', async () => {
    const text = allText(await renderQuota({ ...baseQuota, benefits, newLibraryStoriesUsed: 5 }));

    expect(text).toContain('Truyện mới: 5/24Làm mới ngày 16/12/2026');
  });

  it('shows weekly wording for free tier', async () => {
    const text = allText(await renderQuota({
      ...baseQuota,
      benefits: { ...benefits, weeklyNewLibraryStories: 3, newLibraryStoriesPeriod: 'Week' },
      newLibraryStoriesUsed: 0,
    }));

    expect(text).toContain('Truyện mới: 0/3');
  });

  it('shows unlimited when limit is null', async () => {
    host.plans.mockResolvedValue({ success: true, data: [] }); // thẻ gói cũng có câu này
    const text = allText(await renderQuota({
      ...baseQuota,
      benefits: { ...benefits, weeklyNewLibraryStories: null },
      newLibraryStoriesUsed: 5,
    }));

    expect(text).toContain('Không giới hạn');
    expect(text).not.toContain('Đã hết lượt mở truyện mới.');
  });

  it('shows exhausted hint when used >= limit', async () => {
    const text = allText(await renderQuota({
      ...baseQuota,
      plan: {
        planType: 'Reading',
        planName: 'Gói Đọc',
        startAt: benefits.newLibraryStoriesPeriodStart,
        endAt: benefits.newLibraryStoriesResetsAt,
      },
      benefits,
      newLibraryStoriesUsed: 24,
    }));

    expect(text).toContain('Đã hết lượt mở truyện mới. Bạn vẫn đọc lại được truyện đã mở.');
    expect(text).toContain('Bạn có thể chọn Nâng cấp ở Gói Sáng tạo bên dưới.');
  });

  it('hides library line when benefits are missing', async () => {
    const legacyResponses = [
      baseQuota,
      { ...baseQuota, newLibraryStoriesUsed: 5 },
      { ...baseQuota, benefits },
    ];

    for (const quota of legacyResponses) {
      host.reset();
      const text = allText(await renderQuota(quota));

      expect(text).toContain('Miễn phí');
      expect(text).not.toMatch(/Truyện mới|Đã đọc/);
    }
  });

  it('gộp lượt AI thành một số, ghi từng phần đến từ đâu khi đang có gói', async () => {
    const plan = { planType: 'Creative' as const, planName: 'Gói Sáng tạo', startAt: benefits.newLibraryStoriesPeriodStart, endAt: '2026-12-15T12:00:00Z' };
    const text = allText(await renderQuota({ ...baseQuota, plan, cycleCredits: 2, trialCredits: 1, otherCredits: 2 }));
    expect(text).toContain('Gói đang dùngGói Sáng tạoDùng đến 15/12/2026');
    expect(text).toContain('Còn 5 lượt2 lượt của gói, dùng đến 15/12/20263 lượt được tặng hoặc còn từ trước');
    // Lượt hoàn lại do lỗi hệ thống nằm trong otherCredits nhưng có hạn, nên không được hứa.
    expect(text).not.toContain('không hết hạn');
  });

  it('lượt thưởng sự kiện chỉ có trong tổng cũng được kể', async () => {
    const plan = { planType: 'Reading' as const, planName: 'Gói Đọc', startAt: benefits.newLibraryStoriesPeriodStart, endAt: '2026-12-15T12:00:00Z' };
    expect(allText(await renderQuota({ ...baseQuota, plan, totalRemaining: 4, cycleCredits: 0 }))).toContain('Còn 4 lượt4 lượt được tặng hoặc còn từ trước');
  });

  it('hết lượt AI thì nói rõ, chưa có gói thì ghi lượt từ đâu mà không lặp số', async () => {
    expect(allText(await renderQuota({ ...baseQuota, totalRemaining: 0, cycleCredits: 0 }))).toContain('Truyện AIHết lượt');
    host.reset();
    expect(allText(await renderQuota({ ...baseQuota, totalRemaining: 1, cycleCredits: 0, trialCredits: 1 }))).toContain('Còn 1 lượtĐược tặng hoặc còn từ trướcMỗi lượt tạo một truyện');
  });
});

describe('PaymentSection monthly plans and add-ons', () => {
  const familyPlan: SubscriptionPlanDto = {
    ...readingPlan, id: 6, name: 'Gói Đọc Gia đình', priceVnd: 89000,
    benefits: { ...planBenefits, maxChildProfiles: 6, weeklyNewLibraryStories: 120 },
  };
  const readsAddOn: SubscriptionPlanDto = {
    ...readingPlan, id: 9, name: 'Thêm lượt đọc', planType: 'AddOn', priceVnd: 19000,
    addOnBenefits: { childProfiles: 0, libraryStories: 20, writingAssistPerDay: 0 },
  };
  const using = (planType: 'Reading' | 'Creative', planName: string, extra: Partial<NonNullable<MyQuotaDto['benefits']>> = {}, used = 1): MyQuotaDto => ({
    ...baseQuota,
    plan: { planType, planName, startAt: benefits.newLibraryStoriesPeriodStart, endAt: '2026-12-15T12:00:00Z' },
    benefits: { ...benefits, libraryLimitRule: 'Opens', ...extra },
    newLibraryStoriesUsed: used,
  });

  beforeEach(() => {
    host.myTransactions.mockResolvedValue({ success: true, data: { items: [] } });
  });
  afterEach(() => {
    host.reset();
    vi.clearAllMocks();
  });

  async function confirmOf(plan: SubscriptionPlanDto, quota: MyQuotaDto, label: string, others: SubscriptionPlanDto[] = []) {
    host.plans.mockResolvedValue({ success: true, data: [plan, ...others] });
    return allText(openConfirm(await renderQuota(quota), label));
  }

  const aiAddOn: SubscriptionPlanDto = {
    ...readingPlan, id: 4, name: 'Thêm truyện AI', planType: 'AddOn', priceVnd: 39000, aiCredits: 1,
    addOnBenefits: { childProfiles: 0, libraryStories: 0, writingAssistPerDay: 0 },
  };
  const show = async (plans: SubscriptionPlanDto[], quota: MyQuotaDto) => {
    host.plans.mockResolvedValue({ success: true, data: plans });
    return renderQuota(quota);
  };

  const titles = (tree: ReactNode) => elements(tree, 'h4').map(allText).filter((title) => title !== 'Lịch sử giao dịch');
  const byClass = (tree: ReactNode, type: string, name: string) => elements(tree, type).filter((node) => node.props.className?.split(' ').includes(name));
  /** Cột "Truyện AI" hoặc "Đọc truyện" trên dải gói đang dùng. */
  const credit = (tree: ReactNode, title: string) => byClass(tree, 'div', 'pp-credit').find((node) => allText(node).startsWith(title));
  /** Thẻ trong phần Gói bổ sung. */
  const addOnCards = (tree: ReactNode) => byClass(tree, 'li', 'pp-addon');
  const buyMore = (tree: ReactNode) => elements(tree, 'button').filter((button) => allText(button) === 'Mua thêm') as ReactElement<{ onClick: () => void; 'aria-label': string }>[];

  it('có gói thì Gói bổ sung nằm sau Gói tháng', async () => {
    const tree = await show([readsAddOn, aiAddOn, readingPlan], using('Reading', 'Gói Đọc'));
    expect(titles(tree)).toEqual(['Gói tháng', 'Gói bổ sung']);
    expect(allText(tree).indexOf('Gói đang dùng')).toBeLessThan(allText(tree).indexOf('Gói tháng'));
  });

  it('có gói thì gói bổ sung nào mua được cũng có nút, gói lượt AI đứng trước', async () => {
    const tree = await show([readsAddOn, aiAddOn, readingPlan], using('Reading', 'Gói Đọc'));
    expect(addOnCards(tree).map(allText)).toEqual(['[hình add-ai]Thêm 1 truyện AI39.000 đMua thêm', '[hình add-reads]Thêm 20 lượt đọc19.000 đMua thêm']);
    expect(allText(tree)).toContain('Mua lẻ khi thiếu lượt. Dùng đến hết gói tháng hiện tại.');
  });

  it('chưa có gói thì không hiện Gói bổ sung, kể cả khi đã hết lượt', async () => {
    const tree = await show([readsAddOn, aiAddOn, readingPlan], { ...baseQuota, totalRemaining: 0 });
    expect(titles(tree)).toEqual(['Gói tháng']);
    expect(addOnCards(tree)).toHaveLength(0);
    expect(buyMore(tree)).toHaveLength(0);
    expect(allText(tree)).not.toMatch(/Gói bổ sung|mua thêm|Mua lẻ/);
  });

  it('đang đọc không giới hạn thì nói chưa cần mua lượt đọc, vẫn bán lượt AI', async () => {
    const tree = await show([readsAddOn, aiAddOn], using('Creative', 'Gói Sáng tạo', { weeklyNewLibraryStories: null }));
    const [ai, reads] = addOnCards(tree);
    expect(allText(credit(tree, 'Đọc truyện'))).toBe('Đọc truyệnKhông giới hạn');
    expect(allText(reads)).toContain('Bạn đang đọc không giới hạn, chưa cần mua');
    expect(buyMore(reads)).toHaveLength(0);
    expect(buyMore(ai)).toHaveLength(1);
  });

  describe('hạn của lượt AI mua thêm', () => {
    const until = { addOnCredits: 1, addOnCreditsExpiresAt: '2027-03-25T05:00:00Z' };
    const creative = using('Creative', 'Gói Sáng tạo');

    const ofPlan = (n: number) => `${n} lượt của gói, dùng đến 15/12/2026`;
    it.each([
      ['một lượt', { ...creative, ...until, cycleCredits: 4 }, `${ofPlan(4)}1 lượt mua thêm, dùng đến 25/03/2027`],
      ['nhiều lượt', { ...creative, ...until, cycleCredits: 2, addOnCredits: 3 }, `${ofPlan(2)}3 lượt mua thêm, sớm nhất hết hạn 25/03/2027`],
      ['kèm lượt được tặng', { ...creative, ...until, cycleCredits: 3, trialCredits: 1 }, `${ofPlan(3)}1 lượt mua thêm, dùng đến 25/03/20271 lượt được tặng hoặc còn từ trước`],
      ['gói tháng đã hết', { ...baseQuota, ...until, cycleCredits: 0, addOnCredits: 5 }, '5 lượt mua thêm, sớm nhất hết hạn 25/03/2027'],
    ] as [string, MyQuotaDto, string][])('dải gói ghi hạn khi có %s', async (_, quota, text) => {
      expect(allText(credit(await show([], quota), 'Truyện AI'))).toBe(`Truyện AICòn 5 lượt${text}`);
    });

    it('Backend cũ không trả hạn thì không đoán', async () => {
      expect(allText(credit(await show([], { ...creative, cycleCredits: 4, addOnCredits: 1 }), 'Truyện AI'))).toBe(`Truyện AICòn 5 lượt${ofPlan(4)}1 lượt mua thêm`);
    });

    it('chỉ thẻ gói có lượt AI ghi số ngày dùng', async () => {
      const tree = await show([readsAddOn, { ...aiAddOn, aiCreditsValidDays: 90 }], creative);
      const [ai, reads] = addOnCards(tree).map(allText);
      expect(ai).toContain('39.000 đLượt AI dùng trong 90 ngày');
      expect(reads).not.toContain('Lượt AI dùng trong');
      expect(allText(tree)).toContain('Mua lẻ khi thiếu lượt. Lượt đọc dùng đến hết gói tháng hiện tại; lượt truyện AI có hạn riêng.');
    });
  });

  it('gói cộng nhiều phần và gói chỉ thêm hồ sơ vẫn hiện đúng', async () => {
    const mixed = { ...readsAddOn, id: 12, name: 'Gói cuối tuần', aiCredits: 2 };
    const profiles = { ...readsAddOn, id: 13, name: 'Thêm hồ sơ', addOnBenefits: { childProfiles: 1, libraryStories: 0, writingAssistPerDay: 0 } };
    const tree = await show([profiles, mixed], using('Creative', 'Gói Sáng tạo', { weeklyNewLibraryStories: null }));
    const cards = addOnCards(tree);
    expect(cards.map(allText)).toEqual(['[hình add-ai]Thêm 2 truyện AI, 20 lượt đọc19.000 đMua thêm', '[hình add-other]Thêm 1 hồ sơ bé19.000 đMua thêm']);
  });

  it.each([['Chu kỳ hiện tại sắp kết thúc.', 'Chu kỳ hiện tại sắp kết thúc.'], [null, 'Chưa mua được lúc này']])('gói bổ sung bị khóa thì ghi lý do: %s', async (lockedReason, text) => {
    const tree = await show([{ ...aiAddOn, isPurchasable: false, lockedReason }], { ...using('Reading', 'Gói Đọc'), totalRemaining: 0 });
    expect(allText(addOnCards(tree))).toContain(text);
    expect(buyMore(tree)).toHaveLength(0);
  });

  it('hết lượt thì dải trên có nút đi tới Gói bổ sung, bấm không mua gì', async () => {
    const tree = await show([readsAddOn, aiAddOn], { ...using('Reading', 'Gói Đọc', {}, 24), totalRemaining: 0 });
    const target = { scrollIntoView: vi.fn(), focus: vi.fn() };
    vi.stubGlobal('document', { getElementById: vi.fn(() => target) });
    try {
      for (const [title, reduced, behavior] of [['Truyện AI', false, 'smooth'], ['Đọc truyện', true, 'auto']] as const) {
        const [jump] = buyMore(credit(tree, title));
        expect(jump.props['aria-label']).toBe(`Xem gói bổ sung cho ${title}`);
        host.reducedMotion = reduced;
        jump.props.onClick();
        expect(target.scrollIntoView).toHaveBeenLastCalledWith({ behavior, block: 'start' });
      }
      expect(document.getElementById).toHaveBeenCalledWith('goi-bo-sung');
      expect(elements(tree, 'h4').some((node) => (node.props as { id?: string }).id === 'goi-bo-sung')).toBe(true);
      expect(target.focus).toHaveBeenCalledWith({ preventScroll: true });
      expect(confirmBox()).toBeUndefined();
      expect(host.create).not.toHaveBeenCalled();
    } finally {
      host.reducedMotion = false;
      vi.unstubAllGlobals();
    }
  });

  it('còn lượt, hoặc không có gói bổ sung cho loại đó, thì không có nút trên dải', async () => {
    const both = await show([readsAddOn, aiAddOn], using('Reading', 'Gói Đọc'));
    expect(buyMore(byClass(both, 'div', 'pp-credit'))).toHaveLength(0);
    host.reset();
    const onlyReads = await show([readsAddOn], { ...using('Reading', 'Gói Đọc'), totalRemaining: 0 });
    expect(allText(credit(onlyReads, 'Truyện AI'))).toBe('Truyện AIHết lượt');
  });

  it.each([
    ['còn lượt', { weeklyNewLibraryStories: 60 }, 12, 'Còn 48 lượt'],
    ['hết lượt', { weeklyNewLibraryStories: 60 }, 60, 'Hết lượt'],
    ['dùng vượt hạn mức', { weeklyNewLibraryStories: 60 }, 63, 'Hết lượt'],
    ['cách tính cũ', { weeklyNewLibraryStories: 24, libraryLimitRule: 'NewStories' as const }, 5, 'Còn 19 truyện mới'],
  ])('ô Đọc truyện ghi đúng khi %s', async (_, extra, used, text) => {
    expect(allText(credit(await show([], using('Reading', 'Gói Đọc', extra, used)), 'Đọc truyện'))).toContain(`Đọc truyện${text}`);
  });

  it('dải gói có hình đúng gói đang dùng và thanh lượt đọc không vượt quá 100%', async () => {
    const tree = await show([{ ...familyPlan, changeType: 'Renew' }], using('Reading', 'Gói Đọc Gia đình', { weeklyNewLibraryStories: 60 }, 63));
    expect(allText(byClass(tree, 'section', 'pp-now'))).toContain('[hình family]');
    const [bar] = byClass(tree, 'span', 'pp-bar');
    expect((bar.props.children as ReactElement<{ style: { width: string } }>).props.style.width).toBe('100%');
  });

  describe('gói Miễn phí', () => {
    const free = (limit: number | null, used: number): MyQuotaDto => ({
      ...baseQuota, newLibraryStoriesUsed: used,
      benefits: { ...benefits, libraryLimitRule: 'Opens', weeklyNewLibraryStories: limit, newLibraryStoriesPeriod: 'Week' },
    });
    const reading: SubscriptionPlanDto = { ...readingPlan, priceVnd: 49000, benefits: { ...planBenefits, weeklyNewLibraryStories: 60 } };
    const invite = (tree: ReactNode) => byClass(tree, 'div', 'pp-invite');

    it('lượt đọc theo tuần vẽ mỗi lượt một lá sen, lá rỗng là đã dùng', async () => {
      const reads = credit(await show([], free(7, 2)), 'Đọc truyện');
      expect(allText(reads)).toBe('Đọc truyệnCòn 5 lượt tuần nàyĐã đọc 2/7 lầnLàm mới ngày 16/12/2026');
      const pads = elements(reads, 'path');
      expect(pads).toHaveLength(7);
      expect(pads.filter((pad) => pad.props.className === 'used')).toHaveLength(2);
      expect(byClass(reads, 'span', 'pp-bar')).toHaveLength(0);
    });

    it('hạn mức lớn hơn 10 thì vẫn dùng thanh tiến độ', async () => {
      const reads = credit(await show([], free(11, 2)), 'Đọc truyện');
      expect(elements(reads, 'path')).toHaveLength(0);
      expect(byClass(reads, 'span', 'pp-bar')).toHaveLength(1);
    });

    it('mời gói rẻ nhất có nhiều lượt đọc hơn; bấm chỉ mở hộp xác nhận', async () => {
      const tree = await show([familyPlan, reading, readsAddOn], free(7, 2));
      expect(allText(invite(tree))).toBe('Bé muốn đọc nhiều hơn? Gói Đọc có 60 lần đọc mỗi tháng, 49.000 đ/tháng.Xem Gói Đọc');
      expect(allText(openConfirm(tree, 'Xem Gói Đọc'))).toContain('Đăng kýGói Đọc49.000 đ');
    });

    it.each([
      ['đang có gói', [reading], using('Reading', 'Gói Đọc')],
      ['gói không nhiều lượt hơn mức Miễn phí', [{ ...reading, benefits: { ...planBenefits, weeklyNewLibraryStories: 31 } }], free(7, 2)],
      ['gói chưa mua được', [{ ...reading, isPurchasable: false }], free(7, 2)],
      ['đang đọc không giới hạn', [reading], free(null, 2)],
      ['không biết mức Miễn phí', [reading], baseQuota],
    ] as [string, SubscriptionPlanDto[], MyQuotaDto][])('không mời khi %s', async (_, plans, quota) => {
      expect(invite(await show(plans, quota))).toHaveLength(0);
    });
  });

  it('thiếu benefits thì cột Đọc truyện không đoán số lượt nhưng vẫn bán gói', async () => {
    const quota = { ...using('Reading', 'Gói Đọc'), benefits: undefined };
    const tree = await show([readsAddOn], quota);
    expect(allText(credit(tree, 'Đọc truyện'))).toBe('Đọc truyệnChưa xem được số lượt');
    expect(buyMore(tree)).toHaveLength(1);
  });

  it('thẻ gói ghi đủ năm tính năng', async () => {
    const plan = { ...creativePlan, aiCredits: 3, benefits: { ...planBenefits, maxChildProfiles: 4, weeklyNewLibraryStories: 100, writingAssistPerDay: 20 } };
    const items = elements(elements(await show([plan], baseQuota), 'article'), 'li').map(allText);
    expect(items).toEqual(['100 lần đọc mỗi tháng', 'Tối đa 4 bé', '3 truyện AI mỗi tháng', '20 lượt trợ lý viết mỗi ngày', 'Lộ trình đọc mẫu cho bé']);
  });

  it('thẻ gói không ghi tính năng mà gói không có hoặc Backend không trả', async () => {
    const plan = { ...readingPlan, benefits: { ...planBenefits, canCopyRoadmapTemplates: false } };
    for (const p of [plan, readingPlan]) {
      host.reset();
      expect(allText(elements(await show([p], baseQuota), 'article'))).not.toMatch(/trợ lý viết|Lộ trình/);
    }
  });

  it('hình và câu ngắn suy từ quyền lợi, không theo tên gói', async () => {
    const renamed = { ...creativePlan, name: 'Gói Đọc', benefits: { ...planBenefits, maxChildProfiles: 6 } };
    const cards = elements(await show([readingPlan, familyPlan, renamed], baseQuota), 'article').map(allText);
    expect(cards[0]).toMatch(/^\[hình read\].*Nhà đọc đều mỗi ngày/);
    expect(cards[1]).toMatch(/^\[hình family\].*Nhà đông bé, đọc nhiều/);
    expect(cards[2]).toMatch(/^\[hình create\].*Truyện riêng cho con/);
  });

  it('chỉ ghi lượt đọc dùng chung khi có gói có hạn mức', async () => {
    const note = 'Số lần đọc dùng chung cho cả nhà.';
    expect(allText(await show([readingPlan, familyPlan], baseQuota))).toContain(note);
    host.reset();
    expect(allText(await show([readingPlan], baseQuota))).not.toContain(note);
  });

  it('chỉ ghi Quyền lợi khi gia hạn trên gói đang dùng khi mất quyền không giới hạn', async () => {
    const plans = [{ ...readingPlan, changeType: 'Switch' as const, benefits: planBenefits }, { ...creativePlan, changeType: 'Renew' as const, benefits: planBenefits }];
    const cards = elements(await show(plans, using('Creative', 'Gói Sáng tạo', { weeklyNewLibraryStories: null })), 'article').map(allText);
    expect(cards.map((text) => text.includes('Quyền lợi khi gia hạn:'))).toEqual([false, true]);
    host.reset();
    expect(allText(await show(plans, using('Creative', 'Gói Sáng tạo', { weeklyNewLibraryStories: 24 })))).not.toContain('Quyền lợi khi gia hạn:');
  });

  it('chỉ gắn nhãn Đang dùng cho đúng gói khi có hai gói cùng loại', async () => {
    const tree = await show([{ ...readingPlan, changeType: 'Renew' }, { ...familyPlan, changeType: 'Upgrade' }], using('Reading', 'Gói Đọc'));
    const cards = elements(tree, 'article').map(allText);
    expect(cards.filter((text) => text.includes('Đang dùng'))).toHaveLength(1);
    expect(cards[0]).toContain('Đang dùng');
  });

  it('chưa có gói thì không gắn nhãn và các nút Đăng ký giống nhau', async () => {
    const tree = await show([{ ...readingPlan, changeType: 'New' }, { ...familyPlan, changeType: 'New' }], baseQuota);
    expect(allText(tree)).not.toContain('Đang dùng');
    const buttons = elements(tree, 'button').filter((button) => allText(button) === 'Đăng ký');
    expect(buttons).toHaveLength(2);
    expect(new Set(buttons.map((button) => button.props.className)).size).toBe(1);
  });

  it('nói rõ không tự gia hạn', async () => {
    expect(allText(await show([readingPlan], baseQuota))).toContain('Không tự gia hạn, không tự trừ tiền.');
  });

  it('không có gói mua thêm thì không hiện nhóm đó', async () => {
    host.plans.mockResolvedValue({ success: true, data: [readingPlan] });
    expect(allText(await renderQuota(baseQuota))).not.toMatch(/Mua thêm|Gói bổ sung/);
  });

  it('lên gói cùng loại giá cao hơn là nâng cấp, ghi đúng tên gói đang dùng', async () => {
    const text = await confirmOf({ ...familyPlan, changeType: 'Upgrade' }, using('Reading', 'Gói Đọc'), 'Nâng cấp');
    expect(text).toContain('Nâng cấpGói Đọc Gia đình89.000 đ');
    expect(text).toContain('Dùng ngay khi thanh toán xongSố ngày còn lại của Gói Đọc không được quy đổi');
  });

  it('chuyển xuống gói rẻ hơn thì bắt đầu sau khi gói hiện tại hết hạn', async () => {
    const text = await confirmOf({ ...readingPlan, changeType: 'Switch' }, using('Reading', 'Gói Đọc Gia đình'), 'Chuyển gói');
    expect(text).toContain(`Bắt đầu từ ${new Date('2026-12-15T12:00:00Z').toLocaleDateString('vi-VN')}Gói hiện tại vẫn dùng đến ngày đó`);
  });

  it('đã hết lượt đọc mà chuyển sang Gói Đọc thì gói mới bắt đầu ngay', async () => {
    expect(await confirmOf({ ...readingPlan, changeType: 'Switch' }, using('Reading', 'Gói Đọc Gia đình', {}, 24), 'Chuyển gói'))
      .toContain('Bắt đầu ngay khi thanh toán xongBạn đã dùng hết lượt đọc thư viện');
  });

  it('báo trước khi gói mới ít hồ sơ và ít lượt đọc hơn', async () => {
    const next: SubscriptionPlanDto = { ...creativePlan, changeType: 'Upgrade', benefits: { ...planBenefits, maxChildProfiles: 4, weeklyNewLibraryStories: 100 } };
    const text = await confirmOf(next, using('Reading', 'Gói Đọc Gia đình', { weeklyNewLibraryStories: 120, maxChildProfiles: 6 }), 'Nâng cấp');
    expect(text).toContain('Gói mới có tối đa 4 hồ sơ bé, thay vì 6 như hiện tại.');
    expect(text).toContain('Chu kỳ mới có 100 lượt đọc thư viện, thay vì 120 lượt như hiện tại.');
  });

  it('hồ sơ do gói mua thêm cộng vào không tính là bị giảm', async () => {
    const next: SubscriptionPlanDto = { ...creativePlan, changeType: 'Renew', benefits: { ...planBenefits, maxChildProfiles: 4 } };
    expect(await confirmOf(next, using('Creative', 'Gói Sáng tạo', { maxChildProfiles: 5, addOnChildProfiles: 1 }), 'Gia hạn')).not.toContain('hồ sơ bé');
  });

  describe('hết lượt truyện AI', () => {
    const renewCreative: SubscriptionPlanDto = { ...creativePlan, changeType: 'Renew' };
    const creativeQuota = (totalRemaining: number) => ({ ...using('Creative', 'Gói Sáng tạo', { weeklyNewLibraryStories: null }), totalRemaining });
    const end = new Date('2026-12-15T12:00:00Z').toLocaleDateString('vi-VN');

    it('gia hạn thì báo khi nào có lượt và gợi ý gói bổ sung rẻ nhất', async () => {
      const bigger = { ...aiAddOn, id: 14, name: 'Thêm 3 truyện AI', priceVnd: 99000, aiCredits: 3 };
      const text = await confirmOf(renewCreative, creativeQuota(0), 'Gia hạn', [bigger, aiAddOn]);
      expect(text).toContain(`Bạn đã hết lượt tạo truyện AIGia hạn xong, đến ${end} mới có 30 lượt mới.`);
      expect(text).toContain('Thêm 1 lượt dùng ngay · 39.000 đ');
    });

    it('gói bắt đầu khi bé mở truyện thì không ghi ngày có lượt', async () => {
      const text = await confirmOf(renewCreative, { ...using('Creative', 'Gói Sáng tạo', {}, 24), totalRemaining: 0 }, 'Gia hạn');
      expect(text).toContain('Gia hạn xong, khi bé mở truyện thư viện tiếp theo mới có 30 lượt mới.');
    });

    it('nút mua lẻ chuyển sang hộp của gói bổ sung, bấm thanh toán ở đó mới tạo giao dịch', async () => {
      host.create.mockResolvedValue({ success: false, data: null, message: 'x' });
      host.plans.mockResolvedValue({ success: true, data: [renewCreative, { ...aiAddOn, aiCreditsValidDays: 90 }] });
      const box = openConfirm(await renderQuota(creativeQuota(0)), 'Gia hạn');
      findRenewButton(box, 'Thêm 1 lượt dùng ngay · 39.000 đ')?.();
      expect(host.create).not.toHaveBeenCalled();
      const next = confirmBox();
      const text = allText(next);
      expect(text).toContain('Mua thêmThêm truyện AI39.000 đ');
      expect(text).toContain('1 lượt tạo truyện AI');
      expect(text).toContain('Dùng trong 90 ngày từ lúc thanh toán');
      expect(text).not.toContain('Bạn đã hết lượt tạo truyện AI');
      findRenewButton(next, 'Mua thêm · 39.000 đ')?.();
      expect(host.create).toHaveBeenCalledExactlyOnceWith(4, 1);
      expect(confirmBox()).toBeUndefined();
    });

    it('chuyển sang gói có lượt AI cũng báo', async () => {
      expect(await confirmOf({ ...creativePlan, changeType: 'Switch' }, creativeQuota(0), 'Chuyển gói', [aiAddOn]))
        .toContain(`Chuyển gói xong, đến ${end} mới có 30 lượt mới.`);
    });

    it('gói bổ sung bị khóa thì không gợi ý mua', async () => {
      const text = await confirmOf(renewCreative, creativeQuota(0), 'Gia hạn', [{ ...aiAddOn, isPurchasable: false }]);
      expect(text).toContain('Bạn đã hết lượt tạo truyện AI');
      expect(text).not.toContain('dùng ngay ·');
    });

    it.each([
      ['còn lượt AI', renewCreative, creativeQuota(1), 'Gia hạn'],
      ['gia hạn Gói Đọc', { ...readingPlan, changeType: 'Renew' }, { ...using('Reading', 'Gói Đọc'), totalRemaining: 0 }, 'Gia hạn'],
      ['nâng cấp', { ...creativePlan, changeType: 'Upgrade' }, { ...using('Reading', 'Gói Đọc'), totalRemaining: 0 }, 'Nâng cấp'],
    ] as [string, SubscriptionPlanDto, MyQuotaDto, string][])('%s thì không nhắc', async (_, plan, quota, label) => {
      expect(await confirmOf(plan, quota, label, [aiAddOn])).not.toContain('Bạn đã hết lượt tạo truyện AI');
    });
  });

  it('Để sau và đóng hộp thì không tạo giao dịch', async () => {
    const tree = await show([readingPlan], baseQuota);
    findRenewButton(openConfirm(tree, 'Đăng ký'), 'Để sau')?.();
    expect(confirmBox()).toBeUndefined();
    openConfirm(tree, 'Đăng ký').props.onClose();
    expect(confirmBox()).toBeUndefined();
    expect(host.create).not.toHaveBeenCalled();
  });

  it('nút thanh toán không mang màu cảnh báo xóa, có hình của gói', async () => {
    const box = openConfirm(await show([{ ...creativePlan, changeType: 'Renew' }, aiAddOn], { ...using('Creative', 'Gói Sáng tạo'), totalRemaining: 0 }), 'Gia hạn');
    const pay = elements(box, 'button').find((button) => allText(button) === 'Gia hạn · 100.000 đ');
    expect(pay?.props.className).toContain('btn-p');
    expect(elements(box, 'button').some((button) => button.props.className?.includes('btn-no'))).toBe(false);
    expect(allText(box)).toContain('[hình create]');
  });

  it('Gói Sáng tạo hết lượt đọc thì chu kỳ mới bắt đầu ở lần mở truyện tiếp theo', async () => {
    const text = await confirmOf({ ...creativePlan, changeType: 'Renew' }, using('Creative', 'Gói Sáng tạo', {}, 24), 'Gia hạn');
    expect(text).toContain('Bắt đầu khi bé mở truyện thư viện tiếp theoBạn đã dùng hết lượt đọc thư viện');
    expect(text).not.toContain('ngay khi thanh toán xong');
  });

  describe('màn thanh toán thành công', () => {
    type PayProps = { tx: PaymentTransactionDto; paidNote: string; onClose: () => void; onPaid: () => void };
    const applied = 'Gói đã được áp cho tài khoản của bạn.';
    const next = { planType: 'Creative', planName: 'Gói Sáng tạo', startAt: '2026-12-15T12:00:00Z', endAt: '2027-01-15T12:00:00Z' } as const;
    const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');
    const payment = (plan: SubscriptionPlanDto): PaymentTransactionDto => ({
      id: 9, planId: plan.id, planName: plan.name, planType: plan.planType, amount: plan.priceVnd, transactionCode: 'TT9', qrCodeUrl: null,
      status: 'Pending', createdAt: '2026-12-01T00:00:00Z', expiresAt: '2099-01-01T00:00:00Z', paidAt: null, sepayTransactionId: null,
    });
    async function openPayment(plan: SubscriptionPlanDto, quota: MyQuotaDto, label: string) {
      host.create.mockResolvedValue({ success: true, data: payment(plan) });
      const box = openConfirm(await show([plan], quota), label);
      findRenewButton(box, `${label} · ${plan.priceVnd.toLocaleString('vi-VN')} đ`)?.();
      await vi.waitFor(() => expect(host.create).toHaveBeenCalledOnce());
      await Promise.resolve();
      host.begin();
      const dialog = byName<PayProps>(PaymentSection({}), 'PayDialog');
      if (!dialog) throw new Error('Chưa mở popup thanh toán');
      return dialog;
    }
    const creative = using('Creative', 'Gói Sáng tạo');
    const renewCreative: SubscriptionPlanDto = { ...creativePlan, changeType: 'Renew' };
    const end = day('2026-12-15T12:00:00Z');

    it.each([
      ['gia hạn', renewCreative, creative, 'Gia hạn', `Chu kỳ mới bắt đầu từ ngày ${end}; 30 lượt truyện AI của gói dùng được từ ngày đó.`],
      ['gia hạn khi đã trả trước một chu kỳ', renewCreative, { ...creative, nextPlan: next }, 'Gia hạn', `Chu kỳ mới bắt đầu từ ngày ${day(next.endAt)}; 30 lượt truyện AI của gói dùng được từ ngày đó.`],
      ['gia hạn gói không có lượt AI', { ...readingPlan, changeType: 'Renew' }, using('Reading', 'Gói Đọc'), 'Gia hạn', `Chu kỳ mới bắt đầu từ ngày ${end}.`],
      ['gia hạn Gói Sáng tạo khi hết lượt đọc', renewCreative, using('Creative', 'Gói Sáng tạo', {}, 24), 'Gia hạn', 'Chu kỳ mới bắt đầu khi bé mở truyện thư viện tiếp theo; 30 lượt truyện AI của gói dùng được từ lúc đó.'],
      ['chuyển gói', { ...readingPlan, changeType: 'Switch' }, creative, 'Chuyển gói', `Gói Đọc bắt đầu từ ngày ${end}.`],
      ['gia hạn Gói Đọc khi hết lượt đọc', { ...readingPlan, changeType: 'Renew' }, using('Reading', 'Gói Đọc', {}, 24), 'Gia hạn', applied],
      ['nâng cấp', { ...creativePlan, changeType: 'Upgrade' }, using('Reading', 'Gói Đọc'), 'Nâng cấp', applied],
      ['đăng ký mới', { ...creativePlan, changeType: 'New' }, baseQuota, 'Đăng ký', applied],
    ] as [string, SubscriptionPlanDto, MyQuotaDto, string, string][])('%s thì ghi đúng lúc gói bắt đầu', async (_, plan, quota, label, note) => {
      expect((await openPayment(plan, quota, label)).props.paidNote).toBe(note);
    });

    it('giữ câu của lúc trả tiền dù trang tải lại quota sau đó', async () => {
      vi.stubGlobal('window', { setInterval: vi.fn(() => 1), clearInterval: vi.fn() });
      try {
        const dialog = await openPayment(renewCreative, creative, 'Gia hạn');
        const PayDialog = dialog.type as (props: PayProps) => ReactElement<{ children: ReactNode }>;
        const render = (props: PayProps) => { host.begin(); const out = PayDialog(props); host.commit(); return allText(out.props.children); };
        host.reset();
        const onPaid = vi.fn();
        const props = { ...dialog.props, onPaid };
        render(props);
        host.myTransactions.mockResolvedValue({ success: true, data: { items: [{ ...props.tx, status: 'Paid' }] } });
        // Interval giả nên gọi thẳng lần hỏi lại 30 giây.
        const check = (window.setInterval as unknown as { mock: { calls: [() => void, number][] } }).mock.calls.find(([, ms]) => ms === 30_000)?.[0];
        check?.();
        await vi.waitFor(() => expect(onPaid).toHaveBeenCalledOnce());
        expect(render({ ...props, paidNote: 'câu tính lại sau khi trả tiền' })).toBe(`Thanh toán thành công${props.paidNote}`);
      } finally { vi.unstubAllGlobals(); }
    });

    it('giữ câu của lúc mở dù quota mới về trước khi màn báo đã trả tiền', async () => {
      vi.stubGlobal('window', { setInterval: vi.fn(() => 1), clearInterval: vi.fn() });
      try {
        const dialog = await openPayment(renewCreative, creative, 'Gia hạn');
        const PayDialog = dialog.type as (props: PayProps) => ReactElement<{ children: ReactNode }>;
        const render = (props: PayProps) => { host.begin(); const out = PayDialog(props); host.commit(); return allText(out.props.children); };
        host.reset();
        const onPaid = vi.fn();
        const props = { ...dialog.props, onPaid };
        render(props);
        const late = { ...props, paidNote: 'câu tính từ quota đã có chu kỳ vừa mua' };
        render(late);
        host.myTransactions.mockResolvedValue({ success: true, data: { items: [{ ...props.tx, status: 'Paid' }] } });
        // Interval giả nên gọi thẳng lần hỏi lại 30 giây.
        const check = (window.setInterval as unknown as { mock: { calls: [() => void, number][] } }).mock.calls.findLast(([, ms]) => ms === 30_000)?.[0];
        check?.();
        await vi.waitFor(() => expect(onPaid).toHaveBeenCalledOnce());
        expect(render(late)).toBe(`Thanh toán thành công${props.paidNote}`);
      } finally { vi.unstubAllGlobals(); }
    });
  });

  describe('mua nhiều một lần', () => {
    const aiMany: SubscriptionPlanDto = {
      ...aiAddOn, priceVnd: 45000, aiCreditsValidDays: 90, maxQuantity: 20,
      quantityDiscounts: [{ minQuantity: 3, discountPercent: 5 }, { minQuantity: 5, discountPercent: 8 }, { minQuantity: 10, discountPercent: 10 }],
    };
    const readsMany: SubscriptionPlanDto = {
      ...readsAddOn, maxQuantity: 10, quantityDiscounts: [{ minQuantity: 3, discountPercent: 5 }, { minQuantity: 5, discountPercent: 10 }],
    };
    const submitsMany: SubscriptionPlanDto = {
      ...readsMany, id: 12, name: 'Thêm lượt gửi duyệt truyện', priceVnd: 4000, submitCredits: 1, submitCreditsValidDays: 90, maxQuantity: 25,
      addOnBenefits: { childProfiles: 0, libraryStories: 0, writingAssistPerDay: 0 },
      quantityDiscounts: [{ minQuantity: 5, discountPercent: 5 }, { minQuantity: 15, discountPercent: 10 }, { minQuantity: 25, discountPercent: 14 }],
    };
    const shareNote = 'Mỗi lượt gửi một truyện cho kiểm duyệt viên. Tranh và giọng đọc tính riêng 1 lượt AI.';
    type Button = ReactElement<{ onClick: () => void; disabled?: boolean; 'aria-label'?: string; 'aria-pressed'?: boolean }>;
    /** Thẻ đứng riêng, vì thẻ tự giữ số lượng đang chọn. */
    function card(plan: SubscriptionPlanDto, reason: string | null = null) {
      host.reset();
      const onBuy = vi.fn();
      const tree = () => { host.begin(); return AddOnCard({ plan, reason, busy: false, label: 'Mua thêm', onBuy }); };
      const buttons = () => elements(tree(), 'button') as unknown as Button[];
      return {
        onBuy,
        text: () => allText(tree()),
        press: (find: string) => buttons().find((b) => allText(b).startsWith(find) || b.props['aria-label'] === find)!.props.onClick(),
        button: (find: string) => buttons().find((b) => allText(b).startsWith(find) || b.props['aria-label'] === find),
        pressed: () => buttons().filter((b) => b.props['aria-pressed']).map((b) => allText(b)),
        count: () => buttons().length,
      };
    }
    const buyMany = async (plan: SubscriptionPlanDto, quantity: number, quota = using('Reading', 'Gói Đọc')) => {
      const tree = await show([plan], quota);
      byName<{ onBuy: (p: SubscriptionPlanDto, n: number) => void }>(tree, 'ParentPlans')!.props.onBuy(plan, quantity);
      return confirmBox()!;
    };

    it('chọn sẵn một truyện, chưa giảm giá', () => {
      const ai = card(aiMany);
      expect(allText(ai.button('Mua 1'))).toBe('Mua 1 truyện AI · 45.000 đ');
      expect(ai.text()).toContain('Dùng trong 90 ngày từ lúc thanh toán');
      expect(ai.text()).not.toContain('Tiết kiệm');
      expect(ai.pressed()).toEqual([]);
    });

    it('bấm mức gợi ý thì đổi tổng tiền và ghi số tiền tiết kiệm', () => {
      const ai = card(aiMany);
      ai.press('5 truyện');
      expect(allText(ai.button('Mua 5'))).toBe('Mua 5 truyện AI · 207.000 đ');
      expect(ai.text()).toContain('225.000 đ');
      expect(ai.text()).toContain('Tiết kiệm 18.000 đ');
      expect(ai.pressed()).toEqual(['5 truyệnGiảm 8%']);
      ai.press('Thêm truyện AI');
      expect(allText(ai.button('Mua 6'))).toBe('Mua 6 truyện AI · 248.000 đ');
      expect(ai.pressed()).toEqual([]);
      ai.press('Mua 6');
      expect(ai.onBuy).toHaveBeenCalledExactlyOnceWith(aiMany, 6);
    });

    it('nút cộng trừ khóa ở hai đầu', () => {
      const ai = card(aiMany);
      expect([ai.button('Bớt truyện AI')?.props.disabled, ai.button('Thêm truyện AI')?.props.disabled]).toEqual([true, false]);
      ai.press('10 truyện');
      for (let i = 0; i < 10; i++) ai.press('Thêm truyện AI');
      expect(allText(ai.button('Mua 20'))).toBe('Mua 20 truyện AI · 810.000 đ');
      expect([ai.button('Bớt truyện AI')?.props.disabled, ai.button('Thêm truyện AI')?.props.disabled]).toEqual([false, true]);
    });

    it('lượt đọc cộng mỗi lần 20 lượt', () => {
      const reads = card(readsMany);
      expect(reads.text()).toContain('Dùng đến hết gói tháng hiện tại');
      expect(reads.pressed()).toEqual(['20 lượt19.000 đ']);
      reads.press('Thêm lượt đọc');
      expect(allText(reads.button('Mua 40'))).toBe('Mua 40 lượt đọc · 38.000 đ');
      expect(allText(reads.button('60 lượt'))).toBe('60 lượtGiảm 5%');
    });

    it('lượt gửi duyệt mua theo phần hoặc lẻ từng lượt, ghi hạn riêng và nhắc lượt AI', () => {
      const submits = card(submitsMany);
      for (const text of ['Thêm lượt gửi duyệt', '4.000 đ mỗi lượt', 'Dùng trong 90 ngày từ lúc thanh toán', shareNote]) expect(submits.text()).toContain(text);
      expect(['5 lượt', '15 lượt', '25 lượt'].map((n) => allText(submits.button(n)))).toEqual(['5 lượtGiảm 5%', '15 lượtGiảm 10%', '25 lượtGiảm 14%']);
      expect(allText(submits.button('Mua 1'))).toBe('Mua 1 lượt gửi duyệt · 4.000 đ');
      submits.press('5 lượt');
      submits.press('Thêm lượt gửi duyệt');
      submits.press('Thêm lượt gửi duyệt');
      expect(submits.pressed()).toEqual([]);
      expect(allText(submits.button('Mua 7'))).toBe('Mua 7 lượt gửi duyệt · 26.000 đ');
      submits.press('25 lượt');
      expect(allText(submits.button('Mua 25'))).toBe('Mua 25 lượt gửi duyệt · 86.000 đ');
      expect(submits.button('Thêm lượt gửi duyệt')?.props.disabled).toBe(true);
      submits.press('Mua 25');
      expect(submits.onBuy).toHaveBeenCalledExactlyOnceWith(submitsMany, 25);
      expect(card(readsMany).text()).not.toContain(shareNote);
    });

    it('lượt gửi duyệt bị khóa thì ghi lý do; bán từng gói thì vẫn ghi hạn và nhắc lượt AI', () => {
      const locked = card(submitsMany, 'Chia sẻ truyện lên cộng đồng đang tạm tắt.');
      expect(locked.text()).toContain('Chia sẻ truyện lên cộng đồng đang tạm tắt.');
      expect(locked.text()).not.toContain(shareNote);
      expect(locked.count()).toBe(0);
      const single = card({ ...submitsMany, maxQuantity: 1, quantityDiscounts: [] });
      expect(single.text()).toBe(`[hình add-submits]Thêm 1 lượt gửi duyệt4.000 đLượt gửi duyệt dùng trong 90 ngày${shareNote}Mua thêm`);
    });

    it('thứ tự thẻ là truyện AI, lượt đọc, lượt gửi duyệt', async () => {
      const tree = await show([submitsMany, readsMany, aiMany], using('Reading', 'Gói Đọc'));
      expect(addOnCards(tree).map((node) => allText(elements(node, 'h5')))).toEqual(['Thêm truyện AI', 'Thêm lượt đọc', 'Thêm lượt gửi duyệt']);
    });

    it('đọc không giới hạn chỉ khóa gói chỉ có lượt đọc', async () => {
      const unlimited = using('Creative', 'Gói Sáng tạo', { weeklyNewLibraryStories: null });
      const both = { ...readsAddOn, id: 14, submitCredits: 5, submitCreditsValidDays: 90 };
      const cards = addOnCards(await show([readsAddOn, both], unlimited));
      expect(cards.map((node) => [allText(elements(node, 'h5')), buyMore(node).length])).toEqual([['Thêm 20 lượt đọc', 0], ['Thêm 20 lượt đọc, 5 lượt gửi duyệt', 1]]);
    });

    it('không gói nào giảm giá thì câu giới thiệu không ghi sai hạn của lượt gửi duyệt', async () => {
      const tree = await show([{ ...submitsMany, maxQuantity: 1, quantityDiscounts: [] }, readsAddOn], using('Reading', 'Gói Đọc'));
      expect(allText(tree)).toContain('Mua lẻ khi thiếu lượt. Hạn dùng ghi trên từng gói.');
    });

    it('hộp xác nhận lượt gửi duyệt ghi đúng số lượt và gửi đúng số lượng', async () => {
      host.create.mockResolvedValue({ success: false, data: null, message: 'x' });
      const box = await buyMany(submitsMany, 7);
      expect(allText(box)).toContain('Thêm 7 lượt gửi duyệt');
      expect(allText(box)).toContain('Dùng trong 90 ngày từ lúc thanh toán');
      findRenewButton(box, 'Mua thêm · 26.000 đ')?.();
      expect(host.create).toHaveBeenCalledExactlyOnceWith(12, 7);
    });

    it('bị khóa thì chỉ ghi lý do; Backend cũ thì như trước', () => {
      const locked = card(aiMany, 'Chu kỳ hiện tại sắp kết thúc.');
      expect(locked.text()).toContain('Chu kỳ hiện tại sắp kết thúc.');
      expect(locked.count()).toBe(0);
      const old = card(aiAddOn);
      expect(old.text()).toBe('[hình add-ai]Thêm 1 truyện AI39.000 đMua thêm');
      old.press('Mua thêm');
      expect(old.onBuy).toHaveBeenCalledExactlyOnceWith(aiAddOn, 1);
    });

    it('phần Gói bổ sung nói mua nhiều được giảm giá', async () => {
      expect(allText(await show([aiMany, readsMany], using('Reading', 'Gói Đọc')))).toContain('Chọn đúng số lượt nhà mình cần. Mua nhiều được giảm giá.');
    });

    it('hộp xác nhận ghi đúng số lượt, giá và gửi đúng số lượng', async () => {
      host.create.mockResolvedValue({ success: false, data: null, message: 'x' });
      const box = await buyMany(aiMany, 5);
      const text = allText(box);
      expect(text).toContain('Thêm 5 lượt tạo truyện AI');
      expect(text).toContain('Đã giảm 8%, tiết kiệm 18.000 đ');
      expect(host.create).not.toHaveBeenCalled();
      findRenewButton(box, 'Mua thêm · 207.000 đ')?.();
      expect(host.create).toHaveBeenCalledExactlyOnceWith(4, 5);
    });

    it('mua một đơn vị thì không nhắc giảm giá', async () => {
      const text = allText(await buyMany(aiMany, 1));
      expect(text).toContain('Mua thêm · 45.000 đ');
      expect(text).not.toContain('Đã giảm');
    });

    it.each([[200_000, true], [207_000, false]])('Backend trả %i đ thì báo giá đổi: %s', async (amount, changed) => {
      const tx: PaymentTransactionDto = {
        id: 9, planId: 4, planName: aiMany.name, planType: 'AddOn', amount, quantity: 5, transactionCode: 'TT9', qrCodeUrl: 'qr',
        status: 'Pending', createdAt: '2026-12-01T00:00:00Z', expiresAt: '2099-01-01T00:00:00Z', paidAt: null, sepayTransactionId: null,
      };
      host.create.mockResolvedValue({ success: true, data: tx });
      findRenewButton(await buyMany(aiMany, 5), 'Mua thêm · 207.000 đ')?.();
      await vi.waitFor(() => expect(host.create).toHaveBeenCalledOnce());
      await Promise.resolve();
      host.begin();
      const dialog = byName<{ priceChanged: boolean }>(PaymentSection({}), 'PayDialog')!;
      expect(dialog.props.priceChanged).toBe(changed);
      host.reset();
      host.begin();
      const text = allText(dialog);
      expect(text.includes('Giá vừa thay đổi. Số tiền cần trả là 200.000 đ.')).toBe(changed);
    });

    it('lịch sử ghi số lượng khi mua nhiều', async () => {
      const row = { id: 1, planId: 4, planName: 'Thêm truyện AI', planType: 'AddOn', amount: 207000, transactionCode: 'A', qrCodeUrl: null, status: 'Paid', createdAt: '2026-12-01T00:00:00Z', expiresAt: '2026-12-01T00:00:00Z', paidAt: null, sepayTransactionId: null };
      host.myTransactions.mockResolvedValue({ success: true, data: { items: [{ ...row, quantity: 5 }, { ...row, id: 2 }] } });
      const cells = elements(await show([aiMany], baseQuota), 'td').filter((cell) => (cell.props as { 'data-label'?: string })['data-label'] === 'Gói').map(allText);
      expect(cells).toEqual(['Thêm truyện AI × 5', 'Thêm truyện AI']);
    });
  });

  it('không biết gói đang dùng mà Backend báo gia hạn thì không hứa bắt đầu ngay', async () => {
    const text = await confirmOf({ ...readingPlan, changeType: 'Renew' }, baseQuota, 'Mua gói');
    expect(text).toContain('Mua góiGói Đọc100.000 đ');
    expect(text).not.toMatch(/Bắt đầu|Dùng ngay/);
  });

  it('hết lượt đọc thì gợi ý đúng gói nâng cấp; nút mua thêm đã ở ngay dải đó', async () => {
    host.plans.mockResolvedValue({ success: true, data: [{ ...readingPlan, changeType: 'Renew' }, { ...familyPlan, changeType: 'Upgrade' }, readsAddOn] });
    const text = allText(await renderQuota(using('Reading', 'Gói Đọc', {}, 24)));
    expect(text).not.toContain('Bạn có thể mua');
    expect(text).toContain('Bạn có thể chọn Nâng cấp ở Gói Đọc Gia đình bên dưới.');
  });

  it('nói rõ lượt AI khi chia sẻ truyện, chỉ khi có gói', async () => {
    const note = 'Chia sẻ truyện lên cộng đồng: tạo tranh và giọng đọc cho bản chia sẻ dùng 1 lượt AI.';
    host.plans.mockResolvedValue({ success: true, data: [readingPlan] });
    expect(allText(await renderQuota(baseQuota))).toContain(note);
    host.reset();
    host.plans.mockResolvedValue({ success: true, data: [] });
    expect(allText(await renderQuota(baseQuota))).not.toContain(note);
  });
});

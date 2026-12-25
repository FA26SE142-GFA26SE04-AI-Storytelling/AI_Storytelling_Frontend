import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MyQuotaDto, SubscriptionPlanDto } from '@/app/types/backendContracts';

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
      confirm: 'bạn đã dùng hết lượt đọc thư viện, nên chu kỳ mới bắt đầu ngay khi thanh toán xong.',
    },
    {
      used: 10,
      nextPlan: null,
      confirm: 'chu kỳ mới bắt đầu sau ngày 15/12/2026, lượt hiện tại giữ nguyên. Nếu dùng hết lượt trước ngày đó, chu kỳ mới sẽ bắt đầu ngay để bé đọc tiếp.',
    },
    {
      used: 24,
      nextPlan: {
        planType: 'Reading',
        planName: 'Gói Đọc',
        startAt: '2026-12-15T12:00:00Z',
        endAt: '2027-01-15T12:00:00Z',
      },
      confirm: 'chu kỳ mới bắt đầu sau ngày 15/1/2027, lượt hiện tại giữ nguyên. Nếu dùng hết lượt trước ngày đó, chu kỳ mới sẽ bắt đầu ngay để bé đọc tiếp.',
    },
  ] as const)('confirms Reading renewal with $used/24 used and nextPlan $nextPlan', async ({ used, nextPlan, confirm }) => {
    host.plans.mockResolvedValue({ success: true, data: [readingPlan] });
    host.confirmDialog.mockResolvedValueOnce(false);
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

    const renew = findRenewButton(tree);
    expect(renew).toBeDefined();
    renew?.();

    expect(host.confirmDialog).toHaveBeenCalledWith(`Gia hạn Gói Đọc (100.000 đ): ${confirm}`);
  });

  it('confirms unlimited Creative renewal without the early-start message', async () => {
    host.confirmDialog.mockResolvedValueOnce(false);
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

    const renew = findRenewButton(tree);
    expect(renew).toBeDefined();
    renew?.();

    const end = new Date(endAt).toLocaleDateString('vi-VN');
    expect(host.confirmDialog).toHaveBeenCalledWith(
      `Gia hạn Gói Sáng tạo (100.000 đ): chu kỳ mới bắt đầu sau ngày ${end}, lượt hiện tại giữ nguyên.`,
    );
  });

  /** Bấm nút mua của `plan` khi đang dùng gói `current`, trả về câu xác nhận. */
  async function confirmText(
    plan: SubscriptionPlanDto, newLimit: number | null, current: 'Reading' | 'Creative',
    currentBenefits: Partial<typeof benefits>, label: string,
  ): Promise<string> {
    host.plans.mockResolvedValue({ success: true, data: [{ ...plan, benefits: { ...planBenefits, weeklyNewLibraryStories: newLimit } }] });
    host.confirmDialog.mockResolvedValueOnce(false);
    const tree = await renderQuota({
      ...baseQuota,
      plan: { planType: current, planName: 'Gói hiện tại', startAt: benefits.newLibraryStoriesPeriodStart, endAt: '2026-12-15T12:00:00Z' },
      benefits: { ...benefits, libraryLimitRule: 'Opens', ...currentBenefits },
      newLibraryStoriesUsed: 1,
    });
    findRenewButton(tree, label)?.();
    expect(host.confirmDialog).toHaveBeenCalledOnce();
    return (host.confirmDialog.mock.calls as unknown as string[][])[0][0];
  }

  it.each([
    ['gia hạn khi đang không giới hạn', creativePlan, 100, 'Creative', { weeklyNewLibraryStories: null }, 'Gia hạn', 'Chu kỳ mới có 100 lượt đọc thư viện, thay vì không giới hạn như hiện tại.'],
    ['gia hạn khi hạn mức giảm', creativePlan, 100, 'Creative', { weeklyNewLibraryStories: 150 }, 'Gia hạn', 'Chu kỳ mới có 100 lượt đọc thư viện, thay vì 150 lượt như hiện tại.'],
    ['chuyển sang gói ít lượt hơn', readingPlan, 60, 'Creative', { weeklyNewLibraryStories: null }, 'Chuyển gói', 'Chu kỳ mới có 60 lượt đọc thư viện, thay vì không giới hạn như hiện tại.'],
    ['nâng cấp mà mất quyền không giới hạn', creativePlan, 100, 'Reading', { weeklyNewLibraryStories: null }, 'Nâng cấp', 'Chu kỳ mới có 100 lượt đọc thư viện, thay vì không giới hạn như hiện tại.'],
  ] as const)('báo lượt đọc giảm: %s', async (_, plan, newLimit, current, currentBenefits, label, expected) => {
    expect(await confirmText(plan, newLimit, current, currentBenefits, label)).toContain(` ${expected}`);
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
      ' Mỗi tháng có 60 lần đọc cho cả nhà (mỗi lần bắt đầu đọc một truyện tính 1 lần), 5 lượt trợ lý viết mỗi ngày, có lộ trình mẫu cho bé.'],
    ['bỏ phần gói không có', { weeklyNewLibraryStories: 60, canCopyRoadmapTemplates: false }, readingPlan,
      ' Mỗi tháng có 60 lần đọc cho cả nhà (mỗi lần bắt đầu đọc một truyện tính 1 lần).'],
    ['không giới hạn lượt đọc, có lượt AI', { weeklyNewLibraryStories: null, writingAssistPerDay: 20 }, creativePlan,
      ' Đọc không giới hạn, 20 lượt trợ lý viết mỗi ngày, có lộ trình mẫu cho bé. Lượt AI chưa dùng không chuyển sang tháng sau.'],
  ] as const)('hộp xác nhận %s', async (_, extra, plan, details) => {
    host.plans.mockResolvedValue({ success: true, data: [{ ...plan, benefits: { ...planBenefits, ...extra } }] });
    host.confirmDialog.mockResolvedValueOnce(false);
    findRenewButton(await renderQuota(baseQuota), 'Đăng ký')?.();
    expect(host.confirmDialog).toHaveBeenCalledWith(
      `Đăng ký ${plan.name} (100.000 đ/tháng). Gói bắt đầu ngay khi thanh toán thành công.${details}`,
    );
  });

  it.each([
    { name: 'reads usage in cycle', period: 'Cycle', used: 12, limit: 60 },
    { name: 'reads usage in week for free', period: 'Week', used: 3, limit: 7 },
  ] as const)('shows $name', async ({ period, used, limit }) => {
    const readBenefits = {
      ...benefits, libraryLimitRule: 'Reads' as const, weeklyNewLibraryStories: limit, newLibraryStoriesPeriod: period,
    };
    const text = allText(await renderQuota({ ...baseQuota, benefits: readBenefits, newLibraryStoriesUsed: used }));
    expect(text).toContain(`Đã đọc ${used}/${limit} lần · làm mới ngày 16/12/2026`);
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
    expect(text).toContain('Truyện mới: 5/24 · làm mới ngày 16/12/2026');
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

    expect(text).toContain('Truyện mới: 5/24 · làm mới ngày 16/12/2026');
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

  it('gộp lượt AI thành một số, tách riêng lượt không hết hạn khi đang có gói', async () => {
    const plan = { planType: 'Creative' as const, planName: 'Gói Sáng tạo', startAt: benefits.newLibraryStoriesPeriodStart, endAt: '2026-12-15T12:00:00Z' };
    const text = allText(await renderQuota({ ...baseQuota, plan, cycleCredits: 2, trialCredits: 1, otherCredits: 2 }));
    expect(text).toContain('Còn 5 lượt');
    expect(text).toContain('Trong đó 3 lượt không hết hạn');
  });

  it('hết lượt AI thì nói rõ, chưa có gói thì không tách lượt', async () => {
    expect(allText(await renderQuota({ ...baseQuota, totalRemaining: 0, cycleCredits: 0 }))).toContain('Truyện AIHết lượt');
    host.reset();
    expect(allText(await renderQuota({ ...baseQuota, trialCredits: 1 }))).not.toContain('không hết hạn');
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

  async function confirmOf(plan: SubscriptionPlanDto, quota: MyQuotaDto, label: string) {
    host.plans.mockResolvedValue({ success: true, data: [plan] });
    host.confirmDialog.mockResolvedValueOnce(false);
    findRenewButton(await renderQuota(quota), label)?.();
    expect(host.confirmDialog).toHaveBeenCalledOnce();
    return (host.confirmDialog.mock.calls as unknown as string[][])[0][0];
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

  it('thứ tự các phần giống nhau khi có gói và khi chưa có gói', async () => {
    for (const quota of [using('Reading', 'Gói Đọc'), baseQuota]) {
      host.reset();
      const tree = await show([readsAddOn, aiAddOn, readingPlan], quota);
      expect(titles(tree)).toEqual(['Gói tháng', 'Gói bổ sung']);
      expect(allText(tree).indexOf('Gói đang dùng')).toBeLessThan(allText(tree).indexOf('Gói tháng'));
    }
  });

  it('có gói thì gói bổ sung nào mua được cũng có nút, gói lượt AI đứng trước', async () => {
    const tree = await show([readsAddOn, aiAddOn, readingPlan], using('Reading', 'Gói Đọc'));
    expect(addOnCards(tree).map(allText)).toEqual(['[hình add-ai]Thêm 1 truyện AI39.000 đMua thêm', '[hình add-reads]Thêm 20 lượt đọc19.000 đMua thêm']);
    expect(allText(tree)).toContain('Mua lẻ khi thiếu lượt. Dùng đến hết gói tháng hiện tại.');
  });

  it('chưa có gói thì gói bổ sung vẫn hiện, lý do chỉ ghi một lần', async () => {
    const tree = await show([readsAddOn, aiAddOn, readingPlan], { ...baseQuota, totalRemaining: 0 });
    expect(addOnCards(tree)).toHaveLength(2);
    expect(allText(tree).split('Đăng ký gói tháng trước để mua thêm.')).toHaveLength(2);
    expect(buyMore(tree)).toHaveLength(0);
    expect(allText(tree)).not.toContain('Mua lẻ khi thiếu lượt');
  });

  it('đang đọc không giới hạn thì nói chưa cần mua lượt đọc, vẫn bán lượt AI', async () => {
    const tree = await show([readsAddOn, aiAddOn], using('Creative', 'Gói Sáng tạo', { weeklyNewLibraryStories: null }));
    const [ai, reads] = addOnCards(tree);
    expect(allText(credit(tree, 'Đọc truyện'))).toBe('Đọc truyệnKhông giới hạn');
    expect(allText(reads)).toContain('Bạn đang đọc không giới hạn, chưa cần mua');
    expect(buyMore(reads)).toHaveLength(0);
    expect(buyMore(ai)).toHaveLength(1);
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
      expect(host.confirmDialog).not.toHaveBeenCalled();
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

  it('thiếu benefits thì cột Đọc truyện không đoán số lượt nhưng vẫn bán gói', async () => {
    const quota = { ...using('Reading', 'Gói Đọc'), benefits: undefined };
    const tree = await show([readsAddOn], quota);
    expect(allText(credit(tree, 'Đọc truyện'))).toBe('Đọc truyện');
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
    expect(await confirmOf({ ...familyPlan, changeType: 'Upgrade' }, using('Reading', 'Gói Đọc'), 'Nâng cấp'))
      .toBe('Nâng lên Gói Đọc Gia đình (89.000 đ): bắt đầu ngay khi thanh toán xong. Số ngày còn lại của Gói Đọc không được quy đổi. Mỗi tháng có 120 lần đọc cho cả nhà (mỗi lần bắt đầu đọc một truyện tính 1 lần), có lộ trình mẫu cho bé.');
  });

  it('chuyển xuống gói rẻ hơn thì bắt đầu sau khi gói hiện tại hết hạn', async () => {
    const text = await confirmOf({ ...readingPlan, changeType: 'Switch' }, using('Reading', 'Gói Đọc Gia đình'), 'Chuyển gói');
    expect(text).toBe(`Chuyển sang Gói Đọc (100.000 đ): bắt đầu sau khi gói hiện tại hết hạn ngày ${new Date('2026-12-15T12:00:00Z').toLocaleDateString('vi-VN')}.`);
  });

  it('đã hết lượt đọc mà chuyển sang Gói Đọc thì gói mới bắt đầu ngay', async () => {
    expect(await confirmOf({ ...readingPlan, changeType: 'Switch' }, using('Reading', 'Gói Đọc Gia đình', {}, 24), 'Chuyển gói'))
      .toBe('Chuyển sang Gói Đọc (100.000 đ): bạn đã dùng hết lượt đọc thư viện, nên gói mới bắt đầu ngay khi thanh toán xong.');
  });

  it('báo trước khi gói mới ít hồ sơ và ít lượt đọc hơn', async () => {
    const next: SubscriptionPlanDto = { ...creativePlan, changeType: 'Upgrade', benefits: { ...planBenefits, maxChildProfiles: 4, weeklyNewLibraryStories: 100 } };
    const text = await confirmOf(next, using('Reading', 'Gói Đọc Gia đình', { weeklyNewLibraryStories: 120, maxChildProfiles: 6 }), 'Nâng cấp');
    expect(text).toContain(' Gói mới có tối đa 4 hồ sơ bé, thay vì 6 như hiện tại.');
    expect(text).toContain(' Chu kỳ mới có 100 lượt đọc thư viện, thay vì 120 lượt như hiện tại.');
  });

  it('hồ sơ do gói mua thêm cộng vào không tính là bị giảm', async () => {
    const next: SubscriptionPlanDto = { ...creativePlan, changeType: 'Renew', benefits: { ...planBenefits, maxChildProfiles: 4 } };
    expect(await confirmOf(next, using('Creative', 'Gói Sáng tạo', { maxChildProfiles: 5, addOnChildProfiles: 1 }), 'Gia hạn')).not.toContain('hồ sơ bé');
  });

  it('không biết gói đang dùng mà Backend báo gia hạn thì không hứa bắt đầu ngay', async () => {
    expect(await confirmOf({ ...readingPlan, changeType: 'Renew' }, baseQuota, 'Mua gói')).toBe('Mua Gói Đọc (100.000 đ).');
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

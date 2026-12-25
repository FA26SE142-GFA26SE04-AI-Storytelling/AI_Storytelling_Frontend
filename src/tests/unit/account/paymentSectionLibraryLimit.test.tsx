import { isValidElement, type ReactNode } from 'react';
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
}));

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
    return findRenewButton(tree.props.children, label);
  }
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

  it.each([readingPlan, creativePlan])('thẻ $name ghi trợ lý viết và lộ trình mẫu theo cấu hình', async (plan) => {
    host.plans.mockResolvedValue({ success: true, data: [{ ...plan, benefits: { ...planBenefits, writingAssistPerDay: 20 } }] });
    const text = allText(await renderQuota(baseQuota));
    expect(text).toContain('20 lượt trợ lý viết mỗi ngày');
    expect(text).toContain('Dùng lộ trình mẫu cho bé');
  });

  it.each([readingPlan, creativePlan])('thẻ $name không ghi quyền lợi mà gói không có', async (plan) => {
    host.plans.mockResolvedValue({ success: true, data: [{ ...plan, benefits: { ...planBenefits, canCopyRoadmapTemplates: false } }] });
    const text = allText(await renderQuota(baseQuota));
    expect(text).not.toContain('trợ lý viết');
    expect(text).not.toContain('Dùng lộ trình mẫu cho bé');
  });

  it.each([
    { name: 'reads usage in cycle', period: 'Cycle', used: 12, limit: 60, wording: 'trong chu kỳ' },
    { name: 'reads usage in week for free', period: 'Week', used: 3, limit: 7, wording: 'trong tuần' },
  ] as const)('shows $name', async ({ period, used, limit, wording }) => {
    const readBenefits = {
      ...benefits, libraryLimitRule: 'Reads' as const, weeklyNewLibraryStories: limit, newLibraryStoriesPeriod: period,
    };
    const text = allText(await renderQuota({ ...baseQuota, benefits: readBenefits, newLibraryStoriesUsed: used }));
    expect(text).toContain(`Lượt đọc thư viện: ${used}/${limit} ${wording} · làm mới ngày 16/12/2026`);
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
    const readBenefits = { ...benefits, libraryLimitRule: 'Reads' as const, weeklyNewLibraryStories: null };
    const text = allText(await renderQuota({ ...baseQuota, benefits: readBenefits, newLibraryStoriesUsed: 12 }));
    expect(text).toContain('Lượt đọc thư viện: không giới hạn');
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
    expect(text).toContain('Lượt đọc thư viện: 24/24 trong chu kỳ');
  });

  it('shows the Opens wording on the Reading card', async () => {
    host.plans.mockResolvedValue({
      success: true,
      data: [{ ...readingPlan, benefits: { ...planBenefits, libraryLimitRule: 'Opens' } }],
    });

    expect(allText(await renderQuota(baseQuota))).toContain(
      '24 lượt đọc thư viện mỗi chu kỳ (mỗi lần bắt đầu đọc một truyện tính 1 lượt)',
    );
  });

  it('keeps new-story wording for NewStories rule', async () => {
    const legacyBenefits = { ...benefits, libraryLimitRule: 'NewStories' as const };
    const text = allText(await renderQuota({ ...baseQuota, benefits: legacyBenefits, newLibraryStoriesUsed: 5 }));
    expect(text).toContain('Truyện thư viện mới: 5/24 trong chu kỳ · làm mới ngày 16/12/2026');
  });

  it('plan card shows 60 reads per cycle', async () => {
    host.plans.mockResolvedValue({
      success: true,
      data: [{ ...readingPlan, benefits: { ...planBenefits, weeklyNewLibraryStories: 60 } }],
    });
    expect(allText(await renderQuota(baseQuota))).toContain('60 lượt đọc thư viện mỗi chu kỳ (mỗi lần bắt đầu đọc một truyện tính 1 lượt)');
  });

  it('shows the configured cycle library limit on the Reading card', async () => {
    host.plans.mockResolvedValue({ success: true, data: [{ ...readingPlan, benefits: planBenefits }] });
    const text = allText(await renderQuota(baseQuota));

    expect(text).toContain('24 lượt đọc thư viện mỗi chu kỳ (mỗi lần bắt đầu đọc một truyện tính 1 lượt)');
    expect(text).not.toContain('Đọc không giới hạn thư viện công khai');
  });

  it('shows unlimited library access on the Creative card with a null limit', async () => {
    host.plans.mockResolvedValue({
      success: true,
      data: [{ ...creativePlan, benefits: { ...planBenefits, weeklyNewLibraryStories: null } }],
    });
    const text = allText(await renderQuota(baseQuota));

    expect(text).toContain('Đọc không giới hạn thư viện công khai');
    expect(text).not.toContain('Mọi quyền lợi của Gói Đọc');
  });

  it.each([readingPlan, creativePlan])('shows the configured profile limit on $name', async (plan) => {
    host.plans.mockResolvedValue({ success: true, data: [{ ...plan, benefits: planBenefits }] });
    const text = allText(await renderQuota(baseQuota));

    expect(text).toContain('Tối đa 3 hồ sơ bé');
    expect(text).not.toContain('Tối đa 4 hồ sơ bé');
  });

  it.each([
    { plan: readingPlan, libraryText: 'Đọc không giới hạn thư viện công khai' },
    { plan: creativePlan, libraryText: 'Mọi quyền lợi của Gói Đọc' },
  ])('uses the fallback benefits for $plan.name when benefits are omitted', async ({ plan, libraryText }) => {
    host.plans.mockResolvedValue({ success: true, data: [plan] });
    const text = allText(await renderQuota(baseQuota));

    expect(text).toContain(libraryText);
    expect(text).toContain('Tối đa 4 hồ sơ bé');
  });

  it('falls back to new-story wording without rule', async () => {
    const text = allText(await renderQuota({ ...baseQuota, benefits, newLibraryStoriesUsed: 5 }));

    expect(text).toContain('Truyện thư viện mới: 5/24 trong chu kỳ · làm mới ngày 16/12/2026');
  });

  it('shows weekly wording for free tier', async () => {
    const text = allText(await renderQuota({
      ...baseQuota,
      benefits: { ...benefits, weeklyNewLibraryStories: 3, newLibraryStoriesPeriod: 'Week' },
      newLibraryStoriesUsed: 0,
    }));

    expect(text).toContain('Truyện thư viện mới: 0/3 trong tuần');
  });

  it('shows unlimited when limit is null', async () => {
    const text = allText(await renderQuota({
      ...baseQuota,
      benefits: { ...benefits, weeklyNewLibraryStories: null },
      newLibraryStoriesUsed: 5,
    }));

    expect(text).toContain('Truyện thư viện mới: không giới hạn');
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
      expect(text).not.toContain('Truyện thư viện mới');
    }
  });

  it('labels cycle credits with the current plan name', async () => {
    const text = allText(await renderQuota({
      ...baseQuota,
      plan: {
        planType: 'Creative',
        planName: 'Gói Sáng tạo',
        startAt: benefits.newLibraryStoriesPeriodStart,
        endAt: benefits.newLibraryStoriesResetsAt,
      },
      cycleCredits: 4,
    }));

    expect(text).toContain('Kèm Gói Sáng tạo: 4');
    expect(text).not.toContain('Gói tháng: 4');
  });

  it('labels cycle credits as monthly when there is no current plan', async () => {
    const text = allText(await renderQuota({ ...baseQuota, cycleCredits: 2 }));

    expect(text).toContain('Kèm gói tháng: 2');
  });

  it('keeps the add-on credit label', async () => {
    const text = allText(await renderQuota({ ...baseQuota, addOnCredits: 2 }));

    expect(text).toContain('Gói bổ sung: 2');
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

  it('tách gói tháng và gói mua thêm thành hai nhóm', async () => {
    host.plans.mockResolvedValue({ success: true, data: [readsAddOn, readingPlan] });
    const text = allText(await renderQuota(baseQuota));
    const order = ['Gói tháng', 'Đọc không giới hạn thư viện công khai', 'Mua thêm', 'Thêm 20 lượt đọc thư viện trong chu kỳ'].map((part) => text.indexOf(part));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('không có gói mua thêm thì không hiện nhóm đó', async () => {
    host.plans.mockResolvedValue({ success: true, data: [readingPlan] });
    expect(allText(await renderQuota(baseQuota))).not.toContain('Mua thêm');
  });

  it('lên gói cùng loại giá cao hơn là nâng cấp, ghi đúng tên gói đang dùng', async () => {
    expect(await confirmOf({ ...familyPlan, changeType: 'Upgrade' }, using('Reading', 'Gói Đọc'), 'Nâng cấp'))
      .toBe('Nâng lên Gói Đọc Gia đình (89.000 đ): bắt đầu ngay khi thanh toán xong. Số ngày còn lại của Gói Đọc không được quy đổi.');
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

  it('hết lượt đọc thì gợi ý gói mua thêm và đúng gói nâng cấp', async () => {
    host.plans.mockResolvedValue({ success: true, data: [{ ...readingPlan, changeType: 'Renew' }, { ...familyPlan, changeType: 'Upgrade' }, readsAddOn] });
    const text = allText(await renderQuota(using('Reading', 'Gói Đọc', {}, 24)));
    expect(text).toContain('Bạn có thể mua Thêm lượt đọc bên dưới.');
    expect(text).toContain('Bạn có thể chọn Nâng cấp ở Gói Đọc Gia đình bên dưới.');
  });

  it('gói mua thêm đang khóa thì không gợi ý', async () => {
    host.plans.mockResolvedValue({ success: true, data: [{ ...readsAddOn, isPurchasable: false }] });
    expect(allText(await renderQuota({ ...baseQuota, benefits, newLibraryStoriesUsed: 24 }))).not.toContain('Bạn có thể mua');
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

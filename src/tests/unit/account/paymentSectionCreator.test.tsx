import { isValidElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  CreatorQuotaDto,
  MyQuotaDto,
  PagedResult,
  PaymentTransactionDto,
  SubscriptionPlanDto,
} from '@/app/types/backendContracts';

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

type Node = import('react').ReactElement<Record<string, unknown>>;

function nodes(tree: ReactNode, predicate: (node: Node) => boolean): Node[] {
  if (Array.isArray(tree)) return tree.flatMap((child) => nodes(child, predicate));
  if (!isValidElement<Record<string, unknown>>(tree)) return [];
  if (typeof tree.type === 'function') {
    const rendered = (tree.type as (props: unknown) => ReactNode)(tree.props);
    return [
      ...(predicate(tree as Node) ? [tree as Node] : []),
      ...nodes(rendered, predicate),
    ];
  }
  return [
    ...(predicate(tree as Node) ? [tree as Node] : []),
    ...nodes(tree.props.children as ReactNode, predicate),
  ];
}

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

function click(node: Node) {
  (node.props.onClick as () => void)();
}

const tick = async () => {
  await Promise.resolve();
  await Promise.resolve();
};

function render(audience?: 'parent' | 'creator') {
  host.begin();
  const tree = PaymentSection(audience !== undefined ? { audience } : {});
  host.commit();
  return tree;
}

const creatorQuotaData: CreatorQuotaDto = {
  aiCredits: {
    monthlyAllowance: 5,
    monthlyRemaining: 3,
    purchasedRemaining: 4,
    otherRemaining: 0,
    totalRemaining: 7,
  },
  submitCredits: {
    monthlyAllowance: 2,
    monthlyRemaining: 2,
    purchasedRemaining: 0,
    otherRemaining: 0,
    totalRemaining: 2,
  },
  monthlyAllowanceResetsAt: '2026-12-01T00:00:00Z',
};

const creatorPlan: SubscriptionPlanDto = {
  id: 9,
  name: 'Gói Creator',
  planType: 'CreatorPack',
  priceVnd: 50000,
  aiCredits: 10,
  submitCredits: 5,
  audience: 'Creator',
  isPurchasable: true,
  lockedReason: null,
};

const parentPlan: SubscriptionPlanDto = {
  id: 1,
  name: 'Gói Sáng tạo',
  planType: 'Creative',
  priceVnd: 100000,
  aiCredits: 30,
  submitCredits: 0,
  audience: 'Parent',
  isPurchasable: true,
  lockedReason: null,
};

const transactionsData: PagedResult<PaymentTransactionDto> = {
  items: [],
  pageIndex: 1,
  pageSize: 10,
  totalCount: 0,
  totalPages: 1,
  hasPreviousPage: false,
  hasNextPage: false,
};

const myQuotaData: MyQuotaDto = {
  plan: null,
  nextPlan: null,
  totalRemaining: 5,
  cycleCredits: 5,
  addOnCredits: 0,
  trialCredits: 0,
  otherCredits: 0,
};

const createdTx: PaymentTransactionDto = {
  planId: 1, planType: 'CreatorPack', paidAt: null, sepayTransactionId: null,
  id: 99,
  planName: 'Gói Creator',
  amount: 50000,
  transactionCode: 'TX99',
  status: 'Pending',
  createdAt: '2026-11-11T00:00:00Z',
  expiresAt: '2026-11-11T00:15:00Z',
  qrCodeUrl: '',
};

describe('PaymentSection for Creator', () => {
  beforeEach(() => {
    host.creatorQuota.mockResolvedValue({ success: true, message: '', data: creatorQuotaData });
    host.myQuota.mockResolvedValue({ success: true, message: '', data: myQuotaData });
    host.plans.mockResolvedValue({ success: true, message: '', data: [creatorPlan, parentPlan] });
    host.myTransactions.mockResolvedValue({ success: true, message: '', data: transactionsData });
    host.create.mockResolvedValue({ success: true, message: '', data: createdTx });
    host.confirmDialog.mockResolvedValue(true);
  });

  afterEach(() => {
    host.reset();
    vi.clearAllMocks();
  });

  it('loads creator quota, displays quota info, and filters out parent plans when audience is creator', async () => {
    render('creator');
    await tick();
    const tree = render('creator');

    expect(host.creatorQuota).toHaveBeenCalled();
    expect(host.myQuota).not.toHaveBeenCalled();

    const text = allText(tree);
    expect(text).toContain('Gói và lượt');
    expect(text).toContain('Lượt tạo truyện AI');
    expect(text).toContain('Lượt gửi duyệt');
    expect(text).toContain('Tháng này: 3/5');
    expect(text).toContain('Đã mua, không hết hạn: 4');
    expect(text).toContain('Hạn mức tháng làm mới ngày');
    expect(text).not.toContain('Gói Sáng tạo');
  });

  const monthlyPlan: SubscriptionPlanDto = {
    ...creatorPlan, id: 7, planType: 'CreatorMonthly', priceVnd: 129000, aiCredits: 3, submitCredits: 10, changeType: 'New',
  };
  const submitPlan: SubscriptionPlanDto = { ...monthlyPlan, id: 8, name: 'Gói Gửi duyệt', priceVnd: 49000, aiCredits: 0, submitCredits: 20 };
  const submitAddOn: SubscriptionPlanDto = {
    ...creatorPlan, id: 11, name: 'Thêm lượt gửi duyệt', planType: 'AddOn', priceVnd: 19000, aiCredits: 0, submitCredits: 5,
    isPurchasable: false, lockedReason: 'Cần đang có gói tháng.',
  };
  const plan = { planType: 'CreatorMonthly' as const, planName: 'Gói Creator', startAt: '2026-11-15T12:00:00Z', endAt: '2026-12-15T12:00:00Z' };

  async function show(plans: SubscriptionPlanDto[], quota: CreatorQuotaDto = creatorQuotaData) {
    host.plans.mockResolvedValue({ success: true, message: '', data: plans });
    host.creatorQuota.mockResolvedValue({ success: true, message: '', data: quota });
    render('creator');
    await tick();
    return render('creator');
  }
  const cardOf = (tree: ReactNode, name: string) =>
    nodes(tree, (node) => node.type === 'article').find((node) => allText(node).startsWith(name)) as Node;
  async function confirmOf(tree: ReactNode, name: string) {
    click(nodes(cardOf(tree, name), (node) => node.type === 'button')[0]);
    await tick();
    return (host.confirmDialog.mock.calls as unknown as string[][])[0][0];
  }

  it('hiện gói tháng và gói mua thêm của Creator, bỏ gói mua một lần', async () => {
    const tree = await show([monthlyPlan, submitPlan, submitAddOn, { ...creatorPlan, name: 'Gói cũ' }, parentPlan]);
    const text = allText(tree);
    expect(nodes(tree, (node) => node.type === 'article')).toHaveLength(3);
    expect(text).not.toContain('Gói cũ');
    for (const gone of ['Lượt mua không hết hạn', 'Chỉ trừ sau khi dùng hết lượt miễn phí của tháng', 'trợ lý viết', 'Chia sẻ truyện lên cộng đồng']) {
      expect(text).not.toContain(gone);
    }

    const monthly = allText(cardOf(tree, 'Gói Creator'));
    for (const line of ['129.000', '/ tháng', '3 lượt tạo truyện AI mỗi tháng', '10 lượt gửi duyệt mỗi tháng', 'Lượt chưa dùng hết hạn cùng gói', 'Đăng ký']) {
      expect(monthly).toContain(line);
    }
    const submit = allText(cardOf(tree, 'Gói Gửi duyệt'));
    expect(submit).toContain('20 lượt gửi duyệt mỗi tháng');
    expect(submit).not.toContain('tạo truyện AI');

    const addOn = cardOf(tree, 'Thêm lượt gửi duyệt');
    expect(allText(addOn)).toContain('Thêm 5 lượt gửi duyệt');
    expect(allText(addOn)).toContain('/ lần mua');
    expect(allText(addOn)).toContain('Cần đang có gói tháng.');
    expect(nodes(addOn, (node) => node.type === 'button')[0].props.disabled).toBe(true);
  });

  it('Backend cũ chỉ trả gói mua một lần thì vẫn mua được', async () => {
    const tree = await show([creatorPlan, parentPlan]);
    expect(allText(cardOf(tree, 'Gói Creator'))).toContain('+10 lượt tạo truyện AI');
    expect(await confirmOf(tree, 'Gói Creator')).toBe('Mua Gói Creator (50.000 đ): thêm 10 lượt tạo truyện AI và 5 lượt gửi duyệt, không hết hạn.');
  });

  it('chưa có gói thì đăng ký', async () => {
    const tree = await show([monthlyPlan]);
    expect(allText(tree)).toContain('Miễn phí');
    expect(await confirmOf(tree, 'Gói Creator')).toBe('Đăng ký Gói Creator (129.000 đ/tháng). Gói bắt đầu ngay khi thanh toán thành công.');
  });

  it('đang có gói thì gia hạn nối sau, không nhắc lượt đọc thư viện', async () => {
    const day = new Date(plan.endAt).toLocaleDateString('vi-VN');
    const tree = await show([{ ...monthlyPlan, changeType: 'Renew' }], { ...creatorQuotaData, plan, nextPlan: null });
    expect(allText(tree)).toContain(`Đến ${day}`);
    expect(await confirmOf(tree, 'Gói Creator')).toBe(`Gia hạn Gói Creator (129.000 đ): chu kỳ mới bắt đầu sau ngày ${day}, lượt hiện tại giữ nguyên.`);
  });

  it('từ Gói Gửi duyệt lên Gói Creator là nâng cấp', async () => {
    const tree = await show([{ ...monthlyPlan, changeType: 'Upgrade' }], { ...creatorQuotaData, plan: { ...plan, planName: 'Gói Gửi duyệt' }, nextPlan: null });
    expect(await confirmOf(tree, 'Gói Creator')).toBe('Nâng lên Gói Creator (129.000 đ): bắt đầu ngay khi thanh toán xong. Số ngày còn lại của Gói Gửi duyệt không được quy đổi.');
  });

  it('tách lượt theo nguồn, ẩn phần bằng 0, và hiện gói kế tiếp', async () => {
    const tree = await show([monthlyPlan], {
      ...creatorQuotaData,
      aiCredits: { monthlyAllowance: 1, monthlyRemaining: 1, planRemaining: 3, addOnRemaining: 1, purchasedRemaining: 6, otherRemaining: 2, totalRemaining: 13 },
      submitCredits: { monthlyAllowance: 5, monthlyRemaining: 0, planRemaining: 0, addOnRemaining: 0, purchasedRemaining: 0, otherRemaining: 0, totalRemaining: 0 },
      plan,
      nextPlan: { ...plan, planName: 'Gói Gửi duyệt', startAt: plan.endAt, endAt: '2027-01-15T12:00:00Z' },
    });
    const text = allText(tree);
    for (const part of ['Tháng này: 1/1', 'Trong gói: 3', 'Mua thêm: 1', 'Đã mua, không hết hạn: 6', 'Khác: 2', 'Tháng này: 0/5', 'Tiếp theo: Gói Gửi duyệt từ']) {
      expect(text).toContain(part);
    }
    expect(text).not.toContain('Trong gói: 0');
  });

  it('Backend cũ chưa trả lượt theo gói thì không hiện NaN hay undefined', async () => {
    expect(allText(await show([creatorPlan]))).not.toMatch(/NaN|undefined|Trong gói|Mua thêm:/);
  });

  it('calls myQuota and does not call creatorQuota when audience is default (parent)', async () => {
    render();
    await tick();

    expect(host.myQuota).toHaveBeenCalled();
    expect(host.creatorQuota).not.toHaveBeenCalled();
  });
});

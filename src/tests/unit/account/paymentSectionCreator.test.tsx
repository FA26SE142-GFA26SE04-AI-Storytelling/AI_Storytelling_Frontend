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

const access = vi.hoisted(() => ({ ready: true, hidden: [] as string[] }));
vi.mock('@/app/features/staff/staffAccess', () => ({
  useAccessLookup: () => (code: string) => ({ state: access.hidden.includes(code) ? 'Hidden' : 'Allowed', reason: null }),
  useAccessReady: () => access.ready,
}));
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
  prefersReducedMotion: () => true,
}));

vi.mock('@/app/services/notificationRealtime', () => ({ subscribeNotifications: () => () => {} }));

// PlanArt dùng Frog (có hook riêng) nên chỉ kiểm loại hình ở đây; hình thật kiểm trong planArt.test.
vi.mock('@/app/features/account/PlanArt', () => ({ default: ({ kind }: { kind: string }) => `[hình ${kind}]` }));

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
    Object.assign(access, { ready: true, hidden: [] });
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
    expect(text).toContain('Truyện AICòn 7 lượt');
    expect(text).toContain('Gửi duyệtCòn 2 lượt');
    expect(text).toContain('Miễn phí tháng này: 3/5');
    expect(text).toContain('Đã mua, không hết hạn: 4');
    expect(text).toContain('Lượt miễn phí làm mới ngày');
    expect(text).not.toContain('Gói Sáng tạo');
  });

  const monthlyPlan: SubscriptionPlanDto = {
    ...creatorPlan, id: 7, planType: 'CreatorMonthly', priceVnd: 129000, aiCredits: 3, submitCredits: 10, changeType: 'New',
  };
  const submitPlan: SubscriptionPlanDto = { ...monthlyPlan, id: 8, name: 'Gói Gửi duyệt', priceVnd: 49000, aiCredits: 0, submitCredits: 20 };
  const aiAddOn: SubscriptionPlanDto = { ...creatorPlan, id: 10, name: 'Thêm lượt AI', planType: 'AddOn', priceVnd: 39000, aiCredits: 1, submitCredits: 0 };
  const submitAddOn: SubscriptionPlanDto = {
    ...creatorPlan, id: 11, name: 'Thêm lượt gửi duyệt', planType: 'AddOn', priceVnd: 19000, aiCredits: 0, submitCredits: 5,
    isPurchasable: false, lockedReason: 'Cần đang có gói tháng.',
  };
  const plan = { planType: 'CreatorMonthly' as const, planName: 'Gói Creator', startAt: '2026-11-15T12:00:00Z', endAt: '2026-12-15T12:00:00Z' };
  const day = new Date(plan.endAt).toLocaleDateString('vi-VN');
  const empty = { monthlyAllowance: 5, monthlyRemaining: 0, purchasedRemaining: 0, otherRemaining: 0, totalRemaining: 0 };

  async function show(plans: SubscriptionPlanDto[], quota: CreatorQuotaDto = creatorQuotaData) {
    host.plans.mockResolvedValue({ success: true, message: '', data: plans });
    host.creatorQuota.mockResolvedValue({ success: true, message: '', data: quota });
    render('creator');
    await tick();
    return render('creator');
  }
  const cards = (tree: ReactNode) => nodes(tree, (node) => node.type === 'article');
  const cardOf = (tree: ReactNode, name: string) =>
    cards(tree).find((node) => nodes(node, (child) => child.type === 'h5' && allText(child) === name).length > 0) as Node;
  const addOns = (tree: ReactNode) => nodes(tree, (node) => node.type === 'li' && String(node.props.className).startsWith('pp-addon'));
  const buttons = (tree: ReactNode) => nodes(tree, (node) => node.type === 'button');
  const topUps = (tree: ReactNode) => buttons(tree).filter((node) => String(node.props['aria-label']).startsWith('Xem gói bổ sung')).map((node) => node.props['aria-label']);
  const component = (tree: ReactNode, name: string) => nodes(tree, (node) => typeof node.type === 'function' && node.type.name === name)[0];
  /** Hộp xác nhận đang mở, sau khi vẽ lại trang. */
  const openBox = () => component(render('creator'), 'PlanConfirm');
  /** Bấm nút mua trên thẻ, trả về hộp xác nhận vừa mở. */
  function confirmOf(tree: ReactNode, name: string) {
    click(buttons(cardOf(tree, name))[0]);
    const box = openBox();
    expect(host.confirmDialog).not.toHaveBeenCalled();
    expect(host.create).not.toHaveBeenCalled();
    return box;
  }

  it('hiện gói đang dùng, gói tháng rồi gói bổ sung; bỏ gói mua một lần', async () => {
    const tree = await show([submitAddOn, aiAddOn, monthlyPlan, submitPlan, { ...creatorPlan, name: 'Gói cũ' }, parentPlan]);
    const text = allText(tree);
    expect(text).toMatch(/Gói đang dùng.*Gói tháng.*Gói bổ sung.*Lịch sử giao dịch/);
    expect(cards(tree)).toHaveLength(2);
    for (const gone of ['Gói cũ', 'bé', 'lần đọc', 'cả nhà', 'nhà mình', 'Tranh và giọng đọc', 'trợ lý viết']) expect(text).not.toContain(gone);

    const monthly = allText(cardOf(tree, 'Gói Creator'));
    for (const line of ['[hình create]', 'Viết truyện cùng AI', '129.000 đ / tháng', '3 truyện AI mỗi tháng', '10 lượt gửi duyệt mỗi tháng', 'Lượt chưa dùng hết hạn cùng gói', 'Đăng ký']) {
      expect(monthly).toContain(line);
    }
    const submit = allText(cardOf(tree, 'Gói Gửi duyệt'));
    for (const line of ['[hình submit]', '20 lượt gửi duyệt mỗi tháng', 'Không kèm truyện AI']) expect(submit).toContain(line);

    // Chưa có gói tháng vẫn thấy gói bổ sung, kèm lý do thay cho nút.
    const [ai, submits] = addOns(tree);
    expect(allText(ai)).toContain('Thêm 1 truyện AI');
    expect(allText(submits)).toContain('[hình add-submits]Thêm 5 lượt gửi duyệt19.000 đCần đang có gói tháng.');
    expect(buttons(submits)).toHaveLength(0);
  });

  it('gói tháng bị khóa thì tắt nút và ghi lý do', async () => {
    const card = cardOf(await show([{ ...monthlyPlan, isPurchasable: false, lockedReason: 'Đã trả trước chu kỳ sau.' }]), 'Gói Creator');
    expect(buttons(card)[0].props.disabled).toBe(true);
    expect(allText(card)).toContain('Đã trả trước chu kỳ sau.');
  });

  it.each([['Backend mới', 'Renew', 'Upgrade'], ['Backend cũ', undefined, undefined]] as const)('chỉ gói đang dùng có nhãn: %s', async (_, own, other) => {
    const tree = await show([{ ...submitPlan, changeType: own }, { ...monthlyPlan, changeType: other }], { ...creatorQuotaData, plan: { ...plan, planName: 'Gói Gửi duyệt' } });
    expect(cards(tree).filter((node) => allText(node).includes('Đang dùng')).map((node) => node.props.className)).toEqual(['pp-card submit current']);
  });

  it('hết lượt thì mời mua thêm đúng loại đang bán, bấm không mua gì', async () => {
    const out = { ...creatorQuotaData, aiCredits: empty, submitCredits: empty, plan };
    const both = await show([monthlyPlan, aiAddOn, { ...submitAddOn, isPurchasable: true, lockedReason: null }], out);
    expect(allText(both)).toContain('Truyện AIHết lượt');
    expect(topUps(both)).toEqual(['Xem gói bổ sung cho Truyện AI', 'Xem gói bổ sung cho Gửi duyệt']);
    host.reset();
    expect(topUps(await show([monthlyPlan, { ...submitAddOn, isPurchasable: true, lockedReason: null }], out))).toEqual(['Xem gói bổ sung cho Gửi duyệt']);
    host.reset();
    expect(topUps(await show([monthlyPlan, submitAddOn], out))).toEqual([]);
    host.reset();
    expect(topUps(await show([monthlyPlan, aiAddOn], { ...creatorQuotaData, plan }))).toEqual([]);
    expect(host.create).not.toHaveBeenCalled();
  });

  it('Backend cũ chỉ trả gói mua một lần thì vẫn mua được', async () => {
    const tree = await show([creatorPlan, parentPlan]);
    const card = allText(cardOf(tree, 'Gói Creator'));
    expect(card).toContain('+10 lượt tạo truyện AI');
    expect(card).toContain('50.000 đ / lần mua');
    expect(allText(tree)).not.toContain('Gói tháng');
    const box = allText(confirmOf(tree, 'Gói Creator'));
    for (const part of ['Mua gói', '50.000 đ / lần mua', 'Dùng ngay khi thanh toán xong', 'Lượt không hết hạn', '+10 lượt tạo truyện AI', '+5 lượt gửi duyệt']) expect(box).toContain(part);
  });

  it('chưa có gói thì đăng ký; trả tiền mới tạo giao dịch', async () => {
    const tree = await show([monthlyPlan]);
    expect(allText(tree)).toContain('Miễn phí');
    const box = confirmOf(tree, 'Gói Creator');
    const text = allText(box);
    for (const part of ['[hình create]', 'Đăng kýGói Creator129.000 đ / tháng', 'Dùng ngay khi thanh toán xong', '3 truyện AI mỗi tháng', '10 lượt gửi duyệt mỗi tháng']) expect(text).toContain(part);
    (box.props.onPay as () => void)();
    await tick();
    expect(host.create).toHaveBeenCalledExactlyOnceWith(7, 1);
  });

  it('đóng hộp xác nhận thì không tạo giao dịch', async () => {
    const box = confirmOf(await show([monthlyPlan]), 'Gói Creator');
    (box.props.onClose as () => void)();
    expect(openBox()).toBeUndefined();
    expect(host.create).not.toHaveBeenCalled();
  });

  it('đang có gói thì gia hạn nối sau, không nhắc lượt đọc thư viện', async () => {
    const tree = await show([{ ...monthlyPlan, changeType: 'Renew' }], { ...creatorQuotaData, plan, nextPlan: null });
    expect(allText(tree)).toContain('Dùng đến 15/12/2026');
    const text = allText(confirmOf(tree, 'Gói Creator'));
    expect(text).toContain(`Gia hạnGói Creator129.000 đ`);
    expect(text).toContain(`Bắt đầu từ ${day}Lượt hiện tại giữ nguyên đến ngày đó.`);
    expect(text).not.toContain('đọc');
  });

  it('từ Gói Gửi duyệt lên Gói Creator là nâng cấp', async () => {
    const tree = await show([{ ...monthlyPlan, changeType: 'Upgrade' }], { ...creatorQuotaData, plan: { ...plan, planName: 'Gói Gửi duyệt' }, nextPlan: null });
    const text = allText(confirmOf(tree, 'Gói Creator'));
    expect(text).toContain('Nâng cấpGói Creator');
    expect(text).toContain('Dùng ngay khi thanh toán xongSố ngày còn lại của Gói Gửi duyệt không được quy đổi');
  });

  it('từ Gói Creator xuống Gói Gửi duyệt là chuyển gói', async () => {
    const tree = await show([{ ...submitPlan, changeType: 'Switch' }], { ...creatorQuotaData, plan, nextPlan: null });
    const text = allText(confirmOf(tree, 'Gói Gửi duyệt'));
    expect(text).toContain('[hình submit]');
    expect(text).toContain(`Bắt đầu từ ${day}Gói hiện tại vẫn dùng đến ngày đó`);
  });

  it('mua nhiều gói bổ sung thì gửi đúng số lượng', async () => {
    const many = { ...submitAddOn, isPurchasable: true, lockedReason: null, maxQuantity: 5, quantityDiscounts: [{ minQuantity: 3, discountPercent: 10 }] };
    const tree = await show([{ ...monthlyPlan, changeType: 'Renew' }, many], { ...creatorQuotaData, plan });
    expect(allText(tree)).toContain('Mua nhiều được giảm giá.');
    (component(tree, 'AddOnCard').props.onBuy as (p: SubscriptionPlanDto, n: number) => void)(many, 3);
    const box = openBox();
    const text = allText(box);
    for (const part of ['[hình add-submits]', 'Thêm 15 lượt gửi duyệt', '51.000 đ', `Hết hạn cùng gói ngày ${day}`]) expect(text).toContain(part);
    (box.props.onPay as () => void)();
    await tick();
    expect(host.create).toHaveBeenCalledExactlyOnceWith(11, 3);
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
    for (const part of ['Miễn phí tháng này: 1/1', 'Trong gói: 3', 'Mua thêm: 1', 'Đã mua, không hết hạn: 6', 'Khác: 2', 'Miễn phí tháng này: 0/5', 'Tiếp theo: Gói Gửi duyệt từ']) {
      expect(text).toContain(part);
    }
    expect(text).not.toContain('Trong gói: 0');
  });

  it('Backend cũ chưa trả lượt theo gói thì không hiện NaN hay undefined', async () => {
    expect(allText(await show([creatorPlan]))).not.toMatch(/NaN|undefined|Trong gói|Mua thêm:/);
  });

  it('chưa tải được lượt thì báo, vẫn bán gói nhưng không hứa ngày bắt đầu', async () => {
    host.creatorQuota.mockResolvedValue({ success: false, message: 'Lỗi mạng', data: null });
    host.plans.mockResolvedValue({ success: true, message: '', data: [{ ...monthlyPlan, changeType: 'Renew' }] });
    render('creator');
    await tick();
    const tree = render('creator');
    expect(allText(tree)).toContain('Chưa tải được lượt của bạn. Hãy tải lại trang.');
    const text = allText(confirmOf(tree, 'Gói Creator'));
    expect(text).toContain('Mua góiGói Creator');
    expect(text).not.toMatch(/Bắt đầu|Dùng ngay/);
  });

  it('thiếu quyền xem lượt: không gọi API, không báo lỗi, vẫn bán gói nhưng không hứa ngày bắt đầu', async () => {
    access.hidden = ['quota.creator.view'];
    const tree = await show([{ ...monthlyPlan, changeType: 'Renew' }]);
    const text = allText(tree);
    expect(host.creatorQuota).not.toHaveBeenCalled();
    expect(host.showToast).not.toHaveBeenCalled();
    expect(text).not.toContain('Chưa tải được lượt của bạn');
    expect(text).not.toContain('Gói đang dùng');
    const box = allText(confirmOf(tree, 'Gói Creator'));
    expect(box).toContain('Mua góiGói Creator');
    expect(box).not.toMatch(/Bắt đầu|Dùng ngay/);
  });

  it('quyền tải xong sau khi mở trang: chờ rồi gọi mỗi API một lần', async () => {
    access.ready = false;
    await show([monthlyPlan]);
    expect(host.creatorQuota).not.toHaveBeenCalled();
    expect(host.plans).not.toHaveBeenCalled();
    access.ready = true;
    await show([monthlyPlan]);
    expect(host.creatorQuota).toHaveBeenCalledTimes(1);
    expect(host.plans).toHaveBeenCalledTimes(1);
  });

  it('phụ huynh không phải tải lại gói khi quyền tải xong', async () => {
    access.ready = false;
    render('parent');
    await tick();
    Object.assign(access, { ready: true, hidden: ['quota.creator.view'] });
    render('parent');
    await tick();
    expect(host.plans).toHaveBeenCalledTimes(1);
    expect(host.myQuota).toHaveBeenCalledTimes(1);
  });

  it('không có gói nào đang bán thì báo rõ', async () => {
    expect(allText(await show([parentPlan]))).toContain('Hiện chưa có gói nào đang bán.');
  });

  it('calls myQuota and does not call creatorQuota when audience is default (parent)', async () => {
    render();
    await tick();

    expect(host.myQuota).toHaveBeenCalled();
    expect(host.creatorQuota).not.toHaveBeenCalled();
  });
});

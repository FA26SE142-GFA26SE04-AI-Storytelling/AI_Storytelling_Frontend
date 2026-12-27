import { readFileSync } from 'node:fs';
import { isValidElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Host giả chạy useState đồng bộ trong Node để gọi lại component sau mỗi thao tác.
const host = vi.hoisted(() => {
  const slots: { value: unknown }[] = [];
  let cursor = 0;
  return {
    adjust: vi.fn(),
    confirmDialog: vi.fn(async () => true),
    begin() {
      cursor = 0;
    },
    reset() {
      slots.length = 0;
      cursor = 0;
    },
    useState<T>(initial: T | (() => T)) {
      const index = cursor++;
      if (slots[index] === undefined) {
        slots[index] = { value: typeof initial === 'function' ? (initial as () => T)() : initial };
      }
      return [
        slots[index].value as T,
        (next: T | ((current: T) => T)) => {
          slots[index].value = typeof next === 'function' ? (next as (current: T) => T)(slots[index].value as T) : next;
        },
      ] as const;
    },
  };
});

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useState: host.useState,
}));
vi.mock('@/app/components/Dialog', () => ({
  default: ({ title, children }: { title: string; children: ReactNode }) => <div className="dlg"><h2>{title}</h2>{children}</div>,
}));
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: host.confirmDialog }));
vi.mock('@/app/services/paymentService', () => ({ adminPaymentService: { adjust: host.adjust } }));

import QuotaAdjustDialog from '@/app/features/staff/QuotaAdjustDialog';
import QuotaSummary from '@/app/features/staff/QuotaSummary';
import type { MyQuotaDto } from '@/app/types/backendContracts';

type El = import('react').ReactElement<Record<string, unknown>>;

function expand(tree: ReactNode): ReactNode {
  if (Array.isArray(tree)) return tree.map(expand);
  if (!isValidElement<Record<string, unknown>>(tree)) return tree;
  if (typeof tree.type === 'function') return expand((tree.type as (props: unknown) => ReactNode)(tree.props));
  return { ...tree, props: { ...tree.props, children: expand(tree.props.children as ReactNode) } } as El;
}

function find(tree: ReactNode, predicate: (el: El) => boolean): El[] {
  if (Array.isArray(tree)) return tree.flatMap((child) => find(child, predicate));
  if (!isValidElement<Record<string, unknown>>(tree)) return [];
  return [...(predicate(tree as El) ? [tree as El] : []), ...find(tree.props.children as ReactNode, predicate)];
}

function text(tree: ReactNode): string {
  if (typeof tree === 'string' || typeof tree === 'number') return String(tree);
  if (Array.isArray(tree)) return tree.map(text).join('');
  if (!isValidElement<Record<string, unknown>>(tree)) return '';
  return text(tree.props.children as ReactNode);
}

const onClose = vi.fn();
const onDone = vi.fn();

const QUOTA: MyQuotaDto = {
  plan: null, nextPlan: null, trialCredits: 1, cycleCredits: 3, addOnCredits: 0, otherCredits: 0, totalRemaining: 4,
};

function render(quota: MyQuotaDto = QUOTA) {
  host.begin();
  return expand(<QuotaAdjustDialog userId={3} name="Nguyễn Văn Bình" quota={quota} onClose={onClose} onDone={onDone} />);
}

const notices = (tree: ReactNode) => find(tree, (el) => String(el.props.className ?? '').split(' ').includes('notice'));
const button = (tree: ReactNode, label: string) => find(tree, (el) => el.type === 'button' && text(el).includes(label))[0];
const input = (tree: ReactNode) => find(tree, (el) => el.type === 'input')[0];
const textarea = (tree: ReactNode) => find(tree, (el) => el.type === 'textarea')[0];

/** Chọn Trừ bớt 2 lượt, nhập lý do rồi bấm Lưu. */
async function submitDeduction() {
  (button(render(), 'Trừ bớt').props.onClick as () => void)();
  (input(render()).props.onChange as (e: unknown) => void)({ target: { value: '2' } });
  (textarea(render()).props.onChange as (e: unknown) => void)({ target: { value: 'Thu hồi lượt kiểm thử' } });
  await (button(render(), 'Lưu').props.onClick as () => Promise<void>)();
  return render();
}

describe('QuotaAdjustDialog', () => {
  beforeEach(() => {
    host.reset();
    host.confirmDialog.mockResolvedValue(true);
    onClose.mockReset();
    onDone.mockReset();
    host.adjust.mockReset();
  });
  afterEach(() => vi.clearAllMocks());

  it('shows the API error and stays open when adjust fails', async () => {
    host.adjust.mockResolvedValue({ success: false, message: 'Không thể trừ quá số lượt còn lại.' });

    const tree = await submitDeduction();

    expect(host.adjust).toHaveBeenCalledWith({ userId: 3, amount: -2, reason: 'Thu hồi lượt kiểm thử' });
    const shown = notices(tree);
    expect(shown).toHaveLength(1);
    expect(String(shown[0].props.className)).toContain('err');
    expect(text(shown[0])).toBe('Không thể trừ quá số lượt còn lại.');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('clears the error when a field changes', async () => {
    host.adjust.mockResolvedValue({ success: false, message: 'Không thể trừ quá số lượt còn lại.' });
    const failed = await submitDeduction();
    expect(notices(failed)).toHaveLength(1);

    (input(failed).props.onChange as (e: unknown) => void)({ target: { value: '1' } });

    expect(notices(render())).toHaveLength(0);
  });

  it('closes on success', async () => {
    host.adjust.mockResolvedValue({ success: true, message: '' });

    await submitDeduction();

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalled();
  });

  it('does not call adjust when the deduction confirm is cancelled', async () => {
    host.confirmDialog.mockResolvedValue(false);

    const tree = await submitDeduction();

    expect(host.adjust).not.toHaveBeenCalled();
    expect(notices(tree)).toHaveLength(0);
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('QuotaAdjustDialog balance', () => {
  beforeEach(() => {
    host.reset();
    host.adjust.mockReset();
    host.confirmDialog.mockReset();
    host.confirmDialog.mockResolvedValue(true);
  });
  const deduct = (amount: string) => {
    (button(render(), 'Trừ bớt').props.onClick as () => void)();
    (input(render()).props.onChange as (e: unknown) => void)({ target: { value: amount } });
    (textarea(render()).props.onChange as (e: unknown) => void)({ target: { value: 'Thu hồi' } });
    return render();
  };

  it('names the AI story credits, the current balance and only the sources that have credits', () => {
    const shown = text(render());
    expect(shown).toContain('Điều chỉnh lượt tạo truyện AI · Nguyễn Văn Bình');
    expect(shown).toContain('Còn lại: 4 lượt');
    expect(shown).toContain('Sau khi cấp: 5 lượt');
    expect(shown).toContain('Gói tháng 3 · Dùng thử 1');
    expect(shown).not.toContain('Gói bổ sung');
    expect(shown).toContain('Không ảnh hưởng lượt đọc thư viện');
    expect(shown).toContain('Phụ huynh sẽ thấy lý do này trong thông báo');
  });

  it('shows the balance after a deduction and which credits go first', async () => {
    const tree = deduct('3');
    expect(text(tree)).toContain('Sau khi trừ: 1 lượt');
    expect(text(tree)).toContain('Lượt sắp hết hạn bị trừ trước');
    host.adjust.mockResolvedValue({ success: true, message: '' });
    await (button(tree, 'Lưu').props.onClick as () => Promise<void>)();
    expect(host.confirmDialog).toHaveBeenCalledWith('Trừ 3 lượt tạo truyện AI của Nguyễn Văn Bình? Sau khi trừ còn 1 lượt.');
  });

  it('allows deducting everything but not more than the balance', () => {
    expect(button(deduct('4'), 'Lưu').props.disabled).toBe(false);
    const tree = deduct('5');
    expect(button(tree, 'Lưu').props.disabled).toBe(true);
    expect(text(tree)).toContain('Chỉ còn 4 lượt để trừ');
    expect(text(tree)).not.toContain('Sau khi trừ');
  });

  it('counts credits without their own group as other credits so the sources add up to the total', () => {
    const quota = { ...QUOTA, otherCredits: 1, totalRemaining: 7 };
    expect(text(render(quota))).toContain('Gói tháng 3 · Dùng thử 1 · Lượt khác 3');
    expect(text(expand(<QuotaSummary q={quota} />))).toMatch(/Lượt khác.*3 lượt$/);
  });
});

describe('QuotaSummary', () => {
  it('shows the total, the plan and one labelled row per credit source', () => {
    const plan = { planType: 'Creative', planName: 'Gói Sáng tạo', startAt: '2026-12-13T05:00:00Z', endAt: '2027-01-13T05:00:00Z' } as MyQuotaDto['plan'];
    const tree = expand(<QuotaSummary q={{ ...QUOTA, plan, totalRemaining: 5 }} />);
    expect(text(tree)).toContain('Tổng lượt AI còn lại5 lượt');
    expect(text(tree)).toContain('Gói Sáng tạoĐến 13/1/2027');
    const rows = find(tree, (el) => el.type === 'li').map(text);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatch(/^Gói thángHết hạn cùng gói ngày 13\/1\/2027.*3 lượt$/);
    expect(rows[1]).toMatch(/^Gói bổ sung.*0 lượt$/);
    expect(rows[2]).toMatch(/^Dùng thử.*1 lượt$/);
    expect(rows[3]).toMatch(/^Lượt khác.*1 lượt$/);
  });
});

describe('QuotaAdjustDialog layout', () => {
  it('lets the error notice and the buttons after it span the whole two-column form', () => {
    const css = readFileSync(new URL('../../../app/styles/features/staff/staff.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.st-form > \.notice\s*\{[^}]*grid-column:\s*1 \/ -1/);
    expect(css).toMatch(/\.st-form > \.notice \+ \.row\s*\{[^}]*grid-column:\s*1 \/ -1/);
  });
});

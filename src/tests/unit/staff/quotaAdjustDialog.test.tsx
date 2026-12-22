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
  default: ({ children }: { children: ReactNode }) => <div className="dlg">{children}</div>,
}));
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: host.confirmDialog }));
vi.mock('@/app/services/paymentService', () => ({ adminPaymentService: { adjust: host.adjust } }));

import QuotaAdjustDialog from '@/app/features/staff/QuotaAdjustDialog';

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

function render() {
  host.begin();
  return expand(<QuotaAdjustDialog userId={3} name="Nguyễn Văn Bình" onClose={onClose} onDone={onDone} />);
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

describe('QuotaAdjustDialog layout', () => {
  it('lets the error notice and the buttons after it span the whole two-column form', () => {
    const css = readFileSync(new URL('../../../app/styles/features/staff/staff.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.st-form > \.notice\s*\{[^}]*grid-column:\s*1 \/ -1/);
    expect(css).toMatch(/\.st-form > \.notice \+ \.row\s*\{[^}]*grid-column:\s*1 \/ -1/);
  });
});

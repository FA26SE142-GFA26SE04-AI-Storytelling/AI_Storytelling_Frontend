import { renderToStaticMarkup } from 'react-dom/server';
import { Children, isValidElement, type ReactNode } from 'react';
import { expect, it, vi } from 'vitest';
import AttentionList, { attentionRows } from '@/app/components/stats/AttentionList';
import { canOpenPage } from '@/app/features/staff/staffPageAccess';

const todo = { pendingApplications: 2, mismatchedPayments: 0, openReconciliations: null, payoutsDue: 1, pendingInvites: 0, pendingBadges: null };
const canOpen = (page: string) => canOpenPage('Administrator', page, new Set(['creator.application.review']));

function buttons(node: ReactNode): (() => void)[] {
  return Children.toArray(node).flatMap((child) => {
    if (!isValidElement<{ children?: ReactNode; onClick: () => void }>(child)) return [];
    return child.type === 'button' ? [child.props.onClick] : buttons(child.props.children);
  });
}

it('preserves overview labels and order, skipping null counts', () => {
  expect(attentionRows(todo)).toEqual([
    { key: 'pendingApplications', label: 'Đơn đăng ký Creator chờ duyệt', count: 2, page: 'creators' },
    { key: 'mismatchedPayments', label: 'Giao dịch sai số tiền', count: 0, page: 'payments' },
    { key: 'payoutsDue', label: 'Creator đến hạn chi trả', count: 1, page: 'creators' },
    { key: 'pendingInvites', label: 'Lời mời nhân viên chưa nhận', count: 0, page: 'staff' },
  ]);
});

it('only opens positive rows with page access', () => {
  const go = vi.fn();
  const actions = buttons(AttentionList({ todo: { ...todo, mismatchedPayments: 3 }, go, canOpen }));
  expect(actions).toHaveLength(2);
  actions[0]();
  expect(go).toHaveBeenCalledExactlyOnceWith('creators');
});

it('shows the empty state when all available counts are zero', () => {
  const html = renderToStaticMarkup(<AttentionList todo={{ ...todo, pendingApplications: 0, payoutsDue: 0 }} go={vi.fn()} canOpen={canOpen} />);
  expect(html).toContain('Không có việc cần xử lý');
  expect(html).not.toContain('<button');
});

it('shows only the loading state while todo is null', () => {
  expect(attentionRows(null)).toEqual([]);
  const html = renderToStaticMarkup(<AttentionList todo={null} go={vi.fn()} canOpen={canOpen} />);
  expect(html).toContain('Đang tải');
  expect(html).not.toContain('chờ duyệt');
  expect(html).not.toContain('Không có việc cần xử lý');
});

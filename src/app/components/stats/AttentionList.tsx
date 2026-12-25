'use client';

import { ChevronRight } from 'lucide-react';
import Frog from '@/app/components/brand/Frog';
import { openTodo, type AdminTodo, type GoTo } from '@/app/features/staff/adminTodo';
import { count as formatCount } from './statFormat';
import '@/app/styles/components/stats/AttentionList.css';

type AttentionRow = { key: keyof AdminTodo; label: string; count: number; page: string };

const definitions: Omit<AttentionRow, 'count'>[] = [
  { key: 'pendingApplications', label: 'Đơn đăng ký Creator chờ duyệt', page: 'creators' },
  { key: 'mismatchedPayments', label: 'Giao dịch sai số tiền', page: 'payments' },
  { key: 'openReconciliations', label: 'Giao dịch chờ áp gói', page: 'payments' },
  { key: 'payoutsDue', label: 'Tác giả đến hạn chi trả', page: 'creators' },
  { key: 'pendingInvites', label: 'Lời mời nhân viên chưa nhận', page: 'staff' },
  { key: 'pendingBadges', label: 'Huy hiệu chờ duyệt', page: 'badges' },
];

export function attentionRows(todo: AdminTodo | null): AttentionRow[] {
  if (todo === null) return [];
  return definitions.flatMap((row) => {
    const count = todo[row.key];
    return count === null ? [] : [{ ...row, count }];
  });
}

export default function AttentionList({ todo, go, canOpen }: {
  todo: AdminTodo | null;
  go: GoTo;
  canOpen: (page: string) => boolean;
}) {
  if (todo === null) return <p className="stats-attention-status" role="status">Đang tải…</p>;
  const rows = attentionRows(todo);
  if (rows.every(({ count }) => count === 0)) {
    return (
      <div className="stats-attention-status">
        <Frog mood="happy" size={48} />
        <span>Không có việc cần xử lý</span>
      </div>
    );
  }

  return (
    <ul className="stats-attention-list" aria-label="Cần xử lý">
      {rows.map(({ key, label, count, page }) => {
        const pending = count > 0;
        const actionable = pending && canOpen(page);
        const content = (
          <>
            {pending && <span className="stats-attention-dot" aria-hidden="true" />}
            <span className="stats-attention-label">{label}</span>
            <span>{formatCount(count)}</span>
            {actionable && <ChevronRight size={16} aria-hidden="true" />}
          </>
        );
        return (
          <li key={key} className={pending ? 'stats-attention-pending' : undefined}>
            {actionable ? (
              <button type="button" className="btn btn-g stats-attention-row" onClick={() => openTodo(go, key, page)}>{content}</button>
            ) : (
              <div className="stats-attention-row">{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

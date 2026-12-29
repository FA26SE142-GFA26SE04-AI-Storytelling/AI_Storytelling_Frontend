'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { confirmDialog } from '@/app/lib/confirm';
import { storyAiBudgetService } from '@/app/services/storyAiBudgetService';
import type { ErrorSource } from '@/app/types/aiStory';
import { failureSourceNote, outlineEditNote, useRetryLock, useStoryAiBudget } from './useStoryAiBudget';

type TopUpProps = {
  storyId: number;
  className?: string;
  disabled?: boolean;
  /** Tài khoản không còn lượt nào: mời mua thêm thay cho dùng thêm. */
  outOfCredits?: boolean;
  /** Mở trang gói của nhà sáng tạo; không truyền thì dẫn tới trang gói của phụ huynh. */
  onBuyCredits?: () => void;
  onDone: () => void;
};

/** Nút làm tiếp khi truyện hết ngân sách AI: dùng thêm 1 lượt, hoặc mua thêm khi tài khoản đã hết lượt. */
export function TopUpButton({ outOfCredits = false, onBuyCredits, ...props }: TopUpProps) {
  if (!outOfCredits) return <UseCreditButton {...props} />;
  const className = `btn btn-s ${props.className ?? ''}`;
  return onBuyCredits
    ? <button type="button" className={className} disabled={props.disabled} onClick={onBuyCredits}>Mua thêm lượt</button>
    : <Link className={className} href="/app/account-payment">Mua thêm lượt</Link>;
}

/** Chỉ mở lại ngân sách, không tự chạy thử lại. */
function UseCreditButton({ storyId, className = '', disabled = false, onDone }: Pick<TopUpProps, 'storyId' | 'className' | 'disabled' | 'onDone'>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Khoá ngay khi bấm: bấm hai lần trước khi React dựng lại vẫn chỉ trừ một lượt.
  const locked = useRef(false);
  const topUp = async () => {
    if (locked.current) return;
    locked.current = true;
    try {
      if (!(await confirmDialog('Truyện này đã dùng hết lượt AI. Dùng thêm 1 lượt để tiếp tục?'))) return;
      setBusy(true);
      setError(null);
      const r = await storyAiBudgetService.topUp(storyId);
      if (r.success) onDone();
      else setError(r.message || 'Chưa dùng thêm được lượt. Vui lòng thử lại.');
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  return (
    <>
      <button type="button" className={`btn btn-s ${className}`} disabled={busy || disabled} onClick={() => void topUp()}>{busy ? 'Đang dùng thêm lượt…' : 'Dùng thêm 1 lượt'}</button>
      {error && <span role="alert">{error}</span>}
    </>
  );
}

type Props = {
  storyId: number;
  source: ErrorSource | null;
  retrying: boolean;
  /** Không có khi backend không cho thử lại bước này: chỉ hiện câu giải thích. */
  onRetry?: () => void | Promise<void>;
  onToppedUp?: () => void;
  onBuyCredits?: () => void;
  /** Có khi nội dung bị chặn vì phần dàn ý người dùng tự sửa: mở lại dàn ý thay cho thử lại. */
  onEditOutline?: () => void;
};

/** Phần cuối của thông báo lỗi AI: lỗi do ai, có mất lượt không, và nút làm tiếp phù hợp. */
export function CreditFailureActions({ storyId, source, retrying, onRetry, onToppedUp, onBuyCredits, onEditOutline }: Props) {
  const { budget, refresh } = useStoryAiBudget(storyId, true);
  const lock = useRetryLock(budget);
  const note = onEditOutline ? outlineEditNote(budget) : failureSourceNote(source, budget);
  // Thử lại bị từ chối (vừa bị khoá hoặc vừa hết ngân sách): tải lại để hiện đúng nút.
  const canRetry = !!onRetry && !onEditOutline;
  const retry = async () => { await onRetry?.(); refresh(); };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-start' }}>
      {note && <span>{note}</span>}
      {onEditOutline && <button type="button" className="btn btn-p" onClick={onEditOutline}>Sửa dàn ý</button>}
      {canRetry && lock && <span>{lock}</span>}
      {canRetry && (budget?.exhausted
        ? <TopUpButton storyId={storyId} outOfCredits={budget.outOfCredits} onBuyCredits={onBuyCredits} onDone={() => { refresh(); onToppedUp?.(); }} />
        : <button type="button" className="btn btn-s" disabled={retrying || lock !== null} onClick={() => void retry()}>{retrying ? 'Đang thử lại…' : 'Thử lại'}</button>)}
    </div>
  );
}

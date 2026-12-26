'use client';

import { useEffect, useState } from 'react';
import Meter from '@/app/components/Meter';
import { vnDate } from '@/app/lib/readingRules';
import { formatVnd } from '@/app/services/creatorAdminService';
import { creatorStatisticsService } from '@/app/services/creatorStatisticsService';
import type { CreatorPayoutOverview } from '@/app/types/creatorAdmin';
import { payoutState, totalReceived, unclosedRange, type PayoutState } from './payoutRules';
import { fmt } from './ui';
import '@/app/styles/features/staff/creator-statistics/CreatorStatistics.css';

type Audience = 'creator' | 'parent';

function describe(state: PayoutState, audience: Audience, holdUntil?: string | null): { label: string; sentence: string } {
  switch (state.key) {
    case 'empty': return audience === 'parent'
      ? { label: 'Đã nhận hết', sentence: 'Không còn số dư chờ chuyển.' }
      : { label: 'Chưa có số dư', sentence: 'Số dư tăng khi thu nhập của kỳ được chốt.' };
    case 'saving': return {
      label: 'Đang tích luỹ',
      sentence: `Còn ${formatVnd(state.missing)} nữa là đạt mức chi tối thiểu ${formatVnd(state.minimum)}.`,
    };
    case 'noAccount': return { label: 'Thiếu thông tin nhận tiền', sentence: 'Nhập thông tin nhận tiền để được chi trả.' };
    case 'held': return {
      label: 'Đang tạm giữ',
      sentence: `Thông tin nhận tiền vừa đổi. Lần chi được tạm giữ đến ${fmt(holdUntil)}.`,
    };
    case 'ready': return { label: 'Đủ điều kiện chi', sentence: 'Chờ quản trị viên chuyển khoản.' };
  }
}

/**
 * Thu nhập ước tính chưa vào số dư. undefined = đang tải, null = không tải được.
 * `enabled` false (phụ huynh): không gọi API.
 * Tải lại mỗi khi có tổng quan mới: kỳ vừa chốt thì tiền đã sang số dư, không được hiện ở cả hai chỗ.
 */
function useUnclosedEstimate(data: CreatorPayoutOverview, enabled: boolean): number | null | undefined {
  const [result, setResult] = useState<{ source: CreatorPayoutOverview; value: number | null } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    const { start, end } = unclosedRange(vnDate());
    creatorStatisticsService.revenue(start, end, ctrl.signal)
      .then((r) => (r.success ? r.data?.unclosedEstimatedEarningsVnd ?? null : null))
      .catch(() => null)
      .then((value) => { if (!ctrl.signal.aborted) setResult({ source: data, value }); });
    return () => ctrl.abort();
  }, [data, enabled]);
  return result?.source === data ? result.value : undefined;
}

/**
 * Tóm tắt phần Nhận tiền: đang có bao nhiêu, còn thiếu gì để được chi, đã nhận bao nhiêu.
 * Phụ huynh không kiếm thêm được nữa: không có mức chi tối thiểu, không có thu nhập ước tính.
 */
export function PayoutSummary({ data, audience = 'creator' }: { data: CreatorPayoutOverview; audience?: Audience }) {
  const isCreator = audience === 'creator';
  const unclosed = useUnclosedEstimate(data, isCreator);
  const state = payoutState(isCreator ? data : { ...data, minimumPayoutVnd: 0 });
  const { label, sentence } = describe(state, audience, data.payoutAccount?.holdUntil);
  const received = totalReceived(data.payouts);
  const closeNote = isCreator && data.periodCloseDay > 0
    ? `Thu nhập mỗi tháng được chốt vào số dư từ ngày ${data.periodCloseDay} của tháng sau. ` : '';

  return (
    <section className="st-card payout-summary" aria-label="Tóm tắt nhận tiền">
      <div className="row">
        <span className="grow">Số dư hiện tại</span>
        <span className={`pill ${state.key === 'ready' ? 'ok' : 'draft'}`}>{label}</span>
      </div>
      <b className="payout-summary-balance">{formatVnd(data.balanceVnd)}</b>
      {state.percent !== null && (
        <Meter
          value={Math.min(Math.max(0, data.balanceVnd), state.minimum)}
          max={state.minimum}
          label="Tiến độ tới mức chi tối thiểu"
          text={`${state.percent}%`}
        />
      )}
      <p>{sentence}</p>
      <dl className="payout-summary-facts">
        {isCreator && <div>
          <dt>Chưa chốt (ước tính)</dt>
          <dd>{unclosed === undefined ? '…' : unclosed === null ? '—' : formatVnd(unclosed)}</dd>
          {unclosed === null && <dd className="sub">Chưa tải được</dd>}
        </div>}
        <div>
          <dt>Đã nhận</dt>
          <dd>{received.times > 0 ? `${formatVnd(received.amount)} · ${received.times} lần` : 'Chưa nhận lần nào'}</dd>
        </div>
      </dl>
      <p className="sub">{`${closeNote}Số tiền là số trước thuế.`}</p>
    </section>
  );
}

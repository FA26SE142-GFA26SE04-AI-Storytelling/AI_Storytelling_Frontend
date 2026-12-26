import type { CreatorPayout, CreatorPayoutOverview } from '@/app/types/creatorAdmin';

export type PayoutStateKey = 'empty' | 'saving' | 'noAccount' | 'held' | 'ready';

export type PayoutState = {
  key: PayoutStateKey;
  /** Mức chi tối thiểu; thiếu thì là 0. */
  minimum: number;
  /** Số còn thiếu; chỉ khác 0 khi key là 'saving'. */
  missing: number;
  /** Phần trăm 0–100, làm tròn xuống; null = không hiện thanh. */
  percent: number | null;
};

/**
 * Trạng thái khoản tiền của tác giả, chỉ để hiển thị. Cùng điều kiện với `CreatorPayoutService.MarkPaidAsync` ở backend;
 * backend vẫn là nơi quyết định có chi được hay không.
 */
export function payoutState(
  data: Pick<CreatorPayoutOverview, 'balanceVnd' | 'payoutAccount'> & { minimumPayoutVnd?: number | null },
): PayoutState {
  const minimum = data.minimumPayoutVnd ?? 0;
  const balance = Math.max(0, data.balanceVnd);
  if (balance === 0) return { key: 'empty', minimum, missing: 0, percent: minimum > 0 ? 0 : null };
  if (balance < minimum) {
    return { key: 'saving', minimum, missing: minimum - balance, percent: Math.floor((balance / minimum) * 100) };
  }
  // Backend chỉ trả holdUntil khi còn hạn nên không so với đồng hồ máy.
  const key = !data.payoutAccount ? 'noAccount' : data.payoutAccount.holdUntil ? 'held' : 'ready';
  return { key, minimum, missing: 0, percent: null };
}

/** Tổng tiền và số lần đã nhận; lần chi đã huỷ không tính. */
export function totalReceived(payouts: readonly Pick<CreatorPayout, 'status' | 'amountVnd'>[]): { amount: number; times: number } {
  const paid = payouts.filter(({ status }) => status === 'Paid');
  return { amount: paid.reduce((sum, { amountVnd }) => sum + amountVnd, 0), times: paid.length };
}

/**
 * Khoảng ngày có thể còn thu nhập chưa chốt: từ ngày 1 tháng trước (tháng trước chưa vào số dư khi chưa tới ngày chốt)
 * đến hôm nay. `today` dạng yyyy-MM-dd theo giờ Việt Nam.
 */
export function unclosedRange(today: string): { start: string; end: string } {
  const [year, month] = today.split('-').map(Number);
  const start = month === 1 ? `${year - 1}-12-01` : `${year}-${String(month - 1).padStart(2, '0')}-01`;
  return { start, end: today };
}

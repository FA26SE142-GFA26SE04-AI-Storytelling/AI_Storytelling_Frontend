'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CreatorPayoutsTab } from '@/app/features/staff/CreatorPayoutsTab';
import { useAccess, useAccessReady } from '@/app/features/staff/staffAccess';
import { creatorSelfService } from '@/app/services/creatorAdminService';
import { subscribeActivity } from '@/app/services/notificationRealtime';

type Money = { balance: number; hasHistory: boolean };

/**
 * Số dư còn lại của phụ huynh từng chia sẻ truyện lên cộng đồng (tính năng đã ngừng).
 * Người chưa từng có thu nhập không thấy gì, kể cả khi tải lỗi.
 */
export default function ParentBalanceCard() {
  const allowed = useAccess('parent.payout.view_own').state !== 'Hidden';
  const enabled = useAccessReady() && allowed;
  const [money, setMoney] = useState<Money | null>(null);

  // Hai lần tải có thể chồng nhau: phản hồi của lần gọi trước không được đè lên lần gọi sau.
  const sent = useRef(0);
  const shown = useRef(0);

  const load = useCallback(async () => {
    const call = ++sent.current;
    const r = await creatorSelfService.payouts();
    if (!r.success || !r.data || call < shown.current) return;
    shown.current = call;
    setMoney({ balance: r.data.balanceVnd, hasHistory: r.data.payouts.length > 0 || r.data.earnings.length > 0 });
  }, []);
  useEffect(() => { if (enabled) void load(); }, [enabled, load]);
  // Kỳ thu nhập cuối chốt sau khi tính năng ngừng: thẻ hiện lên mà không cần tải lại trang.
  useEffect(() => (enabled ? subscribeActivity(['creator_payouts'], () => { void load(); }) : undefined), [enabled, load]);

  if (!enabled || !money || (money.balance === 0 && !money.hasHistory)) return null;
  return (
    <section className="acc-card parent-balance">
      <h3 className="display" style={{ margin: 0 }}>Số dư thu nhập</h3>
      <p className="sub">{`Tính năng chia sẻ truyện lên cộng đồng đã ngừng.${money.balance > 0 ? ' Bạn vẫn nhận được số dư còn lại.' : ''}`}</p>
      <CreatorPayoutsTab audience="parent" />
    </section>
  );
}

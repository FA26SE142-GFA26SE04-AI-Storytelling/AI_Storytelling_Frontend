'use client';

import { useState } from 'react';
import PeriodPicker from '@/app/components/stats/PeriodPicker';
import { CreatorIncomeTab } from '@/app/features/staff/CreatorIncomeTab';
import { CreatorPayoutsTab } from '@/app/features/staff/CreatorPayoutsTab';
import { defaultPeriod, lastMonths, type Period } from '@/app/lib/monthPeriods';

/** Phần nhận tiền của phụ huynh, rồi thống kê thu nhập từ truyện chia sẻ. Bộ chọn kỳ chỉ áp cho phần thống kê. */
export default function ShareIncomeTab() {
  const [period, setPeriod] = useState<Period>(() => defaultPeriod());
  const [months] = useState(() => lastMonths(6));
  return (
    <div className="cs-stats">
      <h3 className="sec-h">Nhận tiền</h3>
      <CreatorPayoutsTab audience="parent" />
      <h3 className="sec-h">Thu nhập từ truyện chia sẻ</h3>
      <PeriodPicker value={period} onChange={setPeriod} />
      <CreatorIncomeTab period={period} months={months} audience="parent" />
    </div>
  );
}

'use client';

import { useState } from 'react';
import PeriodPicker from '@/app/components/stats/PeriodPicker';
import { CreatorIncomeTab } from '@/app/features/staff/CreatorIncomeTab';
import { CreatorPayoutsTab } from '@/app/features/staff/CreatorPayoutsTab';
import { defaultPeriod, lastMonths, type Period } from '@/app/lib/monthPeriods';

/** Thu nhập từ truyện chia sẻ và phần nhận tiền của phụ huynh. */
export default function ShareIncomeTab() {
  const [period, setPeriod] = useState<Period>(() => defaultPeriod());
  const [months] = useState(() => lastMonths(6));
  return (
    <div className="cs-income">
      <PeriodPicker value={period} onChange={setPeriod} />
      <CreatorIncomeTab period={period} months={months} audience="parent" />
      <h3 className="sec-h">Nhận tiền</h3>
      <CreatorPayoutsTab />
    </div>
  );
}

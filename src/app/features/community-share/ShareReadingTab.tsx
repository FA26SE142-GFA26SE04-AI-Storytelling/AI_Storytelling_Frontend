'use client';

import { useState } from 'react';
import PeriodPicker from '@/app/components/stats/PeriodPicker';
import { CreatorReadingTab } from '@/app/features/staff/CreatorReadingTab';
import { defaultPeriod, lastMonths, type Period } from '@/app/lib/monthPeriods';
import { isEarning, useIncomeEnrollment } from './useIncomeEnrollment';

/** Lượt đọc của các truyện phụ huynh đã chia sẻ. */
export default function ShareReadingTab() {
  const [period, setPeriod] = useState<Period>(() => defaultPeriod());
  const [months] = useState(() => lastMonths(6));
  const { enrollment } = useIncomeEnrollment();
  return (
    <div className="cs-stats">
      {enrollment && !isEarning(enrollment) && <p className="notice" data-inline-notice>Lượt đọc hợp lệ chỉ được đếm khi bạn đã được duyệt nhận thu nhập.</p>}
      <PeriodPicker value={period} onChange={setPeriod} />
      <CreatorReadingTab period={period} months={months} />
    </div>
  );
}

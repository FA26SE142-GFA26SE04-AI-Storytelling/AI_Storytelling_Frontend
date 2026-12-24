'use client';

import { useState } from 'react';
import PeriodPicker from '@/app/components/stats/PeriodPicker';
import { CreatorReadingTab } from '@/app/features/staff/CreatorReadingTab';
import { defaultPeriod, lastMonths, type Period } from '@/app/lib/monthPeriods';

/** Lượt đọc của các truyện phụ huynh đã chia sẻ. */
export default function ShareReadingTab() {
  const [period, setPeriod] = useState<Period>(() => defaultPeriod());
  const [months] = useState(() => lastMonths(6));
  return (
    <div className="cs-stats">
      <PeriodPicker value={period} onChange={setPeriod} />
      <CreatorReadingTab period={period} months={months} />
    </div>
  );
}

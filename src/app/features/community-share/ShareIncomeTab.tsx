'use client';

import { useState } from 'react';
import PeriodPicker from '@/app/components/stats/PeriodPicker';
import { CreatorIncomeTab } from '@/app/features/staff/CreatorIncomeTab';
import { CreatorPayoutsTab } from '@/app/features/staff/CreatorPayoutsTab';
import { defaultPeriod, lastMonths, type Period } from '@/app/lib/monthPeriods';
import IncomeEnrollmentCard from './IncomeEnrollmentCard';
import { useIncomeEnrollment } from './useIncomeEnrollment';

/** Trạng thái đăng ký, phần nhận tiền của phụ huynh, rồi thống kê thu nhập từ truyện chia sẻ. Bộ chọn kỳ chỉ áp cho phần thống kê. */
export default function ShareIncomeTab() {
  const [period, setPeriod] = useState<Period>(() => defaultPeriod());
  const [months] = useState(() => lastMonths(6));
  const { enrollment, setEnrollment, error, load } = useIncomeEnrollment();
  // Tải lỗi thì vẫn hiện, để lỗi mạng không che mất số dư.
  const showPayouts = enrollment ? enrollment.showPayouts : !!error;
  return (
    <div className="cs-stats">
      {error && <div className="st-card">
        <p role="alert">{error}</p>
        <div className="row"><button type="button" className="btn btn-g" onClick={() => void load()}>Thử lại</button></div>
      </div>}
      {enrollment && <IncomeEnrollmentCard enrollment={enrollment} onChange={setEnrollment} />}
      {showPayouts && <>
        <h3 className="sec-h">Nhận tiền</h3>
        <CreatorPayoutsTab audience="parent" />
      </>}
      <h3 className="sec-h">Thu nhập từ truyện chia sẻ</h3>
      <PeriodPicker value={period} onChange={setPeriod} />
      <CreatorIncomeTab period={period} months={months} audience="parent" />
    </div>
  );
}

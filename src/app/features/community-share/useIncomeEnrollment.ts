import { useCallback, useEffect, useState } from 'react';
import { parentIncomeService } from '@/app/services/parentIncomeService';
import type { ParentIncomeEnrollment } from '@/app/types/parentIncome';

/** Trạng thái nhận thu nhập của phụ huynh đang đăng nhập, dùng chung cho tab Thu nhập và tab Lượt đọc. */
export function useIncomeEnrollment() {
  const [enrollment, setEnrollment] = useState<ParentIncomeEnrollment | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    const r = await parentIncomeService.enrollment();
    setError(r.success ? '' : r.message);
    if (r.success) setEnrollment(r.data);
  }, []);
  useEffect(() => { void load(); }, [load]);
  return { enrollment, setEnrollment, error, load };
}

/** Lượt đọc lúc này có được chia tiền không: đã được duyệt, hoặc còn thời gian chuyển tiếp. */
export const isEarning = (enrollment: ParentIncomeEnrollment) =>
  enrollment.status === 'Approved' || enrollment.transitionEndsAt != null;

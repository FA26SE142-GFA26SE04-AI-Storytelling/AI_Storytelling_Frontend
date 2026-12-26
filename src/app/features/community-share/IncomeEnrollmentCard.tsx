'use client';

import { useState } from 'react';
import { formatVnDate } from '@/app/features/events/eventTime';
import type { ParentIncomeEnrollment } from '@/app/types/parentIncome';
import IncomeEnrollmentDialog from './IncomeEnrollmentDialog';

/** Phụ huynh đã được tính tiền chưa và cần làm gì tiếp. */
export default function IncomeEnrollmentCard({ enrollment, onChange }: {
  enrollment: ParentIncomeEnrollment;
  onChange: (next: ParentIncomeEnrollment) => void;
}) {
  const [open, setOpen] = useState(false);
  const { status, canApply, blockedReason, penName, earningSince, suspendedReason, latestApplication } = enrollment;
  // Mốc hết hạn là 00:00 ngày kế tiếp, nên ngày cuối được tính tiền là ngày liền trước.
  const lastDay = enrollment.transitionEndsAt ? formatVnDate(Date.parse(enrollment.transitionEndsAt) - 1) : null;
  const rejected = status === 'Rejected';

  return (
    <section className="st-card" aria-label="Đăng ký nhận thu nhập">
      <h3>Nhận thu nhập từ truyện của bạn</h3>
      {status === 'Approved' && <>
        <p>Bút danh: {penName}</p>
        {earningSince && <p>Được tính tiền từ {formatVnDate(earningSince)}</p>}
      </>}
      {status === 'Suspended' && <>
        <p className="notice warn" data-inline-notice>Quản trị viên đang tạm dừng tính thu nhập mới của bạn.</p>
        {suspendedReason && <p className="cs-reason">Lý do: {suspendedReason}</p>}
        <p>Số dư đã có vẫn được chi trả.</p>
      </>}
      {status === 'Pending' && <p>
        Đơn đang chờ quản trị viên duyệt. {lastDay ? `Bạn vẫn được tính tiền đến hết ${lastDay}.` : 'Lượt đọc chưa được tính tiền.'}
      </p>}
      {rejected && <>
        <p className="notice warn" data-inline-notice>Đơn của bạn chưa được duyệt.</p>
        {latestApplication?.rejectionReason && <p className="cs-reason">Lý do: {latestApplication.rejectionReason}</p>}
      </>}
      {(status === 'None' || rejected) && <>
        {lastDay
          ? <p>Bạn vẫn được tính tiền đến hết {lastDay}. Hãy đăng ký trước ngày này.</p>
          : <p>Khi được duyệt, lượt đọc hợp lệ từ lúc đó được chia tiền từ quỹ tác giả.</p>}
        <p className="sub">Truyện vẫn ở thư viện dù bạn không đăng ký.</p>
        {blockedReason === 'published_story_required' && <p>Bạn cần ít nhất 1 truyện đang ở thư viện cộng đồng.</p>}
        {canApply && <div className="row">
          <button type="button" className="btn btn-p" onClick={() => setOpen(true)}>{rejected ? 'Sửa và gửi lại' : 'Đăng ký nhận thu nhập'}</button>
        </div>}
      </>}
      {open && <IncomeEnrollmentDialog previous={rejected ? latestApplication : null} onClose={() => setOpen(false)}
        onSent={(next) => { setOpen(false); onChange(next); }} />}
    </section>
  );
}

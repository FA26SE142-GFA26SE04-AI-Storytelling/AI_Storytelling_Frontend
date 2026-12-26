export type ParentIncomeStatus = 'None' | 'Pending' | 'Rejected' | 'Approved' | 'Suspended';

export type ParentIncomeApplicationSummary = {
  id: number;
  penName: string;
  introduction: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  createdAt: string;
  reviewedAt: string | null;
  rejectionReason: string | null;
};

/** Trạng thái đăng ký nhận thu nhập của phụ huynh đang đăng nhập. */
export type ParentIncomeEnrollment = {
  status: ParentIncomeStatus;
  canApply: boolean;
  blockedReason: string | null;
  /** Bút danh đang hiện công khai; null khi chưa được duyệt. */
  penName: string | null;
  /** Mốc hết thời gian chuyển tiếp (00:00 ngày kế tiếp, giờ Việt Nam); null khi không còn. */
  transitionEndsAt: string | null;
  earningSince: string | null;
  suspendedReason: string | null;
  termsVersion: string;
  showPayouts: boolean;
  latestApplication: ParentIncomeApplicationSummary | null;
};

export type ParentIncomeInput = {
  penName: string;
  introduction: string;
  rightsConfirmed: boolean;
  termsVersion: string;
  termsAccepted: boolean;
};

/** Đổi nội dung thì đổi `version` cùng lúc với backend (`ParentIncomeService.CurrentTermsVersion`). */
export const INCOME_TERMS = {
  version: '2026-12',
  items: [
    'Tôi có quyền chia sẻ truyện, tranh và giọng đọc trong các truyện của mình.',
    'Tiền được chia từ quỹ tác giả theo lượt đọc hợp lệ. TaleTale không cam kết mức thu nhập.',
    'Lượt đọc trước khi được duyệt không được trả bù.',
    'TaleTale có thể tạm dừng quyền nhận thu nhập khi phát hiện vi phạm hoặc lượt đọc gian lận, và phải cho biết lý do.',
    'Mua gói hoặc mua thêm lượt không giúp đơn được duyệt.',
  ],
};

export type ParentIncomeApplicationStatus = ParentIncomeApplicationSummary['status'];

/** Đơn nhận thu nhập phía Admin; truyện và số lần vi phạm chỉ có khi mở chi tiết. */
export type AdminParentIncomeApplication = ParentIncomeApplicationSummary & {
  applicantUserId: number;
  applicantUsername: string;
  applicantFullName: string;
  applicantEmail: string;
  applicantStatus: string;
  reviewedByName: string | null;
  incomeStatus: 'None' | 'Transition' | 'Active' | 'Suspended';
  incomeSince: string | null;
  suspendedReason: string | null;
  publishedStories: { storyId: number; title: string }[] | null;
  removedForViolationCount: number | null;
};

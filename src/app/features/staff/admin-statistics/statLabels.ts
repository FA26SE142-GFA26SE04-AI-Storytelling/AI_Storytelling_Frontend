import type { StatMetric } from '@/app/types/adminStatistics';
import { count, money } from '@/app/components/stats/statFormat';

export const SUMMARY_LABEL: Record<string, string> = {
  activeParents: 'Phụ huynh hoạt động',
  activeChildren: 'Bé đọc truyện',
  completedReadings: 'Lượt đọc hoàn thành',
  newParents: 'Phụ huynh mới',
  avgMinutesPerChild: 'Phút đọc / bé',
  quizAccuracy: 'Tỉ lệ trả lời đúng',
  wordsCollected: 'Từ mới đã học',
  aiStoriesCreated: 'Truyện AI tạo ra',
  humanApproved: 'Truyện AI được người duyệt',
  avgReviewHours: 'Thời gian duyệt TB',
  guardrailBlocked: 'Yêu cầu bị chặn tự động',
  contentReports: 'Báo cáo nội dung',
  revenue: 'Doanh thu',
  paidTransactions: 'Giao dịch đã thanh toán',
  averageOrderValue: 'Giá trị TB / giao dịch',
  buyingParents: 'Phụ huynh trả phí',
  creatorFund: 'Quỹ chi trả',
  platformProfit: 'Lợi nhuận nền tảng',
  storiesCreated: 'Truyện được tạo',
  approvalRate: 'Tỉ lệ duyệt',
  publishedStories: 'Truyện đã xuất bản',
  validReads: 'Lượt đọc hợp lệ',
  repeatRate: 'Tỉ lệ mua lại',
  aiCreditsUsed: 'Lượt AI đã dùng',
};

const MONEY_KEYS: ReadonlySet<string> = new Set(['revenue', 'averageOrderValue', 'creatorFund', 'platformProfit']);

export const PLAN_TYPE_LABEL: Record<string, string> = {
  Reading: 'Gói Đọc',
  Creative: 'Gói Sáng tạo',
  AddOn: 'Gói bổ sung',
  CreatorPack: 'Gói nhà sáng tạo',
  Legacy: 'Gói cũ',
};

export const ACCOUNT_STATUS_LABEL: Record<string, string> = {
  Registered: 'Chưa xác thực email',
  Active: 'Đang hoạt động',
  PasswordResetPending: 'Chờ đặt lại mật khẩu',
  Suspended: 'Đã vô hiệu hoá',
  AwaitingApproval: 'Chờ duyệt',
};

export const STORY_SOURCE_LABEL: Record<string, string> = { Ai: 'AI', Manual: 'Thủ công' };
export const STORY_SCOPE_LABEL: Record<string, string> = { Parent: 'Phụ huynh', Creator: 'Nhà sáng tạo' };
export const CREATOR_TIER_LABEL: Record<string, string> = { Standard: 'Tiêu chuẩn', Partner: 'Đối tác' };

/** Nguồn cấp lượt AI: ghi rõ ai nhận và vì sao, để "Gói nhà sáng tạo" không bị đọc nhầm với "Gói Sáng tạo" của phụ huynh. */
export const CREDIT_SOURCE_LABEL: Record<string, string> = {
  Trial: 'Cấp dùng thử (tài khoản mới)',
  Cycle: 'Chu kỳ gói tháng của phụ huynh',
  AddOn: 'Phụ huynh mua Gói bổ sung',
  Legacy: 'Gói cũ',
  AdminAdjust: 'Admin cấp thêm',
  CreatorMonthly: 'Hạn mức miễn phí hằng tháng của nhà sáng tạo',
  CreatorPack: 'Nhà sáng tạo mua thêm lượt (Gói nhà sáng tạo)',
  EventGrant: 'Sự kiện cấp',
  EventReward: 'Thưởng sự kiện',
};

export function formatMetric(key: string, value: number): string {
  const unit = key === 'avgReviewHours' ? 'giờ' : key === 'avgMinutesPerChild' ? 'phút' : '';
  if (unit) return `${value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} ${unit}`;
  if (MONEY_KEYS.has(key)) return money(value);
  if (/(?:Rate|Accuracy)$/.test(key)) {
    return `${value.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  }
  return count(value);
}

export function optionsOf(labels: Record<string, string>) {
  return Object.entries(labels).map(([value, label]) => ({ value, label }));
}

export const AGE_BAND_CHIP = (label: string) => `${label} tuổi`;

export const FEELING_LABEL: Record<string, string> = {
  VeryLike: 'Rất thích',
  Like: 'Thích',
  Neutral: 'Bình thường',
  Dislike: 'Chưa thích',
  None: 'Không chọn',
};

export const QUIZ_BAND_LABEL: Record<string, string> = {
  '0-49': 'Dưới 50%',
  '50-69': '50–69%',
  '70-89': '70–89%',
  '90-100': 'Từ 90%',
};

export const REPORT_REASON_LABEL: Record<string, string> = {
  SafetyConcern: 'Không an toàn',
  Inappropriate: 'Nội dung không phù hợp',
  WrongAgeBand: 'Sai độ tuổi',
  Copyright: 'Vi phạm bản quyền',
  Cultural: 'Không phù hợp văn hóa',
  Other: 'Khác',
};

export const REVIEW_OUTCOME_LABEL: Record<string, string> = {
  Pending: 'Chờ duyệt',
  Claimed: 'Đang duyệt',
  Approved: 'Đã duyệt',
  ChangesRequested: 'Yêu cầu chỉnh sửa',
  Rejected: 'Bị từ chối',
  Cleared: 'Đã thông qua',
  Blocked: 'Đã chặn',
  Dismissed: 'Đã bác bỏ',
  Archived: 'Đã lưu trữ',
  Escalated: 'Đã chuyển cấp',
  Withdrawn: 'Đã rút',
  Removed: 'Đã gỡ',
  Closed: 'Đã đóng',
};

export const INVERT_KEYS = new Set(['avgReviewHours', 'guardrailBlocked', 'contentReports']);

export function isAllZero(summary: Record<string, StatMetric>, keys: readonly string[]): boolean {
  return keys.every((key) => summary[key]?.value === 0);
}

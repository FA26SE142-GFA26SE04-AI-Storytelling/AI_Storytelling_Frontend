import { count, money } from '@/app/components/stats/statFormat';

export const SUMMARY_LABEL: Record<string, string> = {
  revenue: 'Doanh thu',
  paidTransactions: 'Giao dịch đã thanh toán',
  pendingTransactions: 'Giao dịch chờ thanh toán',
  expiredTransactions: 'Giao dịch hết hạn',
  mismatchTransactions: 'Giao dịch sai số tiền',
  averageOrderValue: 'Giá trị giao dịch trung bình',
  buyingParents: 'Phụ huynh mua gói',
  repeatBuyingParents: 'Phụ huynh mua lại',
  manualPaidRevenue: 'Doanh thu xác nhận tay',
  creatorFund: 'Quỹ nhà sáng tạo',
  totalAccounts: 'Tổng tài khoản',
  newAccounts: 'Tài khoản mới',
  activeAccounts: 'Tài khoản hoạt động',
  suspendedAccounts: 'Tài khoản bị vô hiệu hoá',
  childProfiles: 'Hồ sơ trẻ em',
  buyers: 'Người mua',
  conversionRate: 'Tỷ lệ mua gói',
  storiesCreated: 'Truyện được tạo',
  storiesInReview: 'Truyện đang duyệt',
  storiesApproved: 'Truyện đã duyệt',
  storiesRejected: 'Truyện bị từ chối',
  approvalRate: 'Tỷ lệ duyệt',
  readingSessionsCompleted: 'Lượt đọc hoàn thành',
  totalCreators: 'Tổng nhà sáng tạo',
  activeCreators: 'Nhà sáng tạo đang hoạt động',
  partnerCreators: 'Nhà sáng tạo đối tác',
  creatorsWithActivity: 'Nhà sáng tạo có hoạt động trong kỳ',
  publishedStories: 'Truyện đã xuất bản',
  views: 'Lượt xem',
  favorites: 'Lượt yêu thích',
  validReads: 'Lượt đọc hợp lệ',
  estimatedEarnings: 'Thu nhập dự kiến',
  granted: 'Lượt đã cấp',
  used: 'Lượt đã dùng',
  refunded: 'Lượt đã hoàn',
  usageRate: 'Tỷ lệ sử dụng',
};

export const MONEY_KEYS: ReadonlySet<string> = new Set([
  'revenue', 'averageOrderValue', 'manualPaidRevenue', 'creatorFund', 'estimatedEarnings',
]);

export const PERCENT_KEYS: ReadonlySet<string> = new Set([
  'conversionRate', 'approvalRate', 'usageRate',
]);

export const PLAN_TYPE_LABEL: Record<string, string> = {
  Reading: 'Gói Đọc',
  Creative: 'Gói Sáng tạo',
  AddOn: 'Gói bổ sung',
  CreatorPack: 'Gói nhà sáng tạo',
  Legacy: 'Gói cũ',
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  Paid: 'Đã thanh toán',
  Pending: 'Chờ thanh toán',
  Expired: 'Hết hạn',
  MismatchAmount: 'Sai số tiền',
};

export const ACCOUNT_STATUS_LABEL: Record<string, string> = {
  Registered: 'Chưa xác thực email',
  Active: 'Đang hoạt động',
  PasswordResetPending: 'Chờ đặt lại mật khẩu',
  Suspended: 'Đã vô hiệu hoá',
  AwaitingApproval: 'Chờ duyệt',
};

export const PURCHASE_STATUS_LABEL: Record<string, string> = {
  Buyer: 'Đã mua',
  NonBuyer: 'Chưa mua',
};

export const STORY_STATUS_LABEL: Record<string, string> = {
  Draft: 'Nháp',
  InReview: 'Đang duyệt',
  Approved: 'Đã duyệt',
  Rejected: 'Bị từ chối',
};

export const STORY_STATUS_GROUP_LABEL: Record<string, string> = {
  ...STORY_STATUS_LABEL,
  draft: 'Nháp',
  inReview: 'Đang duyệt',
  approved: 'Đã duyệt',
  rejected: 'Bị từ chối',
};

export const STORY_SOURCE_LABEL: Record<string, string> = { Ai: 'AI', Manual: 'Thủ công' };
export const STORY_SCOPE_LABEL: Record<string, string> = { Parent: 'Phụ huynh', Creator: 'Nhà sáng tạo' };
export const STORY_SCOPE_FILTER_LABEL: Record<string, string> = { ...STORY_SCOPE_LABEL, Creator: 'Creator' };
export const CREATOR_TIER_LABEL: Record<string, string> = { Standard: 'Creator', Partner: 'Đối tác' };

export const CREDIT_SOURCE_LABEL: Record<string, string> = {
  Trial: 'Dùng thử',
  Cycle: 'Chu kỳ gói',
  AddOn: 'Gói bổ sung',
  Legacy: 'Gói cũ',
  AdminAdjust: 'Quản trị viên cấp',
  CreatorMonthly: 'Hạn mức nhà sáng tạo',
  CreatorPack: 'Gói nhà sáng tạo',
  EventGrant: 'Sự kiện cấp',
  EventReward: 'Thưởng sự kiện',
};

export function formatMetric(key: string, value: number): string {
  if (MONEY_KEYS.has(key)) return money(value);
  if (PERCENT_KEYS.has(key)) {
    return `${value.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  }
  return count(value);
}

export function optionsOf(labels: Record<string, string>) {
  return Object.entries(labels).map(([value, label]) => ({ value, label }));
}

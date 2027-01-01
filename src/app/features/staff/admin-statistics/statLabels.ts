import type { StatMetric, StatSeriesPoint } from '@/app/types/adminStatistics';
import { count, money, shortMoney } from '@/app/components/stats/statFormat';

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
  creatorFund: 'Quỹ tác giả',
  platformProfit: 'Lợi nhuận nền tảng',
  storiesCreated: 'Truyện được tạo',
  approvalRate: 'Tỉ lệ duyệt',
  publishedStories: 'Truyện đang công khai',
  validReads: 'Lượt đọc hợp lệ',
  repeatRate: 'Tỉ lệ mua lại',
  totalCostVnd: 'Chi phí AI',
  totalTokens: 'Token đã dùng',
  costPerCompletedStoryVnd: 'Chi phí / truyện hoàn thành',
  p90TokensPerStory: 'Token / truyện (p90)',
  medianTokensPerStory: 'Token / truyện (trung vị)',
  failedTokenShare: 'Token từ lần gọi lỗi',
  uncostedTokenShare: 'Token chưa có giá',
  costToRevenueRate: 'Chi phí / doanh thu',
  completedStories: 'Truyện hoàn thành',
  budgetExhausted: 'Lượt hết ngân sách',
  toppedUp: 'Lượt dùng thêm',
  abandonedCharged: 'Bỏ dở bị trừ lượt',
  abandonedRefunded: 'Bỏ dở được trả lượt',
  totalErrors: 'Lỗi đã ghi nhận',
  affectedUsers: 'Người gặp lỗi',
  affectedStories: 'Truyện bị ảnh hưởng',
  systemErrors: 'Lỗi hệ thống',
};

/** Tên trang mở ra khi bấm số liệu phụ huynh. */
export const PARENTS_PLACE = 'Tài khoản phụ huynh';

const MONEY_KEYS: ReadonlySet<string> = new Set([
  'revenue', 'averageOrderValue', 'creatorFund', 'platformProfit', 'totalCostVnd', 'costPerCompletedStoryVnd', 'costVnd',
]);

/** Tỷ lệ của tab Chi phí AI: API trả dạng 0–1 (khác các khoá …Rate cũ dạng 0–100), hiện ×100 tới 2 chữ số để 0,09% không thành 0%. */
export const RATIO_KEYS: ReadonlySet<string> = new Set(['failedTokenShare', 'uncostedTokenShare', 'costToRevenueRate']);

export const PLAN_TYPE_LABEL: Record<string, string> = {
  Reading: 'Gói Đọc',
  Creative: 'Gói Sáng tạo',
  AddOn: 'Gói bổ sung',
  CreatorMonthly: 'Gói tháng nhà sáng tạo',
  CreatorPack: 'Gói nhà sáng tạo (mua một lần)',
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
/** Phạm vi truyện, không phải người viết: bản chia sẻ của phụ huynh cũng thuộc nhóm cộng đồng. */
export const STORY_SCOPE_LABEL: Record<string, string> = { Parent: 'Truyện gia đình', Creator: 'Truyện cộng đồng' };
export const AUTHOR_ROLE_LABEL: Record<string, string> = { ContentCreator: 'Nhà sáng tạo', User: 'Phụ huynh' };
export const CREATOR_TIER_LABEL: Record<string, string> = { Standard: 'Tiêu chuẩn', Partner: 'Đối tác' };

/** Nguồn cấp lượt AI: ghi rõ ai nhận và vì sao, để "Gói nhà sáng tạo" không bị đọc nhầm với "Gói Sáng tạo" của phụ huynh. */
export const CREDIT_SOURCE_LABEL: Record<string, string> = {
  Trial: 'Cấp dùng thử (tài khoản mới)',
  Cycle: 'Gói tháng',
  AddOn: 'Gói bổ sung',
  Legacy: 'Gói cũ',
  AdminAdjust: 'Admin cấp thêm',
  CreatorMonthly: 'Hạn mức miễn phí hằng tháng của nhà sáng tạo',
  CreatorPack: 'Gói nhà sáng tạo mua một lần (đã ngừng bán)',
  EventGrant: 'Sự kiện cấp',
  EventReward: 'Thưởng sự kiện',
  RefundGrace: 'Lượt trả lại do lỗi AI (có thời gian dùng thêm)',
};

export function formatMetric(key: string, value: number): string {
  const unit = key === 'avgReviewHours' ? 'giờ' : key === 'avgMinutesPerChild' ? 'phút' : '';
  if (unit) return `${value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} ${unit}`;
  if (MONEY_KEYS.has(key)) return money(value);
  if (RATIO_KEYS.has(key)) {
    return `${(value * 100).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%`;
  }
  if (/(?:Rate|Accuracy)$/.test(key)) {
    return `${value.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  }
  return count(value);
}

/** Số trên trục biểu đồ: tiền viết gọn ('2 tr'), chỉ số khác giữ như formatMetric. */
export const formatAxis = (key: string, value: number): string =>
  MONEY_KEYS.has(key) ? shortMoney(value) : formatMetric(key, value);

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
  Cleared: 'Cho qua sau kiểm tra',
  Blocked: 'Chặn sau kiểm tra',
  Dismissed: 'Đã bác bỏ',
  Archived: 'Đã lưu trữ',
  Escalated: 'Đã chuyển cấp',
  Withdrawn: 'Đã rút',
  Removed: 'Đã gỡ',
  Closed: 'Đã đóng',
};

export const INVERT_KEYS = new Set([
  'avgReviewHours', 'guardrailBlocked', 'contentReports',
  'totalCostVnd', 'costPerCompletedStoryVnd', 'p90TokensPerStory', 'failedTokenShare', 'costToRevenueRate',
  'totalErrors', 'affectedUsers', 'affectedStories', 'systemErrors',
]);

/** Nhóm % ngân sách token đã dùng của lượt AI, theo đúng thứ tự API trả. */
export const BUDGET_USAGE_LABEL: Record<string, string> = {
  lt10: 'Dưới 10%',
  '10to30': '10–30%',
  '30to50': '30–50%',
  '50to100': '50–100%',
  exhausted: 'Hết ngân sách',
};

/** Nguồn lỗi của bước AI bị lỗi. */
export const FAILURE_SOURCE_LABEL: Record<string, string> = {
  system: 'Hệ thống',
  user: 'Người dùng',
  unknown: 'Chưa rõ',
};

/** Bước gặp lỗi ở tab Lỗi AI, theo thứ tự người dùng đi qua. */
export const AI_ERROR_STEP_LABEL: Record<string, string> = {
  idea: 'Ý tưởng',
  outline: 'Dàn ý',
  content: 'Viết truyện',
  learning: 'Học liệu',
  media: 'Tranh và giọng đọc',
  assistance: 'Hỗ trợ viết',
  safetyCheck: 'Kiểm tra an toàn',
};

/** Nhóm lỗi AI do backend gom từ mã lỗi gốc. */
export const AI_ERROR_CATEGORY_LABEL: Record<string, string> = {
  blockedContent: 'Nội dung không phù hợp',
  providerBusy: 'Dịch vụ AI quá tải',
  timeout: 'AI phản hồi quá lâu',
  interrupted: 'Bị ngắt giữa chừng',
  contextChanged: 'Truyện hoặc hồ sơ bé đã thay đổi',
  qualityNotMet: 'Kết quả AI chưa đạt yêu cầu',
  invalidOutput: 'AI trả kết quả sai định dạng',
  providerUnavailable: 'Dịch vụ AI gặp sự cố',
  other: 'Lỗi khác',
};

/** Loại việc của lần gọi AI (khoá do backend nhóm theo endpoint). */
export const AI_OPERATION_LABEL: Record<string, string> = {
  outline: 'Dàn ý',
  content: 'Nội dung',
  vocabulary: 'Từ vựng',
  quiz: 'Câu hỏi',
  listening: 'Tương tác nghe',
  grayZone: 'Kiểm duyệt vùng xám',
  other: 'Khác',
};

/** Các việc làm media: chỉ có trong biểu đồ chi phí, không có trong biểu đồ token. */
export const AI_MEDIA_OPERATION_LABEL: Record<string, string> = {
  image: 'Tạo ảnh',
  imageReview: 'Kiểm tra ảnh',
  speech: 'Giọng đọc',
  wordTiming: 'Căn chữ theo giọng đọc',
  mediaPlanning: 'Chuẩn bị ảnh và giọng đọc',
  storytelling: 'Soạn hỏi đáp cùng bé',
};

/** Chỉ số là tỉ lệ 0–100: mức thay đổi hiện theo điểm phần trăm. */
export const POINT_KEYS = new Set(['repeatRate', 'approvalRate', 'quizAccuracy']);

/** Trung bình và tỉ lệ: ngày không có dữ liệu được API trả 0 nên không vẽ đường nhỏ trong thẻ. */
export const NO_TREND_KEYS: ReadonlySet<string> = new Set([
  'repeatRate', 'averageOrderValue', 'approvalRate', 'avgReviewHours', 'avgMinutesPerChild', 'quizAccuracy',
]);

/** Số câu trả lời đi kèm tỉ lệ trả lời đúng của một mốc, để biết tỉ lệ dựa trên bao nhiêu câu. */
export const chartNote = (metric: string, { quizAnswers }: Record<string, number>): string | undefined =>
  (metric === 'quizAccuracy' && quizAnswers ? `${formatMetric('quizAnswers', quizAnswers)} câu trả lời` : undefined);

/** Tỉ lệ trả lời đúng của mốc không có câu trả lời nào là chưa có dữ liệu, không phải 0%. */
export function chartValue(metric: string, values: Record<string, number>): number | null {
  // Backend cũ chưa trả quizAnswers: chỉ biết chắc khi mốc đó không có bé nào đọc.
  const noAnswers = values.quizAnswers === undefined
    ? values.activeChildren === 0 && values.completedReadings === 0
    : values.quizAnswers === 0;
  return metric === 'quizAccuracy' && values.quizAccuracy === 0 && noAnswers ? null : values[metric];
}

export function isAllZero(summary: Record<string, StatMetric>, keys: readonly string[]): boolean {
  return keys.every((key) => summary[key]?.value === 0);
}

/** Chỉ số trong thẻ khác tên với chỉ số theo thời gian ở tab Chi phí AI. */
export const CARD_SERIES_KEY: Record<string, string> = { totalCostVnd: 'costVnd', totalTokens: 'tokens' };

/** "Cả kỳ: 80 · Kỳ trước: 57" cho biểu đồ của `metric`; chỉ số không có tổng thì null. */
export function periodTotal(metric: string, summary: Record<string, StatMetric>): string | null {
  const card = Object.keys(CARD_SERIES_KEY).find((key) => CARD_SERIES_KEY[key] === metric) ?? metric;
  const total = summary[card];
  if (!total) return null;
  return `Cả kỳ: ${formatMetric(card, total.value)}`
    + (total.previous === null ? '' : ` · Kỳ trước: ${formatMetric(card, total.previous)}`)
    // Người gặp lỗi ở nhiều ngày có mặt ở nhiều cột, nên cộng các cột có thể lớn hơn tổng.
    + (metric === 'affectedUsers' ? ' (mỗi người tính một lần)' : '');
}

/** Một mốc của biểu đồ doanh thu cộng dồn. */
export const revenuePoint = ({ bucketStart, bucketEnd, values }: StatSeriesPoint) => ({
  bucketStart, bucketEnd, value: values.revenue ?? 0, paidTransactions: values.paidTransactions,
});

import type { QuantityDiscount } from './backendContracts';

/** Đối tượng áp dụng gói đăng ký */
export type PlanAudience = 'User' | 'Creator';

/** Loại gói đăng ký có thể tạo mới */
export type CreatablePlanType = 'Reading' | 'Creative' | 'AddOn' | 'CreatorMonthly';

/** Quyền lợi chi tiết của gói đăng ký */
export interface PlanBenefitsInput {
  /** Số hồ sơ trẻ em tối đa */
  maxChildProfiles: number;
  /** Số truyện thư viện mới mỗi tuần (null nếu không giới hạn) */
  weeklyNewLibraryStories: number | null;
  /** Cho phép sao chép mẫu lộ trình đọc */
  canCopyRoadmapTemplates: boolean;
  /** Số lượt đọc to mỗi tháng (null nếu không giới hạn) */
  readAloudPerMonth: number | null;
  /** Số lượt trợ lý viết mỗi ngày */
  writingAssistPerDay: number;
}

/** Phần cộng thêm của Gói bổ sung; hết hạn cùng chu kỳ gói hiện tại của phụ huynh. */
export interface AddOnBenefits {
  /** Số hồ sơ trẻ cộng thêm (0–10) */
  childProfiles: number;
  /** Số lượt đọc thư viện cộng thêm vào hạn mức của chu kỳ (0–10.000) */
  libraryStories: number;
  /** Số lượt trợ lý viết cộng thêm mỗi ngày (0–1.000) */
  writingAssistPerDay: number;
}

/** Yêu cầu tạo mới gói đăng ký */
export interface CreateSubscriptionPlanRequest {
  /** Tên hiển thị của gói */
  name: string;
  /** Đối tượng người dùng áp dụng */
  audience: PlanAudience;
  /** Loại gói đăng ký */
  planType: CreatablePlanType;
  /** Giá gói bằng đơn vị VNĐ */
  priceVnd: number;
  /** Số lượt tạo AI được cấp */
  aiCredits: number;
  /** Số lượt gửi duyệt truyện được cấp */
  submitCredits: number;
  /** Trạng thái kích hoạt của gói */
  isActive: boolean;
  /** Quyền lợi đi kèm gói */
  benefits?: PlanBenefitsInput | null;
  /** Phần cộng thêm, chỉ gửi với Gói bổ sung của phụ huynh */
  addOnBenefits?: AddOnBenefits;
  /** Số đơn vị tối đa mỗi lần mua; bỏ trống là 1 */
  maxQuantity?: number;
  /** Bậc giảm giá theo số lượng; bỏ trống là không giảm */
  quantityDiscounts?: QuantityDiscount[];
}

/** Cài đặt toàn hệ thống cho các gói dịch vụ và lượt dùng */
export interface PlanSettings {
  /** Tỷ lệ phần trăm phân bổ cho quỹ đọc */
  readingFundPercent: number;
  /** Tỷ lệ phần trăm phân bổ cho quỹ sáng tạo */
  creativeFundPercent: number;
  /** Số dư tối thiểu để Creator được chi (VND); 0 = không có mức tối thiểu */
  minimumPayoutVnd: number;
  /** Ngày trong tháng (1–28, giờ Việt Nam) chốt kỳ thu nhập Creator của tháng trước */
  creatorPeriodCloseDay: number;
  payoutAccountChangeHoldDays?: number;
  /** Số lượt AI hàng tháng của Creator */
  creatorMonthlyAiCredits: number;
  /** Số lượt gửi duyệt hàng tháng của Creator */
  creatorMonthlySubmitCredits: number;
  /** Số lượt AI hàng tháng của Đối tác */
  partnerMonthlyAiCredits: number;
  /** Số lượt gửi duyệt hàng tháng của Đối tác */
  partnerMonthlySubmitCredits: number;
  /** Số lượt gửi duyệt truyện chia sẻ hàng tháng của phụ huynh; backend cũ không trả. */
  parentMonthlySubmitCredits?: number;
  /** Thời gian đọc tối thiểu (giây) để ghi nhận hoàn thành */
  minimumReadSeconds: number;
  /** Số lượt đọc hợp lệ tối đa mỗi truyện của một trẻ trong ngày */
  validReadsPerStoryPerChildPerDay: number;
  /** Số lượt đọc hợp lệ tối đa của một trẻ trong ngày */
  validReadsPerChildPerDay: number;
  /** Số lượt đọc hợp lệ tối đa của một gia đình trong tháng */
  validReadsPerFamilyPerMonth: number;
  /** Số lượt AI dùng thử khi tạo tài khoản */
  trialAiCredits: number;
  /** Số hồ sơ trẻ em tối đa cho tài khoản miễn phí */
  freeMaxChildProfiles: number;
  /** Số truyện mới từ thư viện mỗi tuần cho tài khoản miễn phí (null nếu không giới hạn) */
  freeWeeklyNewLibraryStories: number | null;
  /** Cho phép tài khoản miễn phí sao chép mẫu lộ trình */
  freeCanCopyRoadmapTemplates: boolean;
  /** Số lượt đọc to mỗi tháng cho tài khoản miễn phí (null nếu không giới hạn) */
  freeReadAloudPerMonth: number | null;
  /** Số lượt trợ lý viết mỗi ngày cho tài khoản miễn phí */
  freeWritingAssistPerDay: number;
  /** Số lượt trợ lý viết mỗi ngày cho Creator */
  creatorWritingAssistPerDay: number;
  /** Số lượt trợ lý viết mỗi ngày cho Đối tác */
  partnerWritingAssistPerDay: number;
  /** Số ngày tính tiêu chí lên nhà sáng tạo đối tác */
  partnerWindowDays: number;
  /** Số truyện công khai tối thiểu để lên nhà sáng tạo đối tác */
  partnerMinPublishedStories: number;
  /** Tỷ lệ đọc hết tối thiểu để lên nhà sáng tạo đối tác, tính theo phần trăm */
  partnerMinCompletionPercent: number;
  /** Lượt đọc hợp lệ tối thiểu để lên nhà sáng tạo đối tác */
  partnerMinValidReads: number;
  /** Số truyện bị gỡ vì vi phạm tối đa để lên nhà sáng tạo đối tác */
  partnerMaxViolationRemovals: number;
  /** Số lần sinh lại dàn ý miễn phí trong một truyện (mặc định 3). */
  outlineRegenerationLimit: number;
  /** Số lần sinh lại nội dung (mặc định 2) — chỉ lưu, chưa có chức năng sinh lại toàn bộ nội dung. */
  contentRegenerationLimit: number;
  /** Số ảnh được sinh lại trong một truyện (mặc định 3). */
  imageRegenerationLimit: number;
  /** Số lần sinh lại audio trong một truyện (mặc định 2). */
  audioRegenerationLimit: number;
  /** Số lần sinh lại mỗi phần học liệu trong một truyện (mặc định 3); backend cũ không trả. */
  learningRegenerationLimit?: number;
  /** Ngân sách token mỗi lượt tạo truyện AI (10.000–5.000.000); chụp vào lượt lúc giữ lượt. */
  aiTokenBudgetPerCredit: number;
  /** Đơn giá VND cho 1 triệu token vào (0–10.000.000; 0 = chưa nhập giá). */
  aiInputPricePerMillionTokensVnd: number;
  /** Đơn giá VND cho 1 triệu token ra (0–10.000.000; 0 = chưa nhập giá). */
  aiOutputPricePerMillionTokensVnd: number;
  /** Đơn giá VND cho 1 triệu token ảnh tạo ra (0 = chưa nhập giá); backend cũ không trả. */
  aiImageOutputPricePerMillionTokensVnd?: number;
  /** Đơn giá VND cho 1 triệu token giọng đọc tạo ra (0 = chưa nhập giá); backend cũ không trả. */
  aiSpeechOutputPricePerMillionTokensVnd?: number;
  /** Đơn giá VND cho 1 phút nghe lại giọng đọc (0 = chưa nhập giá); backend cũ không trả. */
  aiSpeechToTextPricePerMinuteVnd?: number;
  /** Thời điểm cập nhật cấu hình lần cuối */
  updatedAt: string | null;
}

/** Dữ liệu cập nhật cài đặt gói hệ thống */
export type UpdatePlanSettingsRequest = Omit<PlanSettings, 'updatedAt'>;

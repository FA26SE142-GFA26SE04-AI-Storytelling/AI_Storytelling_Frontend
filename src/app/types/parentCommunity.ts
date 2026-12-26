/** Bản chia sẻ lên cộng đồng của phụ huynh (`/parent/community-stories`). */
export interface CommunityShare {
  storyId: number;
  sourceStoryId: number | null;
  title: string;
  coverImageUrl: string | null;
  /** Trạng thái truyện: Draft, MediaProcessing, MediaReview, Ready, Archived… */
  status: string;
  /** Trạng thái duyệt của phiên bản hiện hành: None, Pending, Approved, ChangesRequested, Rejected. */
  reviewStatus: string;
  isPublished: boolean;
  isLocked: boolean;
  isTrashed: boolean;
  openReviewItemId: number | null;
  /** Lý do của lần trả về, từ chối hoặc gỡ gần nhất. */
  lastDecisionReason: string | null;
  createdAt: string;
  /** Đã xin gỡ, kiểm duyệt viên chưa xử lý; truyện vẫn đang công khai. */
  removalPending: boolean;
}

export interface CreateCommunityShareInput {
  sourceStoryId: number;
  /** Mất mạng rồi thử lại thì gửi đúng mã cũ, backend không tạo bản thứ hai. */
  operationId: string;
  description: string;
  sourceDeclaration: string;
  rightsDeclaration: string;
}

export interface PersonalInfoMatch {
  field: 'title' | 'description' | 'content';
  start: number;
  length: number;
  text: string;
}

export interface PersonalInfoReport {
  storyVersionId: number;
  /** Còn email hoặc số điện thoại: không được gửi duyệt. */
  hasContactInfo: boolean;
  /** Tên bé hoặc tên phụ huynh còn trong truyện: được gửi nếu xác nhận. */
  warnings: PersonalInfoMatch[];
}

export interface SubmitCommunityShareInput {
  storyVersionId: number;
  contentCategoryIds: number[];
  consentToPublish: boolean;
  acknowledgePersonalInfo: boolean;
}

export interface ParentSubmitQuota {
  monthlyAllowance: number;
  /** Gồm cả lượt miễn phí của tháng và lượt mua thêm. */
  remaining: number;
  resetsAt: string;
  /** Phần mua thêm trong `remaining`; bỏ trống khi Backend cũ. */
  purchasedRemaining?: number;
  /** Hạn sớm nhất của phần mua thêm; null khi không có. */
  purchasedExpiresAt?: string | null;
}

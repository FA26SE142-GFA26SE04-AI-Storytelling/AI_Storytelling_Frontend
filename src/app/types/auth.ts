export interface UserProfile {
  id: number;
  username: string;
  email: string;
  fullName: string;
  phoneNumber?: string | null;
  avatarUrl?: string | null;
  role: string;
  status: string;
  /** Nhà sáng tạo đối tác (backend tính theo cấp hiện tại); thiếu trường coi như không. */
  isPartner?: boolean;
}

export interface AuthResponseData {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresInSeconds: number;
  user: UserProfile;
}

/** Vai trò vận hành (Luồng 5) — tách khỏi Parent. */
export const STAFF_ROLES = ['Administrator', 'Moderator', 'ContentCreator'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export const isStaffRole = (role?: string | null): role is StaffRole => !!role && (STAFF_ROLES as readonly string[]).includes(role);

export interface ApiResponse<T> {
  /** HTTP status; 0 means no response (network failure or cancellation). */
  status?: number;
  success: boolean;
  message: string;
  data: T | null;
  errors?: string[] | null;
}

export interface LoginRequest {
  identifier: string;
  password: string;
}

export interface RegisterRequest {
  username: string;
  email: string;
  fullName: string;
  password: string;
  confirmPassword: string;
  phoneNumber?: string;
  role?: number;
}

/** Đăng ký Content Creator: thêm giới thiệu bản thân (20–1000 ký tự) và link portfolio (không bắt buộc, ≤ 500 ký tự). */
export interface RegisterCreatorRequest extends Omit<RegisterRequest, 'role'> {
  introduction: string;
  portfolioUrl?: string | null;
}

export interface VerifyEmailRequest {
  email: string;
  otp: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
  /** Giữ lại phiên đang dùng; backend thu hồi mọi phiên khác. */
  currentRefreshToken?: string | null;
}

/** Luồng 1 Bước 1.1b — sửa họ tên, ảnh đại diện. */
export interface UpdateProfileRequest {
  fullName: string;
  avatarUrl?: string | null;
}

export interface OwnedChildProfileSummary {
  id: number;
  nickname: string;
  status: string;
}

/** Trước khi xoá tài khoản: hồ sơ bé còn lại sẽ bị xoá vĩnh viễn cùng tài khoản nếu người dùng đồng ý. */
export interface DeleteAccountPreview {
  childProfiles: OwnedChildProfileSummary[];
  /** Truyện chia sẻ đang ở thư viện cộng đồng, sẽ rời thư viện khi xoá tài khoản. */
  publishedStoryCount?: number;
  /** Thu nhập chưa được chi trả, sẽ mất khi xoá tài khoản. */
  unpaidBalanceVnd?: number;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  email: string;
  resetToken: string;
  newPassword: string;
  confirmPassword: string;
}

/** Một dòng nhật ký hoạt động (`/Auth/me/audit-log`, `/ChildProfile/{id}/audit-log`). */
export interface AuditLogEntry { id: number; actorUserId: number | null; action: string; entityType: string; entityId: number; occurredAt: string }

/** Gói dịch vụ đang bán (`/Payment/plans`). */

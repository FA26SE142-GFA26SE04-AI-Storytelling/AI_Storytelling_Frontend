import type { ApiResponse, AuditLogEntry, ChangePasswordRequest, DeleteAccountPreview, UpdateProfileRequest, UserProfile } from '@/app/types/auth';
import type { PagedResult } from '@/app/types/story';
import type { LoginSession } from '@/app/types/supervision';
import { apiRequest } from './apiClient';
import { authService } from './authService';

/** Luồng 1 Bước 1.1, 1.1b: xác thực email, thông tin cá nhân, đổi email, đổi mật khẩu, phiên đăng nhập, xoá tài khoản. */
export const accountService = {
  verifyEmail(email: string, otp: string): Promise<ApiResponse<null>> {
    return apiRequest('/Auth/verify-email', 'Mã xác thực không đúng hoặc đã hết hạn.', { method: 'POST', body: { email, otp }, anonymous: true });
  },

  /** Luồng 5 Bước 5.1b — người được mời làm Moderator đặt mật khẩu bằng mã mời trong email. */
  activateStaff(data: { email: string; inviteToken: string; newPassword: string; confirmPassword: string; commitmentAccepted: boolean }): Promise<ApiResponse<null>> {
    return apiRequest('/Auth/staff-activation', 'Mã mời không đúng hoặc đã hết hạn.', { method: 'POST', body: data, anonymous: true });
  },

  resendVerificationEmail(email: string): Promise<ApiResponse<null>> {
    return apiRequest('/Auth/resend-verification-email', 'Không gửi lại được mã xác thực.', { method: 'POST', body: { email }, anonymous: true });
  },

  /** Thành công thì backend thu hồi mọi phiên khác, giữ phiên đang dùng. */
  changePassword(data: ChangePasswordRequest): Promise<ApiResponse<null>> {
    const currentRefreshToken = authService.getStoredRefreshToken();
    return apiRequest('/Auth/change-password', 'Không đổi được mật khẩu.', { method: 'POST', body: { ...data, currentRefreshToken } });
  },

  updateProfile(data: UpdateProfileRequest): Promise<ApiResponse<UserProfile>> {
    return apiRequest('/Auth/me', 'Không lưu được thông tin.', { method: 'PUT', body: { fullName: data.fullName.trim(), avatarUrl: data.avatarUrl?.trim() || null } });
  },

  /** Ảnh đại diện tải từ máy (JPG, PNG, WebP, tối đa 2 MB); trả hồ sơ mới kèm link ảnh. */
  uploadAvatar(file: File): Promise<ApiResponse<UserProfile>> {
    const form = new FormData();
    form.append('file', file, file.name);
    return apiRequest('/Auth/me/avatar', 'Không tải được ảnh đại diện.', { method: 'POST', form });
  },

  removeAvatar(): Promise<ApiResponse<UserProfile>> {
    return apiRequest('/Auth/me/avatar', 'Không gỡ được ảnh đại diện.', { method: 'DELETE' });
  },

  /** Bước 1.1b — gửi OTP tới email mới; email chỉ đổi sau khi xác nhận OTP. */
  requestEmailChange(currentPassword: string, newEmail: string): Promise<ApiResponse<null>> {
    return apiRequest('/Auth/change-email', 'Không gửi được mã xác thực tới email mới.', { method: 'POST', body: { currentPassword, newEmail: newEmail.trim() } });
  },

  confirmEmailChange(otp: string): Promise<ApiResponse<null>> {
    return apiRequest('/Auth/change-email/confirm', 'Mã xác thực không đúng hoặc đã hết hạn.', { method: 'POST', body: { otp: otp.trim() } });
  },

  getDeleteAccountPreview(): Promise<ApiResponse<DeleteAccountPreview>> {
    return apiRequest('/Auth/me/delete-preview', 'Không kiểm tra được tài khoản.');
  },

  /** `forfeitVnd`: số dư người dùng đã thấy khi đồng ý bỏ; backend trả 409 nếu số dư đã khác. */
  deleteAccount(currentPassword: string, deleteChildProfiles: boolean, forfeitVnd?: number): Promise<ApiResponse<null>> {
    return apiRequest('/Auth/me', 'Không xoá được tài khoản.', { method: 'DELETE', body: { currentPassword, deleteChildProfiles, ...(forfeitVnd ? { forfeitBalance: true, expectedForfeitVnd: forfeitVnd } : {}) } });
  },

  listSessions(): Promise<ApiResponse<LoginSession[]>> {
    return apiRequest('/Auth/sessions', 'Không tải được danh sách phiên đăng nhập.');
  },

  revokeSession(sessionId: number): Promise<ApiResponse<null>> {
    return apiRequest(`/Auth/sessions/${sessionId}`, 'Không đăng xuất được phiên này.', { method: 'DELETE' });
  },

  logoutAllDevices(): Promise<ApiResponse<null>> {
    return apiRequest('/Auth/logout-all-devices', 'Không đăng xuất được khỏi mọi thiết bị.', { method: 'POST' });
  },

  /** Lịch sử hoạt động do chính tài khoản này thực hiện. */
  myAuditLog(pageIndex = 1): Promise<ApiResponse<PagedResult<AuditLogEntry>>> {
    return apiRequest(`/Auth/me/audit-log?pageIndex=${pageIndex}&pageSize=20&isDescending=true`, 'Không tải được lịch sử hoạt động.');
  },

};

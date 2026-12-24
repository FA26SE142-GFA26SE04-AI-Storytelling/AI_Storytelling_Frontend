import { afterEach, describe, expect, it, vi } from 'vitest';
import { authService } from '@/app/services/authService';
import { accountService } from '@/app/services/accountService';
import { childAccessService } from '@/app/services/childAccessService';
import { childProfileService } from '@/app/services/childProfileService';

const okBody = (data: unknown = null) => new Response(JSON.stringify({ success: true, message: 'OK', data }));
const bodyOf = (init?: RequestInit) => JSON.parse(String(init?.body));

afterEach(() => vi.restoreAllMocks());

describe('Luồng 1 — hợp đồng API đã đăng nhập', () => {
  it.each([
    ['tiếp tục hồ sơ', () => childProfileService.resumeChildProfile(4, true), '/ChildProfile/4/resume', { acceptCurrentConsent: true }],
    ['đổi email', () => accountService.requestEmailChange('pw', ' moi@x.vn '), '/Auth/change-email', { currentPassword: 'pw', newEmail: 'moi@x.vn' }],
    ['xác nhận đổi email', () => accountService.confirmEmailChange(' 654321 '), '/Auth/change-email/confirm', { otp: '654321' }],
    ['sửa thông tin', () => accountService.updateProfile({ fullName: ' Thu Hà ', avatarUrl: '' }), '/Auth/me', { fullName: 'Thu Hà', avatarUrl: null }],
    ['xoá tài khoản', () => accountService.deleteAccount('pw', true), '/Auth/me', { currentPassword: 'pw', deleteChildProfiles: true }],
    ['xoá tài khoản và bỏ số dư', () => accountService.deleteAccount('pw', true, 5000), '/Auth/me', { currentPassword: 'pw', deleteChildProfiles: true, forfeitBalance: true, expectedForfeitVnd: 5000 }],
  ] as const)('%s gửi đúng tên trường backend', async (_name, call, route, payload) => {
    const spy = vi.spyOn(authService, 'authenticatedFetch').mockResolvedValue(okBody());
    await call();
    expect(String(spy.mock.calls[0][0])).toContain(route);
    expect(bodyOf(spy.mock.calls[0][1])).toEqual(payload);
  });

  it('lưu avatar qua hồ sơ bé, không qua ChildAccessCredential', async () => {
    const spy = vi.spyOn(authService, 'authenticatedFetch').mockResolvedValue(okBody());
    await childProfileService.updateChildProfile(3, { nickname: ' Na ', ageBand: 'Age_9_10', avatarId: 'cat' });
    expect(String(spy.mock.calls[0][0])).toContain('/ChildProfile/3');
    expect(spy.mock.calls[0][1]?.method).toBe('PUT');
    expect(bodyOf(spy.mock.calls[0][1])).toEqual({ nickname: 'Na', ageBand: 'Age_9_10', age: null, birthMonth: null, birthYear: null, language: 'vi', avatarId: 'cat' });
    expect('setCredential' in childAccessService).toBe(false);
  });

  it('gửi tuổi cụ thể và ảnh đại diện khi tạo, tuổi khi sửa hồ sơ bé', async () => {
    const spy = vi.spyOn(authService, 'authenticatedFetch').mockResolvedValue(okBody());
    await childProfileService.createChildProfile({ nickname: 'An', ageBand: 'Age_6_8', age: 6, avatarId: 'rabbit' });
    await childProfileService.updateChildProfile(1, { nickname: 'An', ageBand: 'Age_6_8', age: 7 });
    expect(bodyOf(spy.mock.calls[0][1])).toMatchObject({ ageBand: 'Age_6_8', age: 6, avatarId: 'rabbit' });
    expect(bodyOf(spy.mock.calls[1][1])).toMatchObject({ ageBand: 'Age_6_8', age: 7 });
  });

  it('gửi tháng/năm sinh khi tạo và sửa hồ sơ bé', async () => {
    const spy = vi.spyOn(authService, 'authenticatedFetch').mockResolvedValue(okBody());
    await childProfileService.createChildProfile({ nickname: 'An', ageBand: 'Age_6_8', age: 6, birthMonth: 3, birthYear: 2020 });
    await childProfileService.updateChildProfile(1, { nickname: 'An', ageBand: 'Age_6_8', age: 6, birthMonth: 3, birthYear: 2020 });
    expect(bodyOf(spy.mock.calls[0][1])).toMatchObject({ birthMonth: 3, birthYear: 2020 });
    expect(bodyOf(spy.mock.calls[1][1])).toMatchObject({ birthMonth: 3, birthYear: 2020 });
  });

  it('gửi chế độ đọc trong hồ sơ học tập', async () => {
    const spy = vi.spyOn(authService, 'authenticatedFetch').mockResolvedValue(okBody());
    await childProfileService.setLearningProfile(3, { readingLevel: 2, readingMode: 'ReadFirst', targetSkillCodes: ['DetailRecall'], topics: [] });
    expect(bodyOf(spy.mock.calls[0][1])).toEqual({ readingLevel: 2, readingMode: 'ReadFirst', targetSkillCodes: ['DetailRecall'], topics: [] });
  });

  it('đổi mật khẩu gửi kèm refresh token để giữ phiên đang dùng', async () => {
    vi.spyOn(authService, 'getStoredRefreshToken').mockReturnValue('rt-1');
    const spy = vi.spyOn(authService, 'authenticatedFetch').mockResolvedValue(okBody());
    await accountService.changePassword({ currentPassword: 'a1', newPassword: 'b2b2b2b2', confirmPassword: 'b2b2b2b2' });
    expect(bodyOf(spy.mock.calls[0][1]).currentRefreshToken).toBe('rt-1');
  });

  it('báo lỗi khi backend trả 4xx', async () => {
    vi.spyOn(authService, 'authenticatedFetch').mockResolvedValue(new Response(JSON.stringify({ success: false, message: 'Mã OTP không chính xác.', data: null }), { status: 400 }));
    const r = await accountService.confirmEmailChange('000000');
    expect(r.success).toBe(false);
    expect(r.message).toBe('Mã OTP không chính xác.');
  });
});

describe('Luồng 1 — hợp đồng API không cần đăng nhập', () => {
  it.each([
    ['xác thực email', () => accountService.verifyEmail('a@x.vn', '123456'), '/Auth/verify-email', { email: 'a@x.vn', otp: '123456' }],
    ['bé đăng nhập bằng QR', () => childAccessService.loginWithEasyLogin('s3cr3t'), '/ChildAccessCredential/easylogin/login', { secret: 's3cr3t' }],
  ] as const)('%s gửi đúng tên trường backend', async (_name, call, route, payload) => {
    const spy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(okBody());
    await call();
    expect(String(spy.mock.calls[0][0])).toContain(route);
    expect(bodyOf(spy.mock.calls[0][1])).toEqual(payload);
  });
});

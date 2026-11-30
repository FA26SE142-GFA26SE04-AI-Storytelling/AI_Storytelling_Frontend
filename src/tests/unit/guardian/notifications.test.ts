import { afterEach, describe, expect, it, vi } from 'vitest';
import { isUnread, notificationKey, notificationTarget, notificationText } from '@/app/lib/notifications';
import { authService } from '@/app/services/authService';
import { guardianService } from '@/app/services/guardianService';
import type { AppNotification } from '@/app/types/progress';

const n = (type: string, extra: Partial<AppNotification> = {}): AppNotification => ({ id: 1, type, payload: null, status: 'Unread', readAt: null, createdAt: '2026-10-18T00:00:00Z', ...extra });

afterEach(() => vi.restoreAllMocks());

describe('thông báo trong app', () => {
  it('đổi type PascalCase của backend sang khoá snake_case', () => {
    expect(notificationKey('SupervisionInvite')).toBe('supervision_invite');
    expect(notificationKey('TotpReset')).toBe('totp_reset');
    expect(notificationKey('hold_mode_alert')).toBe('hold_mode_alert');
  });

  it('hiện câu tiếng Việt cho thông báo backend thay vì tên mã', () => {
    expect(notificationText(n('OwnershipTransferRequest'))).toBe('Có đề nghị chuyển quyền quản lý chính');
    expect(notificationText(n('StorySummarySent'))).toBe('Bé vừa gửi tóm tắt sau khi đọc truyện');
    expect(notificationText(n('SomethingNew'))).toBe('Bạn có thông báo mới');
    expect(notificationText(n('RoadmapTemplateReviewRequested', {
      payload: JSON.stringify({ roadmapName: 'Cùng bạn khám phá và sẻ chia' }),
    }))).toBe('Lộ trình “Cùng bạn khám phá và sẻ chia” đang chờ bạn duyệt');
  });

  it('hiện câu cho thông báo bé lên tuổi và bé quá 10 tuổi', () => {
    expect(notificationText(n('ChildAgedUp', { payload: JSON.stringify({ nickname: 'Bé An', age: 7, ageBandChanged: false }) })))
      .toBe('Bé An vừa tròn 7 tuổi.');
    expect(notificationText(n('ChildAgedUp', { payload: JSON.stringify({ nickname: 'Bé An', age: 9, ageBandChanged: true }) })))
      .toBe('Bé An vừa tròn 9 tuổi. Nhóm tuổi đã đổi, bạn nên xem lại chủ đề chặn và chế độ đọc của bé.');
    expect(notificationText(n('ChildAgeRangeExceeded', { payload: JSON.stringify({ nickname: 'Bé An' }) })))
      .toBe('Bé An đã quá 10 tuổi. Hồ sơ vẫn dùng nội dung của tuổi 10, bạn nên xem lại cài đặt cho bé.');
    expect(notificationText(n('ChildAgedUp'))).toBe('Bé vừa lên tuổi mới, hồ sơ đã được cập nhật');
    expect(notificationTarget(n('ChildAgedUp', { group: 'children' }))).toBe('children');
  });

  it('nhận cả Unread / Read của backend lẫn unread / read của bộ máy cục bộ', () => {
    expect(isUnread(n('X', { status: 'Unread' }))).toBe(true);
    expect(isUnread(n('X', { status: 'Read', readAt: '2026-10-18T01:00:00Z' }))).toBe(false);
    expect(isUnread(n('X', { status: 'read' }))).toBe(false);
  });

  it('mở màn liên quan theo loại hoặc nhóm', () => {
    expect(notificationTarget(n('RoadmapStoryAdded'))).toBe('roadmap');
    expect(notificationTarget(n('RoadmapTemplateReviewRequested', { group: 'moderation' }))).toBe('roadmap');
    expect(notificationTarget(n('SupervisionInvite', { group: 'supervisors' }))).toBe('children');
    expect(notificationTarget(n('StoryModerationResult', { group: 'stories' }))).toBe('library');
    expect(notificationTarget(n('AccountSecurityChanged', { group: 'account' }))).toBe('account');
    expect(notificationTarget(n('ModerationSlaWarning', { group: 'moderation' }))).toBeNull();
  });

  it('xoá thông báo backend gọi DELETE /Notification/{id}', async () => {
    const spy = vi.spyOn(authService, 'authenticatedFetch').mockResolvedValue(new Response(JSON.stringify({ success: true, message: '', data: null })));
    await guardianService.deleteNotification(n('SupervisionInvite', { id: 42 }));
    expect(String(spy.mock.calls[0][0])).toMatch(/\/Notification\/42$/);
    expect(spy.mock.calls[0][1]?.method).toBe('DELETE');
  });

  it('số chưa đọc lấy từ /Notification/unread-count', async () => {
    const spy = vi.spyOn(authService, 'authenticatedFetch').mockResolvedValue(new Response(JSON.stringify({ success: true, message: '', data: 3 })));
    expect(await guardianService.unreadNotificationCount()).toBe(3);
    expect(String(spy.mock.calls[0][0])).toMatch(/\/Notification\/unread-count$/);
  });
});

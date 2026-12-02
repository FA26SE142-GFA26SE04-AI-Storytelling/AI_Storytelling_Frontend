import { afterEach, describe, expect, it, vi } from 'vitest';
import { isUnread, notificationKey, notificationStoryId, notificationTarget, notificationText, staffNotificationAction } from '@/app/lib/notifications';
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
    expect(notificationTarget(n('StoryArchivedByModeration', { payload: JSON.stringify({ storyId: 12 }) }))).toBe('created');
    expect(notificationTarget(n('ContentModerationResult', { payload: JSON.stringify({ storyId: 12 }) }))).toBe('created');
    expect(notificationTarget(n('AccountSecurityChanged', { group: 'account' }))).toBe('account');
    expect(notificationTarget(n('ModerationSlaWarning', { group: 'moderation' }))).toBeNull();
  });

  it('hiển thị tên truyện cho thông báo phê duyệt, yêu cầu sửa, từ chối và gỡ truyện', () => {
    expect(notificationText(n('ContentModerationResult', {
      payload: JSON.stringify({ itemType: 'PublicStoryReview', storyId: 51, storyTitle: 'Mèo Con Dũng Cảm', decision: 'approved' }),
    }))).toBe('Truyện “Mèo Con Dũng Cảm” đã được phê duyệt công khai');

    expect(notificationText(n('ContentModerationResult', {
      payload: JSON.stringify({ itemType: 'PublicStoryReview', storyId: 51, storyTitle: 'Mèo Con Dũng Cảm', decision: 'rejected' }),
    }))).toBe('Truyện “Mèo Con Dũng Cảm” đã bị từ chối duyệt');

    expect(notificationText(n('ContentModerationResult', {
      payload: JSON.stringify({ itemType: 'PublicStoryReview', storyId: 51, storyTitle: 'Mèo Con Dũng Cảm', decision: 'changes_requested' }),
    }))).toBe('Truyện “Mèo Con Dũng Cảm” cần chỉnh sửa theo góp ý kiểm duyệt');

    expect(notificationText(n('ContentModerationResult', {
      payload: JSON.stringify({ itemType: 'PublicStoryRemoval', storyId: 51, storyTitle: 'Mèo Con Dũng Cảm', decision: 'approved' }),
    }))).toBe('Yêu cầu gỡ truyện “Mèo Con Dũng Cảm” đã được chấp thuận');

    expect(notificationText(n('ContentModerationResult', {
      payload: JSON.stringify({ itemType: 'GrayZoneStory', storyId: 52, storyTitle: 'Hành Tinh Xanh', decision: 'Clear' }),
    }))).toBe('Truyện “Hành Tinh Xanh” đã qua kiểm duyệt vùng xám');

    expect(notificationText(n('ContentModerationResult', {
      payload: JSON.stringify({ itemType: 'GrayZoneStory', storyId: 52, storyTitle: 'Hành Tinh Xanh', decision: 'Block' }),
    }))).toBe('Truyện “Hành Tinh Xanh” đã bị chặn sau kiểm duyệt vùng xám');

    expect(notificationText(n('CreatorContentFlagged', {
      payload: JSON.stringify({ storyId: 53, storyTitle: 'Khu Rừng Bí Mật', reason: 'Inappropriate' }),
    }))).toBe('Truyện “Khu Rừng Bí Mật” đã bị gỡ (nội dung không phù hợp)');

    expect(notificationText(n('StoryArchivedByModeration', {
      payload: JSON.stringify({ storyId: 54, storyTitle: 'Bầu Trời Đêm', reason: 'Copyright' }),
    }))).toBe('Truyện “Bầu Trời Đêm” đã bị gỡ (vi phạm bản quyền)');
  });

  it('trích xuất storyId và điều hướng Creator sang my-stories kèm storyId khi nhấn thông báo', () => {
    const flagged = n('CreatorContentFlagged', { payload: JSON.stringify({ storyId: 53, storyTitle: 'Khu Rừng Bí Mật' }) });
    expect(notificationStoryId(flagged)).toBe(53);
    expect(staffNotificationAction(flagged, 'ContentCreator')).toEqual({ page: 'my-stories', target: 53 });
    expect(staffNotificationAction(flagged, 'Moderator')).toBeNull();
    expect(staffNotificationAction(n('RoadmapTemplateReviewRequested'), 'Moderator')).toEqual({ page: 'templates' });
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

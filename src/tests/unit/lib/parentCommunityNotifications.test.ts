import { describe, expect, it } from 'vitest';
import { WORKSPACES } from '@/app/components/shell/nav';
import { createdStoryTarget, notificationQuery, notificationTarget, notificationText } from '@/app/lib/notifications';
import type { AppNotification } from '@/app/types/progress';

const n = (type: string, payload: Record<string, unknown> = {}, group = 'stories') =>
  ({ id: 1, type, group, payload: JSON.stringify(payload), status: 'Unread', readAt: null, createdAt: '2026-12-24T00:00:00Z' }) as AppNotification;

describe('thông báo cũ của phụ huynh từng chia sẻ truyện (tính năng đã ngừng)', () => {
  it('không còn trang Chia sẻ cộng đồng', () => {
    expect(WORKSPACES.map((w) => w.id)).not.toContain('community-share');
  });

  // Bản chia sẻ không nằm trong Truyện của tôi nên chỉ mở trang, không chọn truyện.
  it.each(['PublicStoryReview', 'PublicStoryRemoval', 'ContentReport'])('kết quả duyệt %s mở Truyện của tôi, không kèm id bản chia sẻ', (itemType) => {
    const old = n('content_moderation_result', { itemType, storyId: 70 });
    expect(notificationTarget(old)).toBe('created');
    expect(createdStoryTarget(old)).toBeNull();
  });

  it.each(['creator_content_reported', 'creator_content_flagged', 'content_revision_due_soon', 'content_revision_expired_unpublished'])('%s mở Truyện của tôi, không kèm id bản chia sẻ', (type) => {
    expect(notificationTarget(n(type, { storyId: 70 }))).toBe('created');
    expect(createdStoryTarget(n(type, { storyId: 70 }))).toBeNull();
  });

  it.each(['creator_payout_paid', 'creator_payout_cancelled', 'creator_payout_account_required', 'creator_period_earning_credited'])('%s mở Thông tin cá nhân, nơi có thẻ số dư', (type) => {
    expect(notificationTarget(n(type, {}, 'account'))).toBe('account');
    expect(notificationQuery(n(type, {}, 'account'))).toBeNull();
  });

  it.each([
    ['parent_income_enrollment_required', 'Tính năng chia sẻ truyện lên cộng đồng đã ngừng, bạn không cần đăng ký nữa'],
    ['parent_income_approved', 'Bạn đã được duyệt nhận thu nhập'],
    ['parent_income_rejected', 'Đơn nhận thu nhập chưa được duyệt'],
    ['parent_income_suspended', 'Thu nhập từ truyện chia sẻ đang tạm dừng'],
    ['parent_income_resumed', 'Bạn được tính thu nhập trở lại'],
  ])('%s vẫn có câu tiếng Việt và mở Thông tin cá nhân', (type, text) => {
    expect(notificationText(n(type, {}, 'account'))).toBe(text);
    expect(notificationTarget(n(type, {}, 'account'))).toBe('account');
    expect(notificationQuery(n(type, {}, 'account'))).toBeNull();
  });

  it('truyện riêng của gia đình vẫn mở đúng truyện trong Truyện của tôi', () => {
    for (const own of [n('content_moderation_result', { itemType: 'GrayZoneStory', storyId: 5 }), n('content_moderation_result', { storyId: 5 }), n('story_archived_by_moderation', { storyId: 5 })]) {
      expect(notificationTarget(own)).toBe('created');
      expect(createdStoryTarget(own)).toBe(5);
    }
  });

  it('báo cáo do phụ huynh gửi vẫn mở Thư viện', () => {
    expect(notificationTarget(n('content_report_resolved'))).toBe('library');
    expect(createdStoryTarget(n('content_report_resolved', { storyId: 5 }))).toBeNull();
  });
});

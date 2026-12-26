import { describe, expect, it } from 'vitest';
import { notificationQuery, notificationTarget, notificationText } from '@/app/lib/notifications';
import type { AppNotification } from '@/app/types/progress';

const n = (type: string, payload: Record<string, unknown> = {}, group = 'stories') =>
  ({ id: 1, type, group, payload: JSON.stringify(payload), status: 'Unread', readAt: null, createdAt: '2026-12-24T00:00:00Z' }) as AppNotification;

describe('thông báo của phụ huynh chia sẻ truyện', () => {
  it.each(['PublicStoryReview', 'PublicStoryRemoval', 'ContentReport'])('kết quả duyệt %s mở màn chia sẻ', (itemType) => {
    expect(notificationTarget(n('content_moderation_result', { itemType }))).toBe('community-share');
  });

  it.each(['creator_content_reported', 'creator_content_flagged', 'content_revision_due_soon', 'content_revision_expired_unpublished'])('%s mở màn chia sẻ', (type) => {
    expect(notificationTarget(n(type))).toBe('community-share');
  });

  it.each(['creator_payout_paid', 'creator_payout_cancelled', 'creator_payout_account_required', 'creator_period_earning_credited'])('%s mở tab Thu nhập', (type) => {
    expect(notificationTarget(n(type, {}, 'account'))).toBe('community-share');
    expect(notificationQuery(n(type, {}, 'account'))).toEqual({ tab: 'income' });
  });

  it.each([
    ['parent_income_enrollment_required', 'Hãy đăng ký để tiếp tục nhận thu nhập từ truyện chia sẻ'],
    ['parent_income_approved', 'Bạn đã được duyệt nhận thu nhập'],
    ['parent_income_rejected', 'Đơn nhận thu nhập chưa được duyệt'],
    ['parent_income_suspended', 'Thu nhập từ truyện chia sẻ đang tạm dừng'],
    ['parent_income_resumed', 'Bạn được tính thu nhập trở lại'],
  ])('%s có câu tiếng Việt và mở tab Thu nhập', (type, text) => {
    expect(notificationText(n(type, {}, 'account'))).toBe(text);
    expect(notificationTarget(n(type, {}, 'account'))).toBe('community-share');
    expect(notificationQuery(n(type, {}, 'account'))).toEqual({ tab: 'income' });
  });

  it('truyện riêng của gia đình vẫn mở Truyện của tôi', () => {
    expect(notificationTarget(n('content_moderation_result', { itemType: 'GrayZoneStory' }))).toBe('created');
    expect(notificationTarget(n('content_moderation_result'))).toBe('created');
    expect(notificationTarget(n('story_archived_by_moderation'))).toBe('created');
  });

  it('báo cáo do phụ huynh gửi vẫn mở Thư viện', () => {
    expect(notificationTarget(n('content_report_resolved'))).toBe('library');
  });
});

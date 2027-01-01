import { afterEach, describe, expect, it, vi } from 'vitest';
import { isUnread, notificationEventId, notificationKey, notificationQuery, notificationStoryId, notificationTarget, notificationText, staffNotificationAction } from '@/app/lib/notifications';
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

  it('hiện câu và mở hàng đợi cho thông báo truyện Creator gửi duyệt', () => {
    const fresh = n('PublicStoryReviewRequested', { payload: JSON.stringify({ itemId: 5, storyTitle: 'Bông và Na' }) });
    expect(notificationText(fresh)).toBe('Truyện “Bông và Na” đang chờ bạn duyệt');
    expect(notificationText(n('PublicStoryReviewRequested', { payload: JSON.stringify({ storyTitle: 'Bông và Na', isResubmission: true }) })))
      .toBe('Truyện “Bông và Na” được gửi duyệt lại');
    expect(staffNotificationAction(fresh, 'Moderator')).toEqual({ page: 'queue', query: { itemId: 5 } });
  });

  it('hiện số lượt, số còn lại, lý do và mở Gói & thanh toán khi Admin điều chỉnh lượt', () => {
    const adjusted = (payload: object) => n('CreditAdjusted', { group: 'account', payload: JSON.stringify(payload) });
    expect(notificationText(adjusted({ amount: 2, totalRemaining: 5, reason: 'Bù lỗi tạo truyện' })))
      .toBe('Quản trị viên đã cấp thêm 2 lượt tạo truyện AI cho bạn. Sau điều chỉnh còn 5 lượt. Lý do: Bù lỗi tạo truyện');
    expect(notificationText(adjusted({ amount: -1, totalRemaining: 0, reason: 'Cấp nhầm' })))
      .toBe('Quản trị viên đã trừ 1 lượt tạo truyện AI của bạn. Sau điều chỉnh còn 0 lượt. Lý do: Cấp nhầm');
    expect(notificationText(n('CreditAdjusted'))).toBe('Quản trị viên vừa điều chỉnh lượt tạo truyện AI của bạn');
    expect(notificationTarget(adjusted({ amount: 2 }))).toBe('account-payment');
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
    // Truyện bị gỡ do báo cáo nội dung: mở tab Báo cáo nội dung của Creator.
    expect(staffNotificationAction(flagged, 'ContentCreator')).toEqual({ page: 'content-reports' });
    const flaggedWithReport = n('CreatorContentFlagged', { payload: JSON.stringify({ contentReportId: 9, storyId: 53 }) });
    expect(staffNotificationAction(flaggedWithReport, 'ContentCreator')).toEqual({ page: 'content-reports', query: { reportId: 9 } });
    const reported = n('CreatorContentReported', { payload: JSON.stringify({ contentReportId: 9, storyId: 53, storyTitle: 'Khu Rừng Bí Mật' }) });
    expect(notificationText(reported)).toBe('Truyện “Khu Rừng Bí Mật” vừa bị báo cáo và đang chờ kiểm duyệt viên xem xét');
    expect(staffNotificationAction(reported, 'ContentCreator')).toEqual({ page: 'content-reports', query: { reportId: 9 } });
    const dismissed = n('ContentModerationResult', { payload: JSON.stringify({ itemType: 'ContentReport', decision: 'dismissed', contentReportId: 9, storyId: 53, storyTitle: 'Khu Rừng Bí Mật' }) });
    expect(notificationText(dismissed)).toBe('Báo cáo về truyện “Khu Rừng Bí Mật” đã được xem xét: không vi phạm');
    expect(staffNotificationAction(dismissed, 'ContentCreator')).toEqual({ page: 'content-reports', query: { reportId: 9 } });
    const review = n('ContentModerationResult', { payload: JSON.stringify({ itemType: 'PublicStoryReview', decision: 'approved', storyId: 53 }) });
    expect(staffNotificationAction(review, 'ContentCreator')).toEqual({ page: 'my-stories', target: 53 });
    expect(staffNotificationAction(flagged, 'Moderator')).toBeNull();
    expect(staffNotificationAction(n('RoadmapTemplateReviewRequested'), 'Moderator')).toEqual({ page: 'templates' });
  });

  it('Moderator: báo cáo nội dung nêu tên truyện và mở đúng hồ sơ', () => {
    const reported = n('ContentReported', { payload: JSON.stringify({ contentReportId: 9, moderationItemId: 31, storyId: 53, reason: 'Copyright', storyTitle: 'Khu Rừng Bí Mật' }) });
    expect(notificationText(reported)).toBe('Truyện “Khu Rừng Bí Mật” vừa bị báo cáo, đang chờ bạn xử lý');
    expect(staffNotificationAction(reported, 'Moderator')).toEqual({ page: 'content-reports', query: { itemId: 31 } });
    expect(notificationText(n('ContentReported'))).toBe('Có báo cáo nội dung mới chờ bạn xử lý');
  });

  it('nhân viên bấm thông báo mở đúng trang theo vai trò, sự kiện mở thẳng theo eventId', () => {
    const ev = n('EventResultPublished', { payload: JSON.stringify({ eventId: 7, eventTitle: 'Mùa hè' }) });
    expect(notificationEventId(ev)).toBe(7);
    for (const role of ['Administrator', 'Moderator', 'ContentCreator']) expect(staffNotificationAction(ev, role)).toEqual({ page: 'events', eventId: 7 });
    expect(staffNotificationAction(n('EventEnded', { payload: '{hỏng' }), 'Moderator')).toEqual({ page: 'events' });
    expect(staffNotificationAction(n('ModerationSlaWarning'), 'Administrator')).toEqual({ page: 'queue' });
    expect(staffNotificationAction(n('ModerationSlaWarning'), 'Moderator')).toEqual({ page: 'queue' });
    expect(staffNotificationAction(n('ContentReportEscalated'), 'Administrator')).toEqual({ page: 'queue' });
    expect(staffNotificationAction(n('ContentReportEscalated'), 'Moderator')).toEqual({ page: 'content-reports' });
    expect(staffNotificationAction(n('ContentReported'), 'Moderator')).toEqual({ page: 'content-reports' });
    expect(staffNotificationAction(n('CreatorPayoutPaid'), 'ContentCreator')).toEqual({ page: 'stats', query: { tab: 'payouts' } });
    expect(staffNotificationAction(n('CreatorTierChanged'), 'Administrator')).toEqual({ page: 'creators' });
    expect(staffNotificationAction(n('SubscriptionExpiring'), 'ContentCreator')).toEqual({ page: 'account-plan' });
    expect(staffNotificationAction(n('AdminRoleChanged'), 'Administrator')).toEqual({ page: 'account' });
    expect(staffNotificationAction(n('CommunityLibraryReviewed'), 'ContentCreator')).toEqual({ page: 'my-stories' });
    expect(staffNotificationAction(n('SomethingNew'), 'Administrator')).toBeNull();
  });

  it('phụ huynh: bé lên tuổi, đánh giá, báo cáo nội dung có trang đích dù thiếu nhóm', () => {
    expect(notificationTarget(n('ChildAgeRangeExceeded'))).toBe('children');
    expect(notificationTarget(n('StoryRatingModerated'))).toBe('library');
    expect(notificationTarget(n('ContentReportResolved'))).toBe('library');
    expect(notificationTarget(n('EventAwardApproved', { payload: JSON.stringify({ eventId: 3 }) }))).toBe('events');
  });

  it('URL mở đúng bé, đúng tab, đúng mục từ thông báo', () => {
    expect(notificationQuery(n('StorySummarySent', { childProfileId: 4 }))).toEqual({ childId: '4', tab: 'results' });
    expect(notificationQuery(n('RoadmapCompleted', { childProfileId: 4 }))).toEqual({ childId: '4', tab: 'roadmap' });
    expect(notificationQuery(n('ChildAgedUp', { payload: JSON.stringify({ childProfileId: 9, age: 7 }) }))).toEqual({ childId: '9' });
    expect(notificationQuery(n('RoadmapCompleted'))).toBeNull();
    expect(notificationQuery(n('PaymentConfirmed', { childProfileId: 4 }))).toBeNull();
    expect(staffNotificationAction(n('ModerationSlaWarning', { payload: JSON.stringify({ itemId: 15 }) }), 'Moderator')).toEqual({ page: 'queue', query: { itemId: 15 } });
    expect(staffNotificationAction(n('CreatorPayoutCancelled'), 'ContentCreator')).toEqual({ page: 'stats', query: { tab: 'payouts' } });
    expect(staffNotificationAction(n('CreatorTierChanged'), 'ContentCreator')).toEqual({ page: 'stats' });
  });

  it('chốt kỳ: câu cho Creator theo tình trạng nhận tiền', () => {
    const credited = (extra: Record<string, unknown>) => n('CreatorPeriodEarningCredited', {
      payload: JSON.stringify({ periodId: 12, periodStart: '2026-12-01', periodEnd: '2026-12-11', amountVnd: 763, balanceVnd: 763, minimumPayoutVnd: 0, payoutStatus: 'Due', ...extra }),
    });
    expect(notificationText(credited({})))
      .toBe('Thu nhập kỳ 01/12/2026–11/12/2026 đã vào số dư: +763 đ. Số dư hiện tại 763 đ. Quản trị viên sẽ chuyển khoản cho bạn.');
    expect(notificationText(credited({ payoutStatus: 'BelowMinimum', minimumPayoutVnd: 100000 })))
      .toContain('Chưa đủ mức chi tối thiểu 100.000 đ, số dư được cộng dồn sang kỳ sau.');
    expect(notificationText(credited({ payoutStatus: 'MissingPayoutAccount' })))
      .toMatch(/Bạn chưa có thông tin nhận tiền, hãy cập nhật để được chi trả\.$/);
    expect(notificationText(credited({ amountVnd: undefined }))).toBe('Thu nhập kỳ vừa chốt đã được cộng vào số dư');
    expect(notificationText(n('CreatorPeriodEarningCredited'))).toBe('Thu nhập kỳ vừa chốt đã được cộng vào số dư');
  });

  it('chốt kỳ: câu tổng hợp cho Admin', () => {
    const closed = (extra: Record<string, unknown>) => n('CreatorEarningPeriodClosed', {
      payload: JSON.stringify({ periodId: 12, periodStart: '2026-12-01', periodEnd: '2026-12-11', distributedVnd: 1127, creditedCreators: 2, dueCreators: 1, dueTotalVnd: 763, closedBy: 'Auto', closedByUserId: null, closedByName: null, ...extra }),
    });
    expect(notificationText(closed({})))
      .toBe('Đã chốt kỳ 01/12/2026–11/12/2026 (tự động): chia 1.127 đ cho 2 nhà sáng tạo. 1 nhà sáng tạo chờ chi, tổng 763 đ.');
    const manual = notificationText(closed({ closedBy: 'Admin', closedByUserId: 5, closedByName: 'Nguyễn Văn A', dueCreators: 0, dueTotalVnd: 0 }));
    expect(manual).toContain('(Nguyễn Văn A)');
    expect(manual).toMatch(/Không có nhà sáng tạo nào cần chi\.$/);
    expect(notificationText(closed({ closedBy: 'Admin', closedByName: null }))).toContain('(tự động)');
    expect(notificationText(closed({ distributedVnd: undefined }))).toBe('Một kỳ thu nhập nhà sáng tạo vừa được chốt');
    expect(notificationText(closed({ missingAccountCreators: 1, missingAccountTotalVnd: 7169 })))
      .toBe('Đã chốt kỳ 01/12/2026–11/12/2026 (tự động): chia 1.127 đ cho 2 nhà sáng tạo. 1 nhà sáng tạo chờ chi, tổng 763 đ. 1 nhà sáng tạo chưa có thông tin nhận tiền (7.169 đ).');
    expect(notificationText(closed({ missingAccountCreators: 0, missingAccountTotalVnd: 0 })))
      .toBe('Đã chốt kỳ 01/12/2026–11/12/2026 (tự động): chia 1.127 đ cho 2 nhà sáng tạo. 1 nhà sáng tạo chờ chi, tổng 763 đ.');
  });

  it('chốt kỳ: nhắc Creator bổ sung thông tin nhận tiền', () => {
    const required = (extra: Record<string, unknown>) => n('CreatorPayoutAccountRequired', {
      payload: JSON.stringify({ periodId: 12, periodStart: '2026-12-12', periodEnd: '2026-12-17', balanceVnd: 7169, minimumPayoutVnd: 0, ...extra }),
    });
    expect(notificationText(required({})))
      .toBe('Kỳ 12/12/2026–17/12/2026 đã chốt. Bạn đang có 7.169 đ chờ chi nhưng chưa có thông tin nhận tiền. Hãy nhập ngân hàng, số tài khoản và tên chủ tài khoản ngay để được chi trả.');
    expect(notificationText(required({ balanceVnd: undefined }))).toBe('Hãy bổ sung thông tin nhận tiền để được chi trả');
    expect(notificationText(n('CreatorPayoutAccountRequired'))).toBe('Hãy bổ sung thông tin nhận tiền để được chi trả');
    expect(staffNotificationAction(n('CreatorPayoutAccountRequired'), 'ContentCreator')).toEqual({ page: 'stats', query: { tab: 'payouts' } });
  });

  it('chốt kỳ: bấm thông báo mở tab Nhận tiền / Chi trả', () => {
    expect(staffNotificationAction(n('CreatorPeriodEarningCredited'), 'ContentCreator')).toEqual({ page: 'stats', query: { tab: 'payouts' } });
    expect(staffNotificationAction(n('CreatorEarningPeriodClosed'), 'Administrator')).toEqual({ page: 'creators', query: { tab: 'payouts' } });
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

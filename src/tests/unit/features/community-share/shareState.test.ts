import { describe, expect, it } from 'vitest';
import { SHARE_LABEL, outOfSubmitsText, shareState, shareStep, submitQuotaText } from '@/app/features/community-share/shareState';
import type { CommunityShare } from '@/app/types/parentCommunity';

const share = (over: Partial<CommunityShare> = {}): CommunityShare => ({
  storyId: 1, sourceStoryId: 2, title: 'Truyện', coverImageUrl: null, status: 'Draft', reviewStatus: 'None', isPublished: false,
  isLocked: false, isTrashed: false, openReviewItemId: null, lastDecisionReason: null, createdAt: '2026-12-24T00:00:00Z', removalPending: false, ...over,
});

describe('câu số lượt gửi duyệt', () => {
  const quota = { monthlyAllowance: 2, remaining: 2, resetsAt: '2026-12-31T17:00:00Z' };
  const until = { purchasedExpiresAt: '2027-03-26T05:00:00Z' };

  it.each([
    ['Backend cũ', {}, 'Còn 2 lượt gửi duyệt tháng này'],
    ['không mua thêm', { purchasedRemaining: 0, purchasedExpiresAt: null }, 'Còn 2 lượt gửi duyệt tháng này'],
    ['một lượt mua thêm', { remaining: 3, purchasedRemaining: 1, ...until }, 'Còn 3 lượt gửi duyệt, gồm 1 lượt mua thêm dùng đến 26/03/2027'],
    ['nhiều lượt mua thêm', { remaining: 6, purchasedRemaining: 5, ...until }, 'Còn 6 lượt gửi duyệt, gồm 5 lượt mua thêm, sớm nhất hết hạn 26/03/2027'],
  ])('%s', (_, over, text) => expect(submitQuotaText({ ...quota, ...over })).toBe(text));

  it('hết lượt thì ghi ngày làm mới theo giờ Việt Nam', () => {
    expect(outOfSubmitsText({ ...quota, remaining: 0 })).toBe('Bạn đã hết lượt gửi duyệt. Hãy chờ đến 01/01/2027 hoặc mua thêm lượt.');
  });
});

describe('shareState', () => {
  it.each([
    [{}, 'draft', 'Bản nháp'],
    [{ status: 'MediaProcessing' }, 'media', 'Đang làm tranh và giọng đọc'],
    [{ status: 'MediaReview' }, 'media', 'Đang làm tranh và giọng đọc'],
    [{ status: 'Ready' }, 'ready', 'Sẵn sàng gửi duyệt'],
    [{ status: 'Ready', reviewStatus: 'Pending', openReviewItemId: 5 }, 'pending', 'Chờ duyệt'],
    [{ status: 'Ready', openReviewItemId: 5 }, 'pending', 'Chờ duyệt'],
    [{ status: 'Ready', reviewStatus: 'ChangesRequested' }, 'changes', 'Cần sửa'],
    [{ status: 'Ready', reviewStatus: 'Rejected' }, 'rejected', 'Bị từ chối'],
    [{ status: 'Ready', reviewStatus: 'Approved', isPublished: true }, 'published', 'Đã đăng'],
    [{ status: 'Ready', reviewStatus: 'Approved' }, 'removed', 'Đã gỡ khỏi thư viện'],
    [{ status: 'Archived', isLocked: true }, 'locked', 'Đã bị gỡ và khóa'],
    [{ isTrashed: true }, 'trashed', 'Trong thùng rác'],
  ] as const)('%j → %s', (over, state, label) => {
    expect(shareState(share(over))).toBe(state);
    expect(SHARE_LABEL[state]).toBe(label);
  });

  it('khóa được ưu tiên hơn thùng rác', () => {
    expect(shareState(share({ isLocked: true, isTrashed: true }))).toBe('locked');
  });

  it('đã duyệt nhưng không công khai thì không ghi Đã đăng', () => {
    expect(shareState(share({ status: 'Ready', reviewStatus: 'Approved' }))).not.toBe('published');
  });
});

it('shareStep đi theo trạng thái truyện', () => {
  expect(['Draft', 'MediaProcessing', 'MediaReview', 'Ready'].map(shareStep)).toEqual([1, 2, 2, 3]);
});

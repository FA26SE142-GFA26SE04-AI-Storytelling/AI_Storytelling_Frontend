import { formatVnDate } from '@/app/features/events/eventTime';
import type { CommunityShare, ParentSubmitQuota } from '@/app/types/parentCommunity';

export type ShareState = 'draft' | 'media' | 'ready' | 'pending' | 'changes' | 'rejected' | 'published' | 'removed' | 'locked' | 'trashed';

export const SHARE_LABEL: Record<ShareState, string> = {
  draft: 'Bản nháp',
  media: 'Đang làm tranh và giọng đọc',
  ready: 'Sẵn sàng gửi duyệt',
  pending: 'Chờ duyệt',
  changes: 'Cần sửa',
  rejected: 'Bị từ chối',
  published: 'Đã đăng',
  removed: 'Đã gỡ khỏi thư viện',
  locked: 'Đã bị gỡ và khóa',
  trashed: 'Trong thùng rác',
};

/** Tông màu của `.pill` theo trạng thái. */
export const SHARE_TONE: Record<ShareState, string> = {
  draft: 'draft', media: 'wait', ready: 'ok', pending: 'wait', changes: 'flag', rejected: 'flag', published: 'ok', removed: 'draft', locked: 'flag', trashed: 'draft',
};

/** Một trạng thái duy nhất để hiện cho phụ huynh; trạng thái chặn hoặc đã công khai được ưu tiên hơn tiến độ soạn. */
export function shareState(share: CommunityShare): ShareState {
  if (share.isLocked) return 'locked';
  if (share.isTrashed) return 'trashed';
  if (share.isPublished) return 'published';
  if (share.openReviewItemId !== null || share.reviewStatus === 'Pending') return 'pending';
  if (share.reviewStatus === 'ChangesRequested') return 'changes';
  if (share.reviewStatus === 'Rejected') return 'rejected';
  // Phiên bản đã duyệt không gửi lại được: muốn đăng lại phải tạo bản chỉnh sửa.
  if (share.reviewStatus === 'Approved') return 'removed';
  const step = shareStep(share.status);
  return step === 1 ? 'draft' : step === 2 ? 'media' : 'ready';
}

/** Bước đang làm: 1 nội dung, 2 tranh và giọng đọc, 3 bìa, nhãn và gửi duyệt. */
export function shareStep(status: string): 1 | 2 | 3 {
  if (status === 'Ready') return 3;
  return status === 'MediaProcessing' || status === 'MediaReview' ? 2 : 1;
}

/** Số lượt gửi duyệt còn lại; lượt mua thêm có hạn dài hơn tháng này nên ghi riêng. API chỉ trả hạn sớm nhất. */
export function submitQuotaText({ remaining, purchasedRemaining = 0, purchasedExpiresAt }: ParentSubmitQuota): string {
  if (purchasedRemaining <= 0) return `Còn ${remaining} lượt gửi duyệt tháng này`;
  const until = purchasedExpiresAt ? `${purchasedRemaining === 1 ? ' dùng đến' : ', sớm nhất hết hạn'} ${formatVnDate(purchasedExpiresAt)}` : '';
  return `Còn ${remaining} lượt gửi duyệt, gồm ${purchasedRemaining} lượt mua thêm${until}`;
}

export const outOfSubmitsText = ({ resetsAt }: ParentSubmitQuota): string =>
  `Bạn đã hết lượt gửi duyệt. Hãy chờ đến ${formatVnDate(resetsAt)} hoặc mua thêm lượt.`;

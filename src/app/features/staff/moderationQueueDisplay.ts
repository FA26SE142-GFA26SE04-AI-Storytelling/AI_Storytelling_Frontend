import type { ReviewPackage } from '@/app/services/moderationService';
import type { ModerationItemEventSubmissionDto } from '@/app/types/backendContracts';
import type { QueueItem } from '@/app/types/staff';
import { OPEN_MODERATION_STATUSES } from './moderationConfig';

const VN_CUTOFF_FORMAT = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'Asia/Ho_Chi_Minh',
});

/** Định dạng hạn duyệt bài dự thi theo giờ Việt Nam (Asia/Ho_Chi_Minh). */
export function formatEventReviewCutoffVn(iso?: string | null): string | null {
  const raw = iso?.trim();
  if (!raw) return null;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return null;
  return `${VN_CUTOFF_FORMAT.format(date)} (giờ VN)`;
}

export function queueEventSubmissions(
  item?: Pick<QueueItem, 'eventSubmissions'> | null,
): ModerationItemEventSubmissionDto[] {
  return item?.eventSubmissions ?? [];
}

export function reviewPackageEventSubmissions(
  item: ReviewPackage,
  queueItem?: Pick<QueueItem, 'eventSubmissions'>,
): ModerationItemEventSubmissionDto[] {
  if (item.kind === 'PublicStoryReview' && item.data.eventSubmissions?.length) {
    return item.data.eventSubmissions;
  }
  return queueItem?.eventSubmissions ?? [];
}

export function formatEventSubmissionLabel(ev: Pick<ModerationItemEventSubmissionDto, 'eventTitle'>): string {
  return `Bài dự thi · ${ev.eventTitle}`;
}

const MISSING_AUTHOR = 'Chưa có thông tin tác giả';

/** Tên tác phẩm ưu tiên tên phiên bản gửi duyệt; thiếu thì rơi về Truyện #<id> hoặc loại mục. */
export function queueWorkTitle(
  item: Pick<QueueItem, 'storyTitle' | 'storyId' | 'itemType'>,
  typeLabel: string,
): string {
  const title = item.storyTitle?.trim();
  if (title) return title;
  if (item.storyId != null) return `Truyện #${item.storyId}`;
  return typeLabel;
}

/** Hiển thị nhãn người gửi cho PublicStoryReview và PublicStoryRemoval khi có giá trị; không hiện cho báo cáo nội dung để bảo vệ danh tính người báo cáo. */
export function queueSubmitterLabel(
  item: Pick<QueueItem, 'itemType' | 'createdByName'>,
): string | null {
  const name = item.createdByName?.trim();
  if (item.itemType === 'PublicStoryReview') {
    return `Tác giả gửi duyệt: ${name || MISSING_AUTHOR}`;
  }
  if (item.itemType === 'PublicStoryRemoval') {
    return name ? `Người gửi: ${name}` : null;
  }
  return null;
}

/** Nguồn hiển thị an toàn cho các loại cần phân biệt nguồn mà không lộ danh tính (như CommunitySubmission). */
export function queueSourceLabel(item: Pick<QueueItem, 'itemType'>): string | null {
  if (item.itemType === 'CommunitySubmission') return 'Gia đình chia sẻ';
  return null;
}

/** Thẻ hồ sơ có truyện thì hiện bìa. Vùng xám chưa cho xem ảnh trước khi nhận xử lý nên giữ biểu tượng trạng thái. */
export const queueShowsCover = (item: Pick<QueueItem, 'itemType' | 'storyId'>): boolean =>
  item.storyId != null && item.itemType !== 'GrayZoneStory';

export function formatSubmittedAt(value?: string | null): string {
  const raw = value?.trim();
  if (!raw) return 'Chưa rõ';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return 'Chưa rõ';
  return date.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function queueDueInfo(iso: string | null, status: string) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const diff = d.getTime() - Date.now();
  const abs = Math.abs(diff);
  const span = abs >= 86400000
    ? `${Math.floor(abs / 86400000)} ngày`
    : abs >= 3600000
      ? `${Math.floor(abs / 3600000)} giờ`
      : `${Math.max(1, Math.floor(abs / 60000))} phút`;
  const date = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const time = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const open = (OPEN_MODERATION_STATUSES as readonly string[]).includes(status);
  return { text: `${time}, ${date}`, late: open && diff < 0, done: !open, span };
}

/** Bài gửi lại đang dành riêng cho người đã yêu cầu sửa; null khi không dành riêng hoặc đã hết hạn (ai cũng nhận được). */
export function queueReservation(
  item: Pick<QueueItem, 'status' | 'reservedForUserId' | 'reservedForName' | 'reservedUntil'>,
  me?: number | null,
): { mine: boolean; name: string; until: string; label: string } | null {
  if (item.status !== 'Pending' || item.reservedForUserId == null || !item.reservedUntil) return null;
  if (!(Date.parse(item.reservedUntil) > Date.now())) return null;
  const mine = me != null && item.reservedForUserId === me;
  const name = item.reservedForName?.trim() || `Tài khoản #${item.reservedForUserId}`;
  const until = formatSubmittedAt(item.reservedUntil);
  return { mine, name, until, label: `Dành cho ${mine ? 'bạn' : name} đến ${until}` };
}

/** Người đang giữ hoặc người từng nhận gần nhất ở summary (không phải người ra quyết định cuối). */
export function queueHandlerName(
  item: Pick<QueueItem, 'claimedByUserId' | 'claimedByName'>,
  me?: number | null,
  myName?: string,
): string {
  if (item.claimedByUserId == null) return 'Chưa có';
  if (me != null && item.claimedByUserId === me) {
    return `${myName || item.claimedByName || 'Bạn'} (bạn)`;
  }
  return item.claimedByName?.trim() || `Tài khoản #${item.claimedByUserId}`;
}

export function reviewPackageTitle(
  item: ReviewPackage,
  queueItem?: Pick<QueueItem, 'storyTitle' | 'storyId'>,
): string {
  if (item.kind === 'PublicStoryReview') {
    return (
      item.data.version.title?.trim() ||
      item.data.story.title?.trim() ||
      queueItem?.storyTitle?.trim() ||
      `Truyện #${item.data.storyId}`
    );
  }
  if (item.kind === 'ContentReport') {
    return (
      item.data.version?.title?.trim() ||
      item.data.story.title?.trim() ||
      queueItem?.storyTitle?.trim() ||
      `Truyện #${item.data.story.storyId}`
    );
  }
  if (item.kind === 'RoadmapTemplateReview') {
    return item.data.roadmap.name?.trim() || 'Lộ trình mẫu';
  }
  if (item.kind === 'GrayZoneStory') {
    return (
      item.data.title?.trim() ||
      queueItem?.storyTitle?.trim() ||
      (queueItem?.storyId != null ? `Truyện #${queueItem.storyId}` : `Phiên bản #${item.data.storyVersionId}`)
    );
  }
  return (
    item.data.storyTitle?.trim() ||
    queueItem?.storyTitle?.trim() ||
    (item.data.storyId != null ? `Truyện #${item.data.storyId}` : 'Yêu cầu gỡ truyện')
  );
}

export function reviewPackageSubmitterLabel(
  item: ReviewPackage,
  queueItem?: Pick<QueueItem, 'createdByName'>,
): string | null {
  if (item.kind !== 'PublicStoryReview') return null;
  const name =
    item.data.createdByName?.trim() ||
    queueItem?.createdByName?.trim() ||
    MISSING_AUTHOR;
  return `Tác giả gửi duyệt: ${name}`;
}

export function reviewPackageSubmittedAt(
  item: ReviewPackage,
  queueItem?: Pick<QueueItem, 'createdAt'>,
): string | null {
  if (item.kind === 'PublicStoryReview') {
    return item.data.submittedAt || queueItem?.createdAt || null;
  }
  if (item.kind === 'RoadmapTemplateReview') {
    return item.data.roadmap.submittedAt || queueItem?.createdAt || null;
  }
  if (item.kind === 'ContentReport' || item.kind === 'PublicStoryRemoval') {
    return item.data.createdAt || queueItem?.createdAt || null;
  }
  return queueItem?.createdAt || null;
}

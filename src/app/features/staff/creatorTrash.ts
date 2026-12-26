import type { CreatorDraft } from '@/app/types/creator';

export function filterActiveStories<T extends Pick<CreatorDraft, 'trashedAt' | 'isTrashed'>>(stories: readonly T[]): T[] {
  return stories.filter((s) => s.trashedAt == null && s.isTrashed !== true);
}

const VN_TIME_FORMAT = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh',
});

/** Mốc giờ của thùng rác, luôn theo giờ Việt Nam để lúc chuyển vào và hạn khôi phục so được với nhau. */
export function formatTrashTime(iso: string | null | undefined): string {
  const ms = Date.parse(iso ?? '');
  return Number.isNaN(ms) ? '—' : VN_TIME_FORMAT.format(ms);
}

/** Câu nối sau thông báo đã chuyển vào thùng rác; Backend không trả hạn thì bỏ trống, không tự tính. */
export function restoreUntilNote(restoreDeadlineAt: string | null | undefined): string {
  return Number.isNaN(Date.parse(restoreDeadlineAt ?? '')) ? '' : ` Khôi phục được đến ${formatTrashTime(restoreDeadlineAt)}.`;
}

/** Số ngày một truyện được giữ, tính từ hạn Backend trả vì Admin đổi được; ngày thiếu hoặc sai thì null. */
export function retentionDays(trashedAt: string, restoreDeadlineAt: string): number | null {
  const days = Math.round((Date.parse(restoreDeadlineAt) - Date.parse(trashedAt)) / 86_400_000);
  return days > 0 ? days : null;
}

export interface TrashCountdownInfo {
  expired: boolean;
  label: string;
  deadlineLabel: string;
}

export function trashCountdownLabel(
  restoreDeadlineAt: string | null | undefined,
  nowMs = Date.now(),
): TrashCountdownInfo {
  const deadlineMs = Date.parse(restoreDeadlineAt ?? '');
  if (!restoreDeadlineAt || Number.isNaN(deadlineMs)) {
    return { expired: true, label: 'Đã hết hạn khôi phục', deadlineLabel: '—' };
  }
  const deadlineLabel = formatTrashTime(restoreDeadlineAt);
  const diffMs = deadlineMs - nowMs;
  if (diffMs <= 0) {
    return { expired: true, label: 'Đã hết hạn khôi phục', deadlineLabel };
  }
  const totalMinutes = Math.floor(diffMs / 60_000);
  const totalHours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return { expired: false, label: `Còn ${days} ngày ${hours} giờ`, deadlineLabel };
  }
  if (totalHours > 0) {
    return { expired: false, label: `Còn ${totalHours} giờ ${minutes} phút`, deadlineLabel };
  }
  return { expired: false, label: `Còn ${Math.max(1, minutes)} phút`, deadlineLabel };
}

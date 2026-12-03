import type { CreatorDraft } from '@/app/types/creator';

export function filterActiveStories<T extends Pick<CreatorDraft, 'trashedAt' | 'isTrashed'>>(stories: readonly T[]): T[] {
  return stories.filter((s) => s.trashedAt == null && s.isTrashed !== true);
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
  const d = new Date(deadlineMs);
  const pad = (n: number) => String(n).padStart(2, '0');
  const deadlineLabel = `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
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

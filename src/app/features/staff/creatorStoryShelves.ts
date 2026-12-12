import type { CreatorDraft, CreatorPublication } from '@/app/types/creator';
import type { CreatorPublicationStatus } from '@/app/types/backendContracts';
import { isStoryLockedByModeration } from './creatorPublicationState';
import { filterActiveStories } from './creatorTrash';

export interface CreatorPublicationSnapshot {
  list: CreatorDraft[] | null;
  revision: number;
  data: CreatorPublicationStatus;
}

/** A publication response belongs only to the list and selection it was fetched for. */
export function currentCreatorPublication(
  snapshot: CreatorPublicationSnapshot | null,
  list: CreatorDraft[] | null,
  selected: number | null,
  revision: number,
): CreatorPublicationStatus | null {
  return snapshot?.list === list && snapshot.revision === revision && snapshot.data.storyId === selected
    && snapshot.data.versionId === list?.find(s => s.storyId === selected)?.selectedVersionId
    ? snapshot.data : null;
}

export type CreatorShelfId =
  | 'published'
  | 'changes_requested'
  | 'pending_review'
  | 'claimed_review'
  | 'revision_required'
  | 'ready'
  | 'review'
  | 'draft'
  | 'removed_locked'
  | 'rejected';

export type CreatorPillTone = 'ok' | 'wait' | 'draft' | 'flag';

export interface CreatorShelfMeta {
  id: CreatorShelfId;
  title: string;
  badge: string;
  tone: CreatorPillTone;
}

/** Thứ tự kệ Kiểu A trên "Truyện của tôi": tách rõ phần kiểm duyệt công khai, Đã gỡ & khóa, và Bị từ chối riêng. */
export const CREATOR_SHELVES: CreatorShelfMeta[] = [
  { id: 'published', title: 'Đã công khai', badge: 'Đã công khai', tone: 'ok' },
  { id: 'changes_requested', title: 'Kiểm duyệt viên yêu cầu sửa', badge: 'Yêu cầu sửa', tone: 'wait' },
  { id: 'pending_review', title: 'Chờ kiểm duyệt viên tiếp nhận', badge: 'Chờ tiếp nhận', tone: 'wait' },
  { id: 'claimed_review', title: 'Kiểm duyệt viên đang xử lý', badge: 'Đang xử lý', tone: 'wait' },
  { id: 'revision_required', title: 'Cần tạo bản chỉnh sửa', badge: 'Cần bản chỉnh sửa', tone: 'draft' },
  { id: 'ready', title: 'Sẵn sàng gửi duyệt', badge: 'Sẵn sàng gửi', tone: 'draft' },
  { id: 'review', title: 'Đang chuẩn bị', badge: 'Đang chuẩn bị', tone: 'wait' },
  { id: 'draft', title: 'Đang soạn', badge: 'Đang soạn', tone: 'draft' },
  { id: 'removed_locked', title: 'Đã gỡ & khóa', badge: 'Đã gỡ & khóa', tone: 'flag' },
  { id: 'rejected', title: 'Bị từ chối', badge: 'Bị từ chối', tone: 'flag' },
];

const SHELF_BY_ID = new Map<CreatorShelfId, CreatorShelfMeta>(
  CREATOR_SHELVES.map((shelf) => [shelf.id, shelf]),
);

const PREPARING_STATUSES = new Set([
  'inputaccepted',
  'generating',
  'outlinereview',
  'moderationreview',
  'contentreview',
  'approved',
  'mediaprocessing',
  'mediareview',
]);

const normalizeKey = (raw: string | null | undefined): string =>
  (raw ?? '').toLowerCase().replace(/[^a-z]/g, '');

/** Hợp nhất trạng thái mới nhất từ /publication khi khớp storyId đang xem. */
export function resolveStoryDisplayState(
  story: CreatorDraft,
  publication: CreatorPublication | null | undefined,
): CreatorDraft {
  const current = publication?.storyId === story.storyId && publication.versionId === story.selectedVersionId ? publication : null;
  const merged = current ? {
    ...story,
    isPublished: current.isPublished,
    reviewStatus: current.reviewStatus,
    openItemId: current.openItemId,
    openItemType: current.openItemType,
    openItemStatus: current.openItemStatus,
    isArchived: current.isArchived ?? story.isArchived,
    moderationOutcome: current.moderationOutcome ?? story.moderationOutcome,
    violatedParts: current.violatedParts ?? story.violatedParts,
    targetVersionId: current.targetVersionId ?? story.targetVersionId,
    targetVersionNo: current.targetVersionNo ?? story.targetVersionNo,
    isLocked: current.isLocked ?? story.isLocked,
    isTrashed: current.isTrashed ?? story.isTrashed,
    trashedAt: current.trashedAt ?? story.trashedAt,
    restoreDeadlineAt: current.restoreDeadlineAt ?? story.restoreDeadlineAt,
    canMoveToTrash: current.allowedActions?.canMoveToTrash ?? story.canMoveToTrash,
    allowedActions: current.allowedActions ?? story.allowedActions,
  } : story;
  return merged.isPublished !== false && isStoryLockedByModeration(merged) ? { ...merged, isPublished: false } : merged;
}

/** Phân loại mỗi truyện vào đúng 1 section theo trạng thái biên soạn + kiểm duyệt công khai. */
export function creatorShelfOf(
  story: Pick<
    CreatorDraft,
    'status' | 'isPublished' | 'reviewStatus' | 'openItemType' | 'openItemStatus' | 'isArchived' | 'moderationOutcome' | 'isLocked' | 'allowedActions' | 'selectedVersionId' | 'targetVersionId'
  >,
): CreatorShelfMeta {
  const status = normalizeKey(story.status) || 'draft';
  const review = normalizeKey(story.reviewStatus);

  if (isStoryLockedByModeration(story)) {
    return SHELF_BY_ID.get('removed_locked')!;
  }
  if (status === 'rejected' || review === 'rejected') {
    return SHELF_BY_ID.get('rejected')!;
  }
  if (story.isPublished === true) {
    return SHELF_BY_ID.get('published')!;
  }
  if (review === 'pending') {
    if (story.openItemType === 'PublicStoryReview' && story.openItemStatus === 'Claimed') return SHELF_BY_ID.get('claimed_review')!;
    return SHELF_BY_ID.get('pending_review')!;
  }
  const targetsCurrent = story.targetVersionId == null || story.selectedVersionId == null || story.selectedVersionId === story.targetVersionId;
  const isPendingEditRequest =
    story.moderationOutcome === 'RequestEditAndResubmit' &&
    targetsCurrent &&
    story.allowedActions?.canCreateRevision !== false;
  if (review === 'changesrequested' || isPendingEditRequest) {
    return SHELF_BY_ID.get('changes_requested')!;
  }
  if (review === 'approved' && story.isPublished === false) return SHELF_BY_ID.get('revision_required')!;
  if (status === 'ready' || status === 'published') {
    return SHELF_BY_ID.get('ready')!;
  }
  if (PREPARING_STATUSES.has(status)) {
    return SHELF_BY_ID.get('review')!;
  }
  return SHELF_BY_ID.get('draft')!;
}

/**
 * Nhóm danh sách truyện theo thứ tự CREATOR_SHELVES (loại bỏ truyện đang trong thùng rác), ẩn các nhóm không có truyện.
 * Truyện đã gỡ & khóa không hiện ở "Truyện của tôi": xem đầy đủ lý do và lịch sử ở trang Báo cáo.
 */
export function groupCreatorStories(stories: CreatorDraft[]): Array<CreatorShelfMeta & { items: CreatorDraft[] }> {
  const buckets = new Map<CreatorShelfId, CreatorDraft[]>();
  for (const shelf of CREATOR_SHELVES) buckets.set(shelf.id, []);
  for (const story of filterActiveStories(stories)) {
    buckets.get(creatorShelfOf(story).id)!.push(story);
  }
  return CREATOR_SHELVES
    .map((shelf) => ({ ...shelf, items: buckets.get(shelf.id)! }))
    .filter((group) => group.id !== 'removed_locked' && group.items.length > 0);
}

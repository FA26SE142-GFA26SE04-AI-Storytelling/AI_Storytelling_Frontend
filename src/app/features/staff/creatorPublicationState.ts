import type { CreatorPublicationStatus } from '@/app/types/backendContracts';
import type { ContentGenerationProgressDto } from '@/app/types/aiStory';
import type { CreatorDraft, CreatorPublication } from '@/app/types/creator';

type State = Pick<
  CreatorDraft,
  'reviewStatus' | 'isPublished' | 'openItemType' | 'openItemStatus' | 'isArchived' | 'moderationOutcome' | 'isLocked' | 'allowedActions' | 'targetVersionId' | 'isTrashed' | 'trashedAt'
> & { revisionDueAt?: string | null; selectedVersionId?: number | null; versionId?: number };

export function isStoryLockedByModeration(
  s:
    | (Partial<Pick<CreatorDraft, 'isArchived' | 'moderationOutcome' | 'isLocked' | 'allowedActions'>> &
        Partial<Pick<CreatorPublicationStatus, 'isArchived' | 'moderationOutcome' | 'isLocked' | 'allowedActions'>>)
    | null
    | undefined,
): boolean {
  if (!s) return false;
  if (typeof s.isLocked === 'boolean') return s.isLocked;
  if (s.moderationOutcome === 'RemoveAndLock') return true;
  if (s.isArchived === true) return true;
  if (
    s.allowedActions &&
    s.allowedActions.canCreateRevision === false &&
    s.allowedActions.canEditContent === false &&
    s.allowedActions.canViewRemovalReason === true
  ) {
    return true;
  }
  return false;
}

export function canCreateRevisionFromPub(
  pub: CreatorPublication | CreatorPublicationStatus | null | undefined,
  storyStatus?: string,
  submittedSameVersion = false,
): boolean {
  if (!pub) return false;
  if (isStoryLockedByModeration(pub)) return false;
  if (pub.allowedActions?.canCreateRevision !== undefined) {
    return pub.allowedActions.canCreateRevision;
  }
  if (pub.isPublished || pub.openItemId || storyStatus === 'Archived') return false;
  const targetsCurrent = pub.targetVersionId == null || pub.versionId === pub.targetVersionId;
  if (pub.reviewStatus === 'ChangesRequested' || (pub.moderationOutcome === 'RequestEditAndResubmit' && targetsCurrent)) return true;
  return storyStatus === 'Ready' || pub.reviewStatus !== 'None' || submittedSameVersion;
}

export function canEditCreatorMedia(
  publication: CreatorPublicationStatus | null, storyId: number | null, versionId: number | null, fallbackLocked: boolean,
): boolean {
  if (!publication || publication.storyId !== storyId || publication.versionId !== versionId) return false;
  if ((publication.isLocked ?? publication.isArchived) || publication.isTrashed || publication.trashedAt != null) return false;
  return publication.allowedActions?.canEditMedia ?? !fallbackLocked;
}

export function shouldShowCreatorEditGuidance(publication: CreatorPublicationStatus | null, versionId: number | null): boolean {
  if (!publication || publication.versionId !== versionId) return false;
  if (publication.reviewStatus === 'ChangesRequested') return true;
  return (publication.targetVersionId == null || publication.targetVersionId === versionId) &&
    (publication.moderationOutcome === 'RequestEditAndResubmit' || (publication.violatedParts?.length ?? 0) > 0);
}

/** A returned AI revision already has content to review and can build its missing listening set there. */
export function canReviewRevisionMissingListening(
  publication: CreatorPublicationStatus | null,
  generation: ContentGenerationProgressDto | null | undefined,
): boolean {
  return !!publication && !!generation &&
    generation.storyStatus === 'content_review' && generation.currentStep === 'failed_listening' &&
    generation.lastErrorCode === 'LISTENING_PACKAGE_INCOMPLETE' &&
    generation.storyId === publication.storyId && generation.stableStoryVersionId === publication.versionId &&
    publication.moderationOutcome === 'RequestEditAndResubmit' &&
    publication.targetVersionId != null && publication.targetVersionId !== publication.versionId &&
    publication.reviewStatus === 'None' && publication.allowedActions?.canEditContent === true &&
    !publication.isPublished && publication.openItemId == null && !publication.isTrashed &&
    publication.trashedAt == null && !isStoryLockedByModeration(publication);
}

/** Truyện đã công khai thì khóa bước chuẩn bị, nhưng gói hội thoại vẫn cần tác giả duyệt thì bé mới trò chuyện được. */
export function canPrepareConversationAfterPublishing(pub: Partial<CreatorPublicationStatus> | null | undefined): boolean {
  return !!pub && pub.isPublished === true && !pub.openItemId && pub.trashedAt == null && !isStoryLockedByModeration(pub);
}

/** Publication and media readiness are separate; never infer removal history from Ready. */
export function creatorPublicationState(s: State) {
  if (s.isTrashed === true || s.trashedAt != null) {
    return {
      kind: 'trashed',
      label: 'Trong thùng rác',
      hint: 'Truyện đang nằm trong thùng rác (giữ 15 ngày theo giờ UTC). Hãy khôi phục nếu muốn tiếp tục thao tác.',
    };
  }
  if (isStoryLockedByModeration(s)) {
    return {
      kind: 'removed_locked',
      label: 'Đã gỡ & khóa',
      hint: 'Truyện đã bị gỡ và khóa sau kiểm duyệt. Bạn có thể xem lý do gỡ nhưng không thể chỉnh sửa hoặc gửi duyệt lại.',
    };
  }
  if (s.openItemType === 'PublicStoryRemoval' && ['Pending', 'Claimed'].includes(s.openItemStatus ?? '')) {
    return s.openItemStatus === 'Claimed'
      ? { kind: 'removal_claimed', label: 'Kiểm duyệt viên đang xử lý yêu cầu gỡ', hint: 'Yêu cầu gỡ đã có người nhận xử lý. Bạn chưa thể chỉnh sửa hoặc gửi yêu cầu gỡ khác.' }
      : { kind: 'removal_pending', label: 'Đã yêu cầu gỡ — chờ tiếp nhận', hint: 'Yêu cầu gỡ đang chờ kiểm duyệt viên tiếp nhận. Truyện chưa được gỡ bởi yêu cầu này; hiện chưa hỗ trợ hủy yêu cầu gỡ.' };
  }
  if (s.isPublished && s.revisionDueAt) {
    return { kind: 'changes_requested', label: 'Đang công khai, cần sửa',
      hint: 'Truyện sẽ tạm ẩn khi bạn bắt đầu sửa hoặc khi hết hạn. Truyện chỉ công khai lại sau khi được duyệt.' };
  }
  if (s.isPublished) return { kind: 'published', label: 'Đã công khai', hint: 'Truyện đang công khai. Muốn chỉnh sửa, hãy gửi yêu cầu gỡ truyện.' };
  if (s.openItemType === 'PublicStoryReview' && s.openItemStatus === 'Claimed')
    return { kind: 'claimed', label: 'Kiểm duyệt viên đang xử lý', hint: 'Kiểm duyệt viên đã nhận duyệt phiên bản này. Bạn chưa thể rút yêu cầu hoặc sửa nội dung đang được duyệt.' };
  if (s.reviewStatus === 'Pending' || s.openItemType === 'PublicStoryReview' && s.openItemStatus === 'Pending')
    return { kind: 'pending', label: 'Chờ kiểm duyệt viên tiếp nhận', hint: 'Bạn có thể rút yêu cầu khi kiểm duyệt viên chưa nhận xử lý; nội dung và media đã xác nhận được giữ nguyên.' };
  const currentVersionId = s.versionId ?? s.selectedVersionId;
  const targetsCurrent = s.targetVersionId == null || currentVersionId == null || currentVersionId === s.targetVersionId;
  const isPendingEditRevision =
    s.moderationOutcome === 'RequestEditAndResubmit' &&
    targetsCurrent &&
    s.allowedActions?.canCreateRevision !== false;
  if (s.reviewStatus === 'ChangesRequested' || isPendingEditRevision)
    return { kind: 'changes_requested', label: 'Kiểm duyệt viên yêu cầu sửa', hint: 'Kiểm duyệt viên yêu cầu chỉnh sửa và gửi duyệt lại. Hãy tạo bản chỉnh sửa để cập nhật phần vi phạm.' };
  if (s.reviewStatus === 'Approved' && s.isPublished === false)
    return { kind: 'revision', label: 'Đã duyệt, hiện chưa công khai', hint: 'Phiên bản này đã được duyệt nhưng hiện chưa công khai. Muốn chỉnh sửa hoặc gửi duyệt lại, hãy tạo bản chỉnh sửa mới. Media hoàn tất không mở lại quyền gửi của phiên bản cũ.' };
  return null;
}

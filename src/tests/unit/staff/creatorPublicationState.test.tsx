import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { canPrepareConversationAfterPublishing, canCreateRevisionFromPub, canEditCreatorMedia, canReviewRevisionMissingListening, creatorPublicationState, isStoryLockedByModeration, shouldShowCreatorEditGuidance } from '@/app/features/staff/creatorPublicationState';
import { creatorShelfOf, resolveStoryDisplayState } from '@/app/features/staff/creatorStoryShelves';
import { CreatorStoryCard, CreatorStoryDetailMeta } from '@/app/features/staff/CreatorMyStories';
import { notificationText } from '@/app/lib/notifications';
import type { CreatorDraft } from '@/app/types/creator';
import type { AppNotification } from '@/app/types/progress';

const story: CreatorDraft = { storyId: 44, authorUserId: 1, title: 'Mái Nhà Ấm Áp Sau Cơn Mưa',
  description: '', language: 'vi', ageBand: '9-10', genre: '', experienceMode: 'reading', audienceRevision: 1,
  revisionToken: 'revision', selectedVersionId: 101, lastVersionNo: 5, createdAt: '2026-11-11', updatedAt: null,
  status: 'Ready', isPublished: false, reviewStatus: 'Approved' };

describe('Creator publication lifecycle', () => {
  it('shows edit guidance for the current target and hides a previous version’s request', () => {
    const returned = {
      storyId: 89, versionId: 102, targetVersionId: 102, isPublished: false, reviewStatus: 'None',
      moderationOutcome: 'RequestEditAndResubmit', openItemId: null, openItemType: null, openItemStatus: null,
    };
    const revision = { ...returned, versionId: 103 };
    expect(shouldShowCreatorEditGuidance(returned, 102)).toBe(true);
    expect(shouldShowCreatorEditGuidance(returned, 103)).toBe(false);
    expect(shouldShowCreatorEditGuidance(revision, 103)).toBe(false);
    expect(shouldShowCreatorEditGuidance({ ...revision, reviewStatus: 'ChangesRequested' }, 103)).toBe(true);
  });

  it('opens the existing review tools only for the editable revision missing listening', () => {
    const publication = {
      storyId: 89, versionId: 103, targetVersionId: 102, isPublished: false, reviewStatus: 'None',
      moderationOutcome: 'RequestEditAndResubmit', openItemId: null, openItemType: null, openItemStatus: null,
      allowedActions: { canEditContent: true, canCreateRevision: false },
    };
    const generation = {
      storyId: 89, stableStoryVersionId: 103, storyStatus: 'content_review', currentStep: 'failed_listening',
      content: 'stable', vocabulary: 'completed', quiz: 'completed', isComplete: false,
      lastErrorCode: 'LISTENING_PACKAGE_INCOMPLETE', qualityFailure: null,
    };
    expect(canReviewRevisionMissingListening(publication, generation)).toBe(true);
    expect(canReviewRevisionMissingListening({ ...publication, targetVersionId: 103 }, generation)).toBe(false);
    expect(canReviewRevisionMissingListening({ ...publication, targetVersionId: null }, generation)).toBe(false);
    expect(canReviewRevisionMissingListening({ ...publication, isLocked: true }, generation)).toBe(false);
    expect(canReviewRevisionMissingListening({ ...publication, versionId: 104 }, generation)).toBe(false);
    expect(canReviewRevisionMissingListening(publication, { ...generation, storyStatus: 'outline_review' })).toBe(false);
    expect(canReviewRevisionMissingListening(publication, { ...generation, lastErrorCode: 'LISTENING_VALIDATION_FAILED' })).toBe(false);
  });

  it('uses the current revision media permission independently of the content lock', () => {
    const status = {
      storyId: 44, versionId: 102, isPublished: false, reviewStatus: 'None', isLocked: false,
      openItemId: null, openItemType: null, openItemStatus: null,
      allowedActions: { canEditContent: false, canEditMedia: true },
    };
    expect(canEditCreatorMedia(status, 44, 102, true)).toBe(true);
    expect(canEditCreatorMedia(status, 44, 101, false)).toBe(false);
    expect(canEditCreatorMedia({ ...status, isLocked: true }, 44, 102, false)).toBe(false);
    expect(canEditCreatorMedia({ ...status, allowedActions: { canEditMedia: false } }, 44, 102, false)).toBe(false);
  });
  it('keeps an approved unpublished version out of the ready shelf and explains the next action', () => {
    expect(creatorShelfOf(story).id).toBe('revision_required');
    expect(creatorPublicationState(story)?.kind).toBe('revision');
    const card = renderToStaticMarkup(<CreatorStoryCard story={story} selected={false} onPick={() => {}} />);
    const detail = renderToStaticMarkup(<CreatorStoryDetailMeta story={story} pub={null} />);
    expect(card).toContain('Cần bản chỉnh sửa');
    expect(card).not.toContain('Sẵn sàng gửi');
    expect(detail).toContain('Đã duyệt, hiện chưa công khai');
    expect(detail).toContain('hãy tạo bản chỉnh sửa mới');
  });

  it.each(['Pending', 'Claimed'] as const)('shows removal %s while retaining the published shelf', openItemStatus => {
    const s = { ...story, isPublished: true, openItemType: 'PublicStoryRemoval', openItemStatus };
    expect(creatorShelfOf(s).id).toBe('published');
    const state = creatorPublicationState(s)!;
    expect(state.kind).toBe(openItemStatus === 'Pending' ? 'removal_pending' : 'removal_claimed');
    const html = renderToStaticMarkup(<CreatorStoryCard story={s} selected={false} onPick={() => {}} />);
    expect(html).toContain(state.label);
  });

  it('separates a received review from a pending review using the latest publication response', () => {
    const waiting = { ...story, reviewStatus: 'Pending', openItemType: 'PublicStoryReview', openItemStatus: 'Pending' };
    expect(creatorShelfOf(waiting).id).toBe('pending_review');
    const claimed = resolveStoryDisplayState(waiting, { storyId: 44, versionId: 101, isPublished: false,
      reviewStatus: 'Pending', openItemId: 25, openItemType: 'PublicStoryReview', openItemStatus: 'Claimed' });
    expect(creatorShelfOf(claimed).id).toBe('claimed_review');
    expect(creatorPublicationState(claimed)?.hint).toContain('chưa thể rút');
  });

  it('clears the old open item after withdrawal and allows the normal ready shelf for a fresh revision', () => {
    const claimed = { ...story, reviewStatus: 'Pending', openItemId: 25, openItemType: 'PublicStoryReview', openItemStatus: 'Claimed' };
    const withdrawn = resolveStoryDisplayState(claimed, { storyId: 44, versionId: 101, isPublished: false,
      reviewStatus: 'None', openItemId: null, openItemType: null, openItemStatus: null });
    expect(creatorShelfOf(withdrawn).id).toBe('ready');
    expect(creatorPublicationState(withdrawn)).toBeNull();
    expect(creatorShelfOf({ ...story, reviewStatus: 'None' }).id).toBe('ready');
    expect(creatorShelfOf({ ...story, isPublished: true }).id).toBe('published');
    expect(creatorShelfOf({ ...story, reviewStatus: 'ChangesRequested' }).id).toBe('changes_requested');
  });

  it.each(['approved', 'rejected'])('labels a removal notification as %s rather than a publication decision', decision => {
    const n = { type: 'ContentModerationResult', payload: JSON.stringify({ itemType: 'PublicStoryRemoval', storyTitle: story.title, decision }) } as AppNotification;
    expect(notificationText(n)).toContain('Yêu cầu gỡ truyện');
    expect(notificationText(n)).toContain(decision === 'approved' ? 'chấp thuận' : 'từ chối');
    expect(notificationText({ ...n, payload: '{broken' })).toBe('Nội dung đã được kiểm duyệt');
    expect(notificationText({ ...n, payload: '{"itemType":"PublicStoryReview","decision":"approved"}' })).toBe('Truyện của bạn đã được phê duyệt công khai');
  });

  it('honors an explicit unlocked state when prior moderation history is visible', () => {
    const base = {
      ...story, isLocked: false, moderationOutcome: 'RequestEditAndResubmit',
      allowedActions: { canCreateRevision: false, canEditContent: false, canViewRemovalReason: true },
    };
    expect(creatorShelfOf({ ...base, isPublished: true }).id).toBe('published');
    expect(creatorShelfOf({ ...base, reviewStatus: 'Pending' }).id).toBe('pending_review');
  });

  it('shows an archived story as unavailable even if old publication data says it is public', () => {
    const locked = { ...story, isPublished: true, isLocked: true, moderationOutcome: 'RemoveAndLock' };
    const publication = {
      storyId: locked.storyId, versionId: locked.selectedVersionId!, isPublished: true, reviewStatus: 'Approved',
      openItemId: null, openItemType: null, openItemStatus: null,
    };
    for (const pub of [null, publication]) {
      expect(resolveStoryDisplayState(locked, pub)).toMatchObject({ isPublished: false, reviewStatus: 'Approved' });
      const html = renderToStaticMarkup(<CreatorStoryDetailMeta story={locked} pub={pub} />);
      expect(html).toContain('Không công khai');
      expect(html).not.toContain('Đã công khai');
      expect(html).toContain('pill flag');
      expect(html).not.toContain('Độ tuổi của truyện');
    }
  });

  it('enforces RemoveAndLock and RequestEditAndResubmit helpers cleanly', () => {
    const locked = { ...story, isArchived: true, moderationOutcome: 'RemoveAndLock', isLocked: true };
    expect(isStoryLockedByModeration(locked)).toBe(true);
    expect(creatorShelfOf(locked).id).toBe('removed_locked');
    expect(creatorPublicationState(locked)?.kind).toBe('removed_locked');
    expect(canCreateRevisionFromPub({
      storyId: 44, versionId: 101, isPublished: false, reviewStatus: 'Rejected',
      openItemId: null, openItemType: null, openItemStatus: null,
      moderationOutcome: 'RemoveAndLock', isLocked: true, allowedActions: { canCreateRevision: false },
    }, 'Rejected')).toBe(false);

    const editReq = { ...story, reviewStatus: 'ChangesRequested', moderationOutcome: 'RequestEditAndResubmit', targetVersionId: 101 };
    expect(isStoryLockedByModeration(editReq)).toBe(false);
    expect(creatorPublicationState(editReq)?.kind).toBe('changes_requested');
    expect(canCreateRevisionFromPub({
      storyId: 44, versionId: 101, isPublished: false, reviewStatus: 'ChangesRequested',
      openItemId: null, openItemType: null, openItemStatus: null,
      moderationOutcome: 'RequestEditAndResubmit', targetVersionId: 101, allowedActions: { canCreateRevision: true },
    }, 'Ready')).toBe(true);

    // Post-revision V2 (Draft/Pending) while story.moderationOutcome is still RequestEditAndResubmit
    const v2Draft = {
      ...story,
      selectedVersionId: 102,
      status: 'Draft',
      reviewStatus: 'None',
      moderationOutcome: 'RequestEditAndResubmit',
      targetVersionId: 101,
      allowedActions: { canCreateRevision: false, canEditContent: true },
    };
    expect(creatorShelfOf(v2Draft).id).toBe('draft');
    expect(creatorPublicationState(v2Draft)).toBeNull();
    expect(canCreateRevisionFromPub({
      storyId: 44, versionId: 102, isPublished: false, reviewStatus: 'None',
      openItemId: null, openItemType: null, openItemStatus: null,
      moderationOutcome: 'RequestEditAndResubmit', targetVersionId: 101, allowedActions: { canCreateRevision: false },
    }, 'Draft')).toBe(false);

    const v2Pending = {
      ...v2Draft,
      status: 'Ready',
      reviewStatus: 'Pending',
      openItemType: 'PublicStoryReview',
      openItemStatus: 'Pending',
    };
    expect(creatorShelfOf(v2Pending).id).toBe('pending_review');
    expect(creatorPublicationState(v2Pending)?.kind).toBe('pending');
  });
});

describe('hội thoại của truyện đã công khai', () => {
  const published = { storyId: 44, versionId: 101, isPublished: true, reviewStatus: 'Approved', openItemId: null, openItemType: null, openItemStatus: null };

  it('cho tác giả mở phần duyệt khi truyện đang công khai và không bị giữ', () => {
    expect(canPrepareConversationAfterPublishing(published)).toBe(true);
  });

  it.each([
    ['chưa công khai', { isPublished: false }],
    ['đang có yêu cầu gỡ', { openItemId: 91 }],
    ['đã bị gỡ và khóa', { moderationOutcome: 'RemoveAndLock' }],
  ])('không mở khi %s', (_name, over) => {
    expect(canPrepareConversationAfterPublishing({ ...published, ...over })).toBe(false);
  });

  it('chưa có trạng thái phát hành thì chưa hiện nút', () => {
    expect(canPrepareConversationAfterPublishing(null)).toBe(false);
  });
});

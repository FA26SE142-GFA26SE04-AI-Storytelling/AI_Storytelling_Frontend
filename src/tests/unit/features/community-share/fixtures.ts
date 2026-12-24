import type { CreatorPublicationStatus } from '@/app/types/backendContracts';
import type { CreatorDraft, CreatorVersion } from '@/app/types/creator';
import type { CommunityShare } from '@/app/types/parentCommunity';

export const ok = <T,>(data: T) => ({ success: true, status: 200, message: '', data });
export const fail = (status: number, message = 'Lỗi', errors: string[] = []) => ({ success: false, status, message, data: null, errors });

export const share = (over: Partial<CommunityShare> = {}): CommunityShare => ({
  storyId: 70, sourceStoryId: 5, title: 'Ếch con', coverImageUrl: null, status: 'Draft', reviewStatus: 'None', isPublished: false,
  isLocked: false, isTrashed: false, openReviewItemId: null, lastDecisionReason: null, createdAt: '2026-12-24T00:00:00Z', removalPending: false, ...over,
});
export const draft = (over: Partial<CreatorDraft> = {}): CreatorDraft => ({
  storyId: 70, authorUserId: 1, title: 'Ếch con', description: 'Giới thiệu', language: 'vi', ageBand: '6-8', genre: 'Phiêu lưu',
  experienceMode: 'combined', audienceRevision: 1, revisionToken: 'r1', selectedVersionId: 700, lastVersionNo: 1,
  coverImageUrl: 'https://x.test/a.jpg', createdAt: '', updatedAt: null, status: 'Ready', ...over,
});
export const publication = (over: Partial<CreatorPublicationStatus> = {}): CreatorPublicationStatus => ({
  storyId: 70, versionId: 700, isPublished: false, reviewStatus: 'None', openItemId: null, openItemType: null, openItemStatus: null,
  safetyCheck: { required: false, state: 'NotChecked' } as never,
  allowedActions: { canSubmitReview: true, canEditCover: true, canEditContent: true, canEditMedia: true, canCreateRevision: false }, ...over,
});
export const version = (over: Partial<CreatorVersion> = {}): CreatorVersion => ({
  versionId: 700, storyId: 70, versionNo: 1, baseVersionId: null, restoredFromVersionId: null, editorUserId: 1, title: 'Ếch con',
  content: 'Hôm nay Bống đi chơi.', origin: 'Write', sourceDeclaration: 'Tự viết', rightsDeclaration: 'Cam kết', importFileName: null,
  importSourceHash: null, audienceRevision: 1, createdAt: '', ...over,
});

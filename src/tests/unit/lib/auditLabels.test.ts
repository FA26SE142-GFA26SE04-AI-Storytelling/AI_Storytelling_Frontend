import { describe, expect, it } from 'vitest';
import { auditActionLabel, auditEntityLabel } from '@/app/lib/auditLabels';

/** Mã Backend đang ghi hoặc đã có trong dữ liệu thật mà trước đây hiện mã tiếng Anh. */
const ACTIONS = [
  'REQUEST_EMAIL_CHANGE', 'UPDATE_AVATAR', 'REQUEST_DATA_EXPORT', 'ParentAccountUnlocked',
  'RolePermissionsUpdated', 'ChildRoadmapEnrollmentCancelled', 'creator_content_restored', 'creator_import_confirmed',
  'StoryIdeaReuseReviewed', 'PublicStorySubmissionClosedByCreatorDeactivation', 'CommunitySubmissionApproved', 'CreatorStoryMovedToTrash',
  'CreatorStoryRestoredFromTrash', 'CreatorTrashDraftHardDeleted', 'CreatorTrashRemovedWorkspaceHidden', 'ParentStoryMovedToTrash',
  'ParentStoryRestoredFromTrash', 'ParentStoryDeletedFromTrash', 'ParentTrashExpiredWorkspaceHidden', 'ModerationItemReleasedAssignmentChanged',
  'ContentReportArchived', 'ContentReportChangesRequested', 'ContentReportDismissed', 'StoryRatingCreated',
  'StoryRatingUpdated', 'StoryRatingRemovedByModerator', 'RoadmapTemplateChangesRequested', 'AuthoringGuideItemUpserted',
  'AuthoringGuideItemRemoved', 'BusinessReportFinalized', 'StoryAiBudgetToppedUp', 'StoryCreditHoldReopened',
  'StoryCreditHoldSettled', 'CreatorPartnerReevaluated', 'CreatorPartnerViolationWithinLimit', 'CreatorEarningPeriodClosedNow',
  'BadgeCreated', 'BadgeUpdated', 'BadgeDeleted', 'BadgeIconUploaded',
  'BadgeSubmittedForApproval', 'BadgeApproved', 'BadgeRejected', 'BadgeRetired',
  'EventCreated', 'EventUpdated', 'EventScheduleSectionUpdated', 'EventRulesSectionUpdated',
  'EventTasksSectionUpdated', 'EventAwardsSectionUpdated', 'EventRuleVersionActivated', 'EventModeratorsAssigned',
  'EventSeedStoriesAdded', 'EventSubmittedForApproval', 'EventApproved', 'EventApprovalRejected',
  'EventPublished', 'EventClosed', 'EventDraftDeleted', 'LegacyDraftClonedToActivityBased',
  'EventRegistered', 'EventActivityRegistered', 'EventParticipationsVerified', 'EventStorySubmitted',
  'EventActivityStorySubmitted', 'ParentEventStorySubmitted', 'ParentEventStoryReviewed', 'EventSubmissionReviewsExpired',
  'EventVoteCast', 'EventVoteDisqualified', 'EventAppealCreated', 'EventAppealDecided',
  'EventAwardsProposed', 'EventAwardsApproved', 'EventAwardsConfirmed', 'EventAwardsClaimOpened',
  'EventAwardManuallyAssigned', 'EventAwardRevoked', 'EventAwardBudgetReturned', 'EventAwardNotificationFailed',
  'EventRewardClaimed', 'EventRewardFulfillmentUpdated', 'EventRewardRecipientViewed', 'EventExpiredClaimsProcessed',
];
const ENTITIES = [
  'BadgeDefinition', 'ChildRoadmapEnrollment', 'CreatorEarningPeriod', 'DataRequest',
  'Event', 'EventAppeal', 'EventAward', 'EventParticipation',
  'EventRuleVersion', 'EventSubmission', 'EventVote', 'ModerationReviewView',
  'Role', 'StoryIdeaReuseReview',
];

describe('auditLabels', () => {
  it.each(ACTIONS)('hành động %s có nhãn tiếng Việt', (action) => {
    expect(auditActionLabel(action, '')).not.toBe('Thay đổi khác');
  });

  it.each(ENTITIES)('đối tượng %s có nhãn tiếng Việt', (type) => {
    expect(auditEntityLabel(type)).not.toBe('Mục khác');
  });

  it('hai hành động khác nhau không dùng chung nhãn', () => {
    const labels = ACTIONS.map((action) => auditActionLabel(action, ''));
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('mã lạ vẫn hiện chữ chung', () => {
    expect(auditActionLabel('SomethingNew', '')).toBe('Thay đổi khác');
    expect(auditEntityLabel('SomethingNew')).toBe('Mục khác');
  });
});

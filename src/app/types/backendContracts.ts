/** DTO snapshot, updated against Core controllers and media models on 2026-10-22. */
import type { MediaPackageState } from '@/app/types/aiStory';
import type { AddOnBenefits, PlanBenefitsInput } from '@/app/types/planSettings';
export interface AIProposalDto {
  'proposalId': string;
  'requestedByUserId': number;
  'storyId': number;
  'storyVersionId': number;
  'artifactType': string;
  'operationType': string;
  'originalContent': unknown | null;
  'suggestedContent': unknown | null;
  'status': string;
  'createdAt': string;
  'expiresAt': string;
}

export interface AIStoryCreativeInputDto {
  'topic': string;
  'genre': string | null;
  'characterMode': string;
  'characters': (string)[];
  'settingMode': string;
  'setting': string | null;
  'lesson': string;
  'vocabularyLevel': string;
  'language': string | null;
  'targetLength': number;
}

export interface AIStoryInputContextDto {
  'childProfileId': number;
  'childNickname': string;
  'ageBand': string;
  'readingLevel': number;
  'defaultVocabularyLevel': string;
  'availableVocabularyLevels': (string)[];
  'defaultLanguage': string;
  'availableLanguages': (string)[];
  'availableOutputModes': (string)[];
  'maximumLength': number;
  'requiredApprovalMode': string;
  'parentalGateEnabled': boolean;
  'safetyScoreThreshold': number | null;
  'readabilityScoreThreshold': number | null;
  'comprehensionGoal': string | null;
  'interests': (string)[];
  'allowedCategoryCodes': (string)[];
  'restrictedCategoryCodes': (string)[];
  'blockedCategoryCodes': (string)[];
  'characterModes': (string)[];
  'settingModes': (string)[];
}

export interface AIStoryInputWarningDto {
  'code': string;
  'message': string;
}

export interface AIStoryInputWarningsRequestDto {
  'topic'?: string | null;
  'characterMode'?: 'specified' | 'ai_suggested' | null;
  'characters'?: (string)[] | null;
  'outputMode'?: string | null;
}

export interface AIStoryInputProgressDto {
  'storyId': number;
  'outputMode': string;
  'requestId': number;
  'inputStatus': string;
  'handoffStatus': string;
  'handoffJobId': number | null;
  'attemptCount': number;
  'maxAttempts': number;
  'reasonCode': string | null;
  'fallbackMessage': string | null;
  'canRetry': boolean;
  'createdAt': string;
  'updatedAt': string | null;
  'guardrailCheckedAt': string | null;
  'handoffCreatedAt': string | null;
}

export interface AcceptInvitationRequestDto {
  'invitationCode': string;
}

export interface AdaptExistingStoryRequestDto {
  'storyId': number;
  'baseStoryVersionId': number;
  'guideline': string | null;
}

export type AgeBand = 1 | 2;
export type AgeBandName = 'Age_6_8' | 'Age_9_10';
export interface AgePresetDto {
  'ageBand': string;
  'blockedCategoryIds': (number)[];
}

export interface AnswerAssistanceRequest {
  'operationId': string;
  'expectedTaskRevision': number;
  'clarificationStepId': number;
  'questionId': string;
  'choiceId': string | null;
  'customAnswer': string | null;
  'letAiPropose': boolean;
}

export interface ApiResponse<T = unknown> {
  'success': boolean;
  'message': string;
  'data': T | null;
  'errors': (string)[] | null;
}

export interface ApplyDiscardResponseDto {
  'success': boolean;
  'message': string;
}

export type ApprovalMode = 1 | 2;
export type ApprovalModeName = 'AlwaysManual' | 'AutoPublishOnThreshold';
export interface ApproveBlockerDto {
  'code': string;
  'message': string;
}

export interface ApproveOutlineRequestDto {
  'approvalKey': string;
}

export interface ConfirmCreatorContentRequestDto {
  'versionId': number;
}

export interface ConfirmCreatorContentResponseDto {
  'storyId': number;
  'versionId': number;
  'status': string;
  'confirmedAt': string;
}

export interface ApproveResponseDto {
  'success': boolean;
  'storyId': number;
  'status': string;
  'approvedAt': string;
}

export interface ArchiveExistingStoryRequestDto {
  'storyId': number;
  'reason': string;
}

export interface ArchiveReportRequestDto {
  'archiveReason': ArchivedReasonName;
  'reason': string;
}

export interface ArchiveRequestDto {
  'reason': string | null;
}

export interface ArchiveResponseDto {
  'success': boolean;
  'storyId': number;
  'status': string;
}

export type ArchivedReason = 1 | 2 | 3 | 4;
export type ArchivedReasonName = 'SupervisorPreference' | 'SafetyConcern' | 'Copyright' | 'Inappropriate';
export interface ArtifactChangeDto {
  before?: string | null;
  after?: string | null;
  'kind': string;
  'change': string;
  'key': string;
}

export interface ArtifactGenerationResultDto {
  'storyId': number;
  'storyVersionId': number;
  'vocabularyCount': number;
  'quizCount': number;
  'discussionCount': number;
  'success': boolean;
  'message': string;
}

export interface ArtifactStatusDto {
  'state': string;
  'itemCount': number;
}

export interface AssistanceActiveOperation {
  'operationId': string;
  'stepId': number;
  'status': string;
  'leaseExpiresAt': string | null;
}

export interface AssistanceAiResult {
  'resultType': string;
  'question': AssistanceQuestion | null;
  'options': (AssistanceOption)[];
  'findings': (AssistanceFinding)[];
  'patch': AssistancePatch | null;
  'checksPerformed': (string)[];
  'warnings': (string)[];
  'assumptions': (string)[];
  'coverage': string | null;
  'provider': string | null;
  'model': string | null;
  'promptVersion': string | null;
}

export interface AssistanceChoice {
  'id': string;
  'text': string;
}

export interface AssistanceCommand {
  'operationId': string;
  'expectedTaskRevision': number;
}

export interface AssistanceCommandResult {
  'taskId': number;
  'stepId': number;
  'taskRevision': number;
  'status': string;
  'isRunning': boolean;
  'step': AssistanceStepDto;
  'pollUrl': string | null;
  'snapshotHash': string | null;
}

export interface AssistanceConstraints {
  'keep': (string)[];
  'avoid': (string)[];
}

export interface AssistanceDirection {
  'confirmedDirectionText': string;
  'constraints': AssistanceConstraints;
}

export interface AssistanceFinding {
  'id': string;
  'start': number;
  'length': number;
  'quote': string;
  'comment': string;
  'suggestedGoal': string;
}

export interface AssistanceOption {
  'id': string;
  'summary': string;
  'direction': string;
}

export interface AssistancePatch {
  'kind': string;
  'start': number;
  'length': number;
  'text': string;
  'quote': string;
}

export interface AssistanceProvenance {
  'schemaVersion': number;
  'newReferences': (AssistanceProvenanceReference)[];
  'baseVersionId': number | null;
  'restoredFromVersionId': number | null;
  'restoredSourceSummary': string | null;
}

export interface AssistanceProvenanceReference {
  'taskId': number;
  'stepId': number;
  'usage': string;
  'snapshotHash': string;
  'resultHash': string | null;
  'provider': string | null;
  'model': string | null;
  'promptVersion': string | null;
}

export interface AssistanceQuestion {
  'id': string;
  'text': string;
  'choices': (AssistanceChoice)[];
}

export interface AssistanceReference {
  'taskId': number;
  'stepId': number;
  'usage': string;
}

export interface OutlineLine { key: string; label: string; value: string }
export interface OutlineSection { supportGroup: string; title: string; lines: OutlineLine[] }
export interface OutlineInput { templateId: string | null; catalogVersion: string | null; sections: OutlineSection[] }
export interface CreateOutlineExpansionRequest {
  operationId: string; revisionToken: string; baseVersionId: number | null;
  outline: OutlineInput; sectionKey: string; editorSnapshot: EditorSnapshot;
  cursorIndex: number; goal: string | null; constraints: AssistanceConstraints | null;
  targetChildProfileId: number | null;
}
export interface OutlineExpansionCommand { operationId: string; expectedTaskRevision: number }
export interface OutlineExpansionAiResult {
  resultType: string; text: string; coveredLineKeys: string[]; warnings: string[];
  assumptions: string[]; provider: string; model: string; promptVersion: string;
}
export interface OutlineExpansionDto {
  expansionId: number; sectionKey: string; status: 'Open' | 'Running' | 'Ready' | 'Failed' | 'Closed';
  taskRevision: number; isRunning: boolean; result: OutlineExpansionAiResult | null;
  errorCode: string | null; pollUrl: string | null;
}

export interface AssistanceStepDto {
  'stepId': number;
  'sequence': number;
  'operationId': string;
  'kind': string;
  'status': string;
  'resultingTaskRevision': number;
  'errorCode': string | null;
  'result': AssistanceAiResult | null;
  'direction': AssistanceDirection | null;
  'createdAt': string;
  'directionStepId': number | null;
  'answer': string | null;
}

export interface AssistanceTarget {
  'kind': string;
  'start': number;
  'length': number;
}

export interface AssistanceTaskDto {
  'taskId': number;
  'storyId': number;
  'entryPoint': string;
  'status': string;
  'taskRevision': number;
  'sourceVersionId': number | null;
  'sourceRevisionToken': string;
  'audienceRevision': number;
  'snapshotHash': string;
  'snapshot': EditorSnapshot;
  'target': AssistanceTarget;
  'storyContextStale': boolean;
  'audienceContextStale': boolean;
  'currentStoryRevisionToken': string;
  'currentAudienceRevision': number;
  'activeOperation': AssistanceActiveOperation | null;
  'activeClarificationStepId': number | null;
  'acceptedAnswerStepId': number | null;
  'activeOptionsStepId': number | null;
  'activeReviewStepId': number | null;
  'activeDirectionStepId': number | null;
  'activeTrialStepId': number | null;
  'activeDirection': AssistanceStepDto | null;
  'activeTrial': AssistanceStepDto | null;
  'parentTaskId': number | null;
  'sourceReviewStepId': number | null;
  'findingId': string | null;
  'activeResult': AssistanceAiResult | null;
  'acceptedAnswer': string | null;
  'goal': string | null;
  'constraints': AssistanceConstraints | null;
  'language': string | null;
  'ageBand': string | null;
}

export interface AssistanceTaskSummary {
  'taskId': number;
  'entryPoint': string;
  'status': string;
  'taskRevision': number;
  'createdAt': string;
}

export interface AuditLogDto {
  'id': number;
  'actorUserId': number | null;
  'action': string;
  'entityType': string;
  'entityId': number;
  'occurredAt': string;
}

export interface AuthResponseDto {
  'accessToken': string;
  'refreshToken': string;
  'tokenType': string;
  'expiresInSeconds': number;
  'user': UserProfileDto;
  'mfaRequired': boolean;
  'mfaSetupRequired': boolean;
  'mfaChallengeToken': string | null;
  'mfaProvisioningUri': string | null;
}

export interface AuthoringGuide {
  'id': string;
  'audienceRole': string;
  'purposes': (string)[];
  'supportGroup': string;
  'itemType': string;
  'title': string;
  'instruction': string;
  'example': string | null;
  'templateText': string | null;
  /** Biến `{{key}}` trong templateText; khi Moderator/Admin lưu nháp, BE bắt buộc `label` (≤100), `hint` ≤200. */
  'placeholderDefinitions': (GuidePlaceholder)[];
  'order': number;
}

export interface GuidePlaceholder {
  'key': string;
  'label': string | null;
  'hint': string | null;
}

export interface BusinessReportDto {
  'id': number;
  'periodStart': string;
  'periodEnd': string;
  'storiesGenerated': number;
  'storiesApproved': number;
  'storiesRejected': number;
  'readingSessionsCompleted': number;
  'status': string;
  'publishedAt': string | null;
}

export interface CancelAssistanceRequest {
  'operationId': string;
  'expectedTaskRevision': number;
  'targetOperationId': string;
}

export interface ChangePasswordRequestDto {
  'currentPassword': string;
  'newPassword': string;
  'confirmPassword': string;
  'currentRefreshToken': string | null;
}

export interface ChangeRequestPartDto {
  'severity'?: 'Minor' | 'Safety';
  'safetyReasons'?: string[];
  'partType': string;
  'partId': number | null;
  /** Câu trích trong cảnh; chỉ dùng với scene_text, tối đa 500 ký tự và phải có trong chữ của cảnh. */
  'quote'?: string | null;
  'note': string;
}

/** Mã vị trí của một mục lỗi (partType); partId là id cảnh cho scene_*, id mục cho quiz / vocabulary / listening, null cho cover / metadata. */
export type ModerationFindingPartType = 'scene_text' | 'scene_image' | 'scene_audio' | 'cover' | 'metadata' | 'quiz' | 'vocabulary' | 'listening';
export type FindingCreatorResponse = 'Fixed' | 'Explained';
export type FindingVerdict = 'Passed' | 'NotPassed';

/** Một mục lỗi theo vị trí. snapshot do server chụp; ảnh / âm thanh đã ký link (url), bìa đã đổi sang coverImageUrl xem được. */
export interface ModerationFindingDto {
  'storyVersionId': number;
  'severity'?: 'Minor' | 'Safety';
  'safetyReasons'?: string[];
  'id': number;
  'partType': ModerationFindingPartType | string;
  'partId': number | null;
  'sceneIndex': number | null;
  'quote': string | null;
  'snapshot': Record<string, unknown>;
  'note': string;
  'creatorResponse': FindingCreatorResponse | null;
  'creatorResponseText': string | null;
  'respondedAt': string | null;
  'verdict': FindingVerdict | null;
  'verdictAt': string | null;
  'previousFindingId': number | null;
}

/** Kết luận của Moderator cho một mục lỗi vòng trước; noteOverride chỉ có nghĩa với NotPassed khi yêu cầu sửa tiếp. */
/** Trạng thái một lượt AI gợi ý sửa mục lỗi (backend trả chuỗi). */
export type FindingSuggestionStatus = 'Ready' | 'Applied' | 'Discarded' | 'SafetyRejected';

/** Một lượt gợi ý. `original` / `suggested` cùng hình dạng theo loại phần; `suggested` luôn null khi SafetyRejected. */
export interface FindingSuggestionDto {
  'id': number;
  'findingId': number;
  'partType': ModerationFindingPartType | string;
  'partId': number | null;
  'status': FindingSuggestionStatus;
  'original': Record<string, unknown>;
  'suggested': Record<string, unknown> | null;
  'explanation': string | null;
  'createdAt': string;
  'appliedAt': string | null;
}

export interface FindingSuggestionListDto {
  'items': FindingSuggestionDto[];
  'attemptsUsed': number;
  'attemptsMax': number;
  /** Chỉ phần tương tác nghe: loại và vai trò từng lựa chọn. */
  'interaction'?: FindingInteractionDto | null;
}

/** `sortOrder` khớp `options[].sortOrder`; `role`: None, Item, Target, Result, Clue, Node, Card, Fact. */
export interface FindingInteractionDto {
  'type': string;
  'options': { 'sortOrder': number; 'isMatch': boolean; 'role': string }[];
}

/** Body khi nhờ AI gợi ý: Creator muốn sửa thế nào (tối đa 1000 ký tự); AI đọc cùng ghi chú của kiểm duyệt viên. */
export interface CreateFindingSuggestionRequest {
  'creatorNote'?: string | null;
}

/** Body của Apply: `editedJson` là bản Creator tự chỉnh (cùng hình dạng với `suggested`); bỏ trống = dùng đúng gợi ý của AI. */
export interface ApplyFindingSuggestionRequest {
  'editedJson'?: Record<string, unknown> | null;
}
export interface FindingVerdictDto {
  'findingId': number;
  'verdict': FindingVerdict;
  'noteOverride'?: string | null;
}

export interface FindingResponseRequest {
  'response': FindingCreatorResponse;
  'text'?: string | null;
}

export interface ApproveRequestDto {
  'findingVerdicts'?: (FindingVerdictDto)[];
}

export interface ChildAccessCredentialDto {
  'childProfileId': number;
  'hasEasyLogin': boolean;
  'easyLoginCreatedAt': string | null;
  'secret': string | null;
}

export type ChildCreationMode = 1 | 2;
export type ChildCreationModeName = 'ReviewFirst' | 'ListenNow';
export interface ChildProfileDto {
  'id': number;
  'ownerUserId': number;
  'nickname': string;
  'avatarId': string;
  'ageBand': string;
  'age': number | null;
  'language': string;
  'status': string;
  'createdAt': string;
  'shouldReapplyBlockedPreset': boolean;
  'suggestedReadingMode': string | null;
}

export interface ChildSessionDto {
  'childProfileId': number;
  'avatarId': string;
  'accessToken': string;
  'expiresInSeconds': number;
}

export interface ChildSessionProfileDto {
  'childProfileId': number;
  'nickname': string;
  'ageBand': string;
}

export interface ClaimInvitationRequestDto {
  'invitationCode': string;
}

export interface ClaimInvitationResultDto {
  'maskedEmail': string;
  'otpExpiresAt': string;
}

export interface ConfirmAssistanceDirectionRequest {
  'operationId': string;
  'expectedTaskRevision': number;
  'optionsStepId': number;
  'optionId': string | null;
  'directionText': string | null;
  'confirmedConstraints': AssistanceConstraints;
}

export interface ConfirmCreatorImportRequest {
  'operationId': string;
  'revisionToken': string;
  'baseVersionId': number | null;
  'previewToken': string;
  'content': string;
  'title': string;
  'sourceDeclaration': string;
  'rightsDeclaration': string;
}

export interface ConfirmEmailChangeRequestDto {
  'otp': string;
}

export interface ContentCategoryDto {
  'id': number;
  'code': string;
  'displayName': string;
  'isActive': boolean;
  'defaultBlockedAgeBands': (string)[];
}

export interface ContentGenerationProgressDto {
  'storyId': number;
  'outputMode': string;
  'storyStatus': string;
  'currentStep': string;
  'content': string;
  'vocabulary': string;
  'quiz': string;
  'discussion': string;
  'isComplete': boolean;
  'waitingForModeration': boolean;
  'lastErrorCode': string | null;
  'qualityFailure': ContentQualityFailureDto | null;
  'stableStoryVersionId': number | null;
}

export interface ContentQualityFailureDto {
  'refinementAttempts': number;
  'safetyScore': number | null;
  'failedGates': (ContentQualityGateFailureDto)[];
}

export interface ContentQualityGateFailureDto {
  'gate': string;
  'reasonCode': string;
  'violations': (string)[];
}

export interface ContentReportDecisionResultDto {
  'revisionDueAt'?: string | null;
  'keptPublic'?: boolean;
  'itemId': number;
  'reportId': number;
  'storyId': number;
  'decision': string;
  'moderationOutcome'?: ModerationStoryOutcome | string;
  'violatedParts'?: (ViolatedPart)[];
  'targetVersionId'?: number | null;
  'storyPublished'?: boolean;
  'storyArchived': boolean;
  'decidedAt': string;
}

export interface ContentReportStoryDecisionRequestDto {
  'readingMediaOnlyVerified'?: boolean;
  'outcome': Exclude<ModerationStoryOutcome, 'None' | 'Approved'>;
  /** Yêu cầu chỉnh sửa: backend suy ra từ parts nên không cần gửi. Gỡ & khóa: theo rejectionReasons hoặc archiveReason. */
  'violatedParts'?: (ViolatedPart)[];
  /** Vị trí lỗi: bắt buộc ≥ 1 khi RequestEditAndResubmit (thiếu → 400 FINDINGS_REQUIRED), tùy chọn khi RemoveAndLock. */
  'parts'?: (ChangeRequestPartDto)[];
  'targetVersionId'?: number | null;
  'archiveReason'?: ArchivedReasonName | null;
  /** Gỡ & khóa theo danh sách lý do (giống Từ chối & khóa); có thì không cần violatedParts / archiveReason. */
  'rejectionReasons'?: string[];
  'reason': string;
}

export interface ContentReportDetailDto {
  'minorRevisionDeadlineDays'?: number;
  'readingMediaOnly'?: boolean;
  'itemId': number;
  'reportId': number;
  'reason': string;
  'description': string | null;
  'attachmentUrl': string | null;
  'isReviewItem': boolean;
  /** Moderator tạo yêu cầu rà soát; chỉ có khi isReviewItem = true. Report của phụ huynh luôn null. */
  'requestedByUserId': number | null;
  'requestedByName': string | null;
  'itemStatus': string;
  'createdAt': string;
  'story': ReportedStoryDto;
  'version': ReportedVersionDto | null;
  'scenes': (ReportedSceneDto)[];
  'vocabulary': (ReportedVocabularyDto)[];
  'quizzes': (ReportedQuizDto)[];
  'listening'?: (ReportedListeningDto)[];
  /** Mục lỗi đã ghi cho chính mục này (rỗng khi chưa quyết định). */
  'findings'?: (ModerationFindingDto)[];
}

export interface ReportedListeningOptionDto {
  'text': string;
  'feedback': string | null;
  'isMatch': boolean;
  /** None, Item, Target, Result, Clue, Node, Card, Fact. */
  'role'?: string;
  'correctOrder': number | null;
  'imageDescription': string | null;
  'imageUrl': string | null;
}

/** Tương tác khi nghe trong nội dung bị báo cáo / đang công khai (giữ đúng thứ tự backend trả). */
export interface ReportedListeningDto {
  /** Mã tương tác (partId của mục lỗi listening). Backend luôn trả; để optional chỉ phòng gói báo cáo cũ. */
  'id'?: number;
  'type': string;
  'kind': string | null;
  'prompt': string | null;
  'characterName': string | null;
  'sourceQuote': string | null;
  'hiddenWord': string | null;
  'hint': string | null;
  'explanation': string | null;
  'matchFeedback': string | null;
  'noMatchFeedback': string | null;
  'waitFeedback': string | null;
  'options': (ReportedListeningOptionDto)[];
}

export type ContentReportReason =1 | 2 | 3 | 4 | 5 | 6;
export type ContentReportReasonName = 'SafetyConcern' | 'Inappropriate' | 'WrongAgeBand' | 'Other' | 'Copyright' | 'Cultural';
export interface ContentReportResultDto {
  'reportId': number;
  'storyId': number;
  'reason': string;
  'status': string;
  'createdAt': string;
}

export interface MyContentReportDto extends ContentReportResultDto {
  'storyTitle': string;
  'description': string | null;
}

export interface CreateAssistanceTaskRequest {
  'operationId': string;
  'entryPoint': string;
  'baseVersionId': number | null;
  'revisionToken': string;
  'editorSnapshot': EditorSnapshot;
  'target': AssistanceTarget;
  'goal': string;
  'constraints': AssistanceConstraints;
  'parentTaskId': number | null;
  'sourceReviewStepId': number | null;
  'findingId': string | null;
}

export interface CreateAssistanceTrialRequest {
  'operationId': string;
  'expectedTaskRevision': number;
  'directionStepId': number;
}

export interface CreateChildProfileRequestDto {
  'nickname': string;
  'ageBand': AgeBandName;
  'language': string;
  'age': number | null;
  'avatarId': string | null;
}

export interface CreateContentCategoryRequestDto {
  'code': string;
  'displayName': string;
  'isActive': boolean;
  'defaultBlockedAgeBands': (string)[] | null;
}

export interface CreateContentReportRequestDto {
  'storyId': number;
  'reason': ContentReportReasonName;
  'description': string | null;
  'attachmentUrl': string | null;
}

export interface CreateCreatorDraftRequest {
  'operationId': string;
  'title': string;
  'description': string;
  'language': string;
  'ageBand': string;
  'age'?: number | null;
  'genre': string;
  'experienceMode': string;
}

export interface ManualListeningTypeDto {
  'type': string;
  'done': boolean;
}

export interface ManualListeningStatusDto {
  'storyId': number;
  'versionId': number;
  'age': number;
  'types': ManualListeningTypeDto[];
  'complete': boolean;
  'shortfallReason'?: string | null;
  'canGenerate'?: boolean;
}

export interface CreateDataRequestDto {
  'childProfileId': number;
  'requestType': string;
  'currentPassword': string | null;
  'confirmNickname': string | null;
}

export interface CreateInvitationRequestDto {
  'inviteeEmail': string | null;
  'expiresInDays': number;
}

export interface CreateParentDraftRequest {
  'operationId': string;
  'childProfileId'?: number | null;
  'title': string;
  'language': string | null;
  'purpose': string | null;
  'experienceMode': string;
}

export interface CreatePaymentTransactionRequestDto {
  'planId': number;
}

export interface CreatePermissionRequestRequestDto {
  'permissions': (Permission)[];
}

export interface CreateProposalResponseDto {
  'proposalId': string;
  'message': string;
}

export interface CreateStoryRequestDto {
  'title': string;
  'description': string | null;
  'content': string | null;
  'coverImageUrl': string | null;
  'genre': string | null;
  'moralLesson': string | null;
  'ageBand': string;
  'language': string;
  'isAiGenerated': boolean;
}

export interface CreatorAIStoryInputContextDto {
  'recommendedTargetLength'?: number;
  'ageBand': string;
  'readingLevel': number;
  'defaultLanguage': string;
  'availableLanguages': (string)[];
  'availableVocabularyLevels': (string)[];
  'maximumLength': number;
  'requiredApprovalMode': string;
  'safetyScoreThreshold': number;
  'blockedCategoryCodes': (string)[];
  'availableOutputModes': (string)[];
}

export interface CreatorCommand {
  'operationId': string;
}

export interface CreatorContentSavedDto {
  'story': CreatorDraftDto;
  'version': CreatorVersionDto;
}

export interface CreatorDraftDto {
  'age'?: number | null;
  'openItemId'?: number | null;
  'openItemType'?: string | null;
  'openItemStatus'?: string | null;
  'storyId': number;
  'authorUserId': number;
  'title': string;
  'description': string;
  'language': string;
  'ageBand': string;
  'genre': string;
  'experienceMode': string;
  'audienceRevision': number;
  'revisionToken': string;
  'selectedVersionId': number | null;
  'lastVersionNo': number;
  'createdAt': string;
  'updatedAt': string | null;
  'source': string;
  'status': string;
  'coverImageUrl'?: string | null;
  'isPublished'?: boolean;
  'reviewStatus'?: string | null;
  'isArchived'?: boolean;
  'moderationOutcome'?: ModerationStoryOutcome | string;
  'violatedParts'?: (ViolatedPart)[];
  'targetVersionId'?: number | null;
  'targetVersionNo'?: number | null;
  'isLocked'?: boolean;
  'hasSavedInput'?: boolean;
  'canReuseIdea'?: boolean;
  'canMoveToTrash'?: boolean;
  /** Số bé đang có quyền đọc qua gói đã giao (truyện phụ huynh tự soạn). */
  'deliveredChildCount'?: number;
  'isTrashed'?: boolean;
  'trashedAt'?: string | null;
  'restoreDeadlineAt'?: string | null;
  'allowedActions'?: CreatorStoryAllowedActionsDto;
}

export interface CreatorImportFileForm {
  'file': File;
  'revisionToken': string;
  'operationId': string;
}

export interface CreatorImportPreviewDto {
  'previewToken': string;
  'storyId': number;
  'content': string;
  'inputMethod': string;
  'fileName': string | null;
  'sourceHash': string;
  'expiresAt': string;
}

export interface CreatorVersionCommand {
  'operationId': string;
  'revisionToken': string;
  'baseVersionId': number | null;
}

export interface CreatorVersionDto {
  'versionId': number;
  'storyId': number;
  'versionNo': number;
  'baseVersionId': number | null;
  'restoredFromVersionId': number | null;
  'editorUserId': number;
  'title': string;
  'content': string;
  'origin': string;
  'sourceDeclaration': string;
  'rightsDeclaration': string;
  'importFileName': string | null;
  'importSourceHash': string | null;
  'audienceRevision': number;
  'createdAt': string;
  'assistance': unknown | null;
}

export interface DataRequestDto {
  'id': number;
  'childProfileId': number;
  'requestType': string;
  'status': string;
  'rejectionReason': string | null;
  'createdAt': string;
  'resolvedAt': string | null;
  'resolvedByUserId': number | null;
}

export interface DeleteAccountPreviewDto {
  /** Mọi hồ sơ bé (trừ Deleted) sẽ bị xoá cùng tài khoản khi deleteChildProfiles = true. */
  'childProfiles': (OwnedChildProfileSummaryDto)[];
}

export interface DeleteAccountRequestDto {
  'currentPassword': string;
  /** Bắt buộc true khi còn hồ sơ bé, nếu không BE trả 400. */
  'deleteChildProfiles': boolean;
}

export interface DiscussionItemDto {
  'id': number | null;
  'question': string;
  'isMoralLesson': boolean;
}

export interface DiscussionReviewDto {
  'storyId': number;
  'versionId': number;
  'items': (DiscussionItemDto)[];
}

export interface DismissReportRequestDto {
  'reason': string;
}

export interface EasyLoginSecretDto {
  'secret': string;
  'createdAt': string;
}

export interface EditOutlineRequestDto {
  'title': string;
  'opening': string;
  'development': string;
  'ending': string;
  'lesson'?: string | null;
}

export interface EditorSnapshot {
  'title': string;
  'content': string;
}

export interface EvaluateExistingStoryRequestDto {
  'storyVersionId': number;
}

export interface EvaluationIssueDto {
  'code': string;
  'message': string;
}

export type ExistingStoryDecision = 1 | 2 | 3;
export type ExistingStoryDecisionName = 'Suitable' | 'AdaptRecommended' | 'Blocked';
export interface ExistingStoryEvaluationDto {
  'storyId': number;
  'storyVersionId': number;
  'decision': ExistingStoryDecision;
  'hardSafetyIssues': (EvaluationIssueDto)[];
  'profileFitIssues': (EvaluationIssueDto)[];
  'recommendedAgeBand': number | null;
  'readabilityFkgl': number | null;
  'readabilityFre': number | null;
  'safetyScore': number | null;
  'wordCount': number | null;
  'canKeepOriginal': boolean;
  'decisionText': string;
}

export interface ForgotPasswordRequestDto {
  'email': string;
}

export interface GenerateArtifactsRequestDto {
  'storyVersionId': number | null;
  'includeVocabulary': boolean;
  'includeQuiz': boolean;
  'includeDiscussion': boolean;
}

export interface GenerateBusinessReportRequestDto {
  'periodStart': string;
  'periodEnd': string;
}

export interface GrantAdministratorRequestDto {
  'email': string;
}

export interface GrantReviewViewRequestDto {
  'sourceTab': string;
  'storyId': number | null;
  'storyVersionId': number | null;
  'readingRoadmapId': number | null;
}

export interface GuidePage {
  'catalogVersion': string;
  'locale': string;
  'pageIndex': number;
  'pageSize': number;
  'totalCount': number;
  'items': (AuthoringGuide)[];
}

export interface StoryOutlineField {
  key: string;
  label: string;
  supportGroup: string;
  isRequired: boolean;
  maxLength: number;
  suggestions: string[];
  example: string;
}

export interface StoryOutlineTemplate {
  id: string;
  title: string;
  description: string;
  purpose: string;
  minAge: number;
  maxAge: number;
  instruction: string;
  fields: StoryOutlineField[];
  sections: { title: string; templateText: string }[];
  exampleValues: Record<string, string>;
}

export interface StoryOutlineTemplatePage {
  locale: string;
  purpose: string | null;
  age: number;
  items: StoryOutlineTemplate[];
}

export interface RenderStoryOutlineResult {
  templateId: string;
  text: string;
  isPlainText: boolean;
}

export interface IllustrationBeatMediaItem {
  'beatId': number;
  'beatOrder': number;
  'startOffset': number;
  'endOffset': number;
  'visualFocus': string;
  'assetId': number | null;
  'status': string;
  'url': string | null;
}

export interface ImportExistingStoryFileForm {
  'file': File;
  'title': string | null;
  'childProfileId': number;
  'language': string;
  'outputMode': string;
  'idempotencyKey': string | null;
}

export interface ImportStoryRequestDto {
  'inputMethod': string;
  'content': string | null;
  'title': string | null;
  'childProfileId': number;
  'language': string;
  'outputMode': string;
  'idempotencyKey': string | null;
}

export interface ImportStoryResponseDto {
  'storyId': number;
  'outputMode': string;
  'storyVersionId': number;
  'storyStatus': string;
  'editType': string;
  'contentLength': number | null;
  'inputStatus': string;
  'reasonCode': string | null;
  'fallbackMessage': string | null;
  'canProceed': boolean;
  'warnings': (string)[];
}

export interface InvitationDto {
  'id': number;
  'childProfileId': number;
  'invitationCode': string;
  'status': string;
  'expiresAt': string | null;
}

export interface InvitationPreviewDto {
  'invitationId': number;
  'inviterName': string;
  'childNickname': string;
  'childAgeBand': string;
}

export interface InviteStaffRequestDto {
  'role': 'Moderator' | 'Administrator';
  'fullName': string;
  'email': string;
  'expertise': string | null;
  'note': string | null;
}

export interface KeepOriginalRequestDto {
  'storyId': number;
  'storyVersionId': number;
  'overrideReason': string;
}

export interface LearningProfileDto {
  'id': number;
  'childProfileId': number;
  'readingLevel': number;
  'readingMode': string;
  'comprehensionGoal': string | null;
  'targetSkills': (LearningProfileSkillDto)[];
  'topics': (LearningProfileTopicDto)[];
}

export interface LearningProfileSkillDto {
  'code': string;
  'name': string;
  'domain': string;
  'domainName': string;
}

export interface LearningProfileTopicDto {
  'topic': string;
  'relation': string;
}

export interface LoginRequestDto {
  'identifier': string;
  'password': string;
}

export interface LoginWithEasyLoginRequestDto {
  'secret': string;
}

export interface LogoutRequestDto {
  'refreshToken': string;
}

export interface ManualEditRequestDto {
  'storyId': number;
  'baseStoryVersionId': number;
  'title': string;
  'content': string;
  'lesson': string;
}

export interface MarkPartViewedRequestDto {
  'partType': string;
  'partId': number;
}

export interface MediaGenerationProgress extends MediaPackageState {
  issues?: import('@/app/types/aiStory').MediaGenerationIssue[];
  'storyId': number;
  'approvedStoryVersionId': number | null;
  'storyStatus': string;
  'jobStatus': string;
  'sceneCount': number;
  'readyIllustrations': number;
  'readyAudio': number;
  'isReady': boolean;
  'errorCode': string | null;
  'requiredIllustrations': number;
  'missingIllustrationBeatIds': (number)[] | null;
  'missingAudioSegmentIds': (number)[] | null;
  'manualReviewAssetIds': (number)[] | null;
  'scenesWithoutValidBeats': (number)[] | null;
}

export interface ModerationItemEventSubmissionDto {
  'eventId': number;
  'eventTitle': string;
  'reviewCutoffAt': string | null;
  'eventSubmissionId': number;
}

export interface ModerationItemDetailDto {
  'id': number;
  'itemType': string;
  'status': string;
  'priority': string;
  'storyId': number | null;
  'storyTitle': string | null;
  'storyVersionId': number | null;
  'contentReportId': number | null;
  'readingRoadmapId': number | null;
  'createdByUserId': number | null;
  'createdByName': string | null;
  'isResubmission': boolean;
  'slaDueAt': string | null;
  'isOverdue': boolean;
  'claimedByUserId': number | null;
  'claimedByName': string | null;
  'claimedAt': string | null;
  'claimExpiresAt': string | null;
  'reservedForUserId'?: number | null;
  'reservedForName'?: string | null;
  'reservedUntil'?: string | null;
  'createdAt': string;
  'eventSubmissions'?: (ModerationItemEventSubmissionDto)[];
  'rowVersion': number;
  'flags': string | null;
  'checklist': string | null;
  'reviewProgress': string | null;
}

export type ModerationItemStatus = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13;
export type ModerationItemStatusName = 'Pending' | 'Claimed' | 'Approved' | 'ChangesRequested' | 'Rejected' | 'Cleared' | 'Blocked' | 'Dismissed' | 'Archived' | 'Escalated' | 'Withdrawn' | 'Removed' | 'Closed';
export interface ModerationItemSummaryDto {
  'id': number;
  'itemType': string;
  'status': string;
  'priority': string;
  'storyId': number | null;
  'storyTitle': string | null;
  'storyVersionId': number | null;
  'contentReportId': number | null;
  'readingRoadmapId': number | null;
  'createdByUserId': number | null;
  'createdByName': string | null;
  'isResubmission': boolean;
  'slaDueAt': string | null;
  'isOverdue': boolean;
  'claimedByUserId': number | null;
  'claimedByName': string | null;
  'claimedAt': string | null;
  'claimExpiresAt': string | null;
  'reservedForUserId'?: number | null;
  'reservedForName'?: string | null;
  'reservedUntil'?: string | null;
  'createdAt': string;
  'eventSubmissions'?: (ModerationItemEventSubmissionDto)[];
}

export type ModerationItemType = 1 | 2 | 3 | 4 | 5 | 6;
export type ModerationItemTypeName = 'PublicStoryReview' | 'GrayZoneStory' | 'ContentReport' | 'RoadmapTemplateReview' | 'CommunitySubmission' | 'PublicStoryRemoval';
export type ModerationPriority = 1 | 2 | 3;
export type ModerationPriorityName = 'High' | 'Medium' | 'Low';
export interface ModerationQueueQueryDto {
  'itemType': ModerationItemType | null;
  'status': ModerationItemStatus | null;
  'priority': ModerationPriority | null;
  'onlyOverdue': boolean;
  'onlyMyEventSubmissions'?: boolean;
  'pageIndex': number;
  'pageSize': number;
}

export interface ModerationReviewViewDto {
  'id': number;
  'sourceTab': string;
  'storyId': number | null;
  'storyVersionId': number | null;
  'readingRoadmapId': number | null;
  'grantedAt': string;
  'expiresAt': string;
}

export interface StaffAccountDto {
  'userId': number;
  'email': string;
  'fullName': string;
  'role': string;
  'expertise': string | null;
  'status': string;
  'isActivated': boolean;
  'activatedAt': string | null;
  'lastLoginAt': string | null;
  'inviteExpiresAt': string | null;
}

export interface NotificationDto {
  'id': number;
  'childProfileId': number | null;
  'type': string;
  'group': string;
  'payload': string | null;
  'status': string;
  'readAt': string | null;
  'createdAt': string;
}

export interface OutlineProgressDto {
  'storyId': number;
  'storyStatus': string;
  'currentVersion': OutlineVersionDto | null;
  'activeOperation': string | null;
  'activeJobStatus': string | null;
  'lastErrorCode': string | null;
}

export interface OutlineVersionDto {
  'id': number;
  'versionNo': number;
  'editType': string;
  'title': string;
  'opening': string;
  'development': string;
  'ending': string;
  'lesson'?: string | null;
  'isCurrent': boolean;
  'editorUserId': number | null;
  'outlineApprovedByUserId': number | null;
  'outlineApprovedAt': string | null;
  'createdAt': string;
}

export interface OwnedChildProfileSummaryDto {
  'id': number;
  'nickname': string;
  'status': string;
}

export interface OwnershipTransferRequestDto {
  'id': number;
  'childProfileId': number;
  'currentOwnerUserId': number;
  'targetSupervisorUserId': number;
  'requesterUserId': number;
  'responderUserId': number;
  'status': string;
  'createdAt': string;
  'respondedAt': string | null;
}

export interface PageRequest {
  'pageIndex': number;
  'pageSize': number;
  'searchTerm': string | null;
  'orderBy': string | null;
  'isDescending': boolean;
}

export interface PagedResult<T = unknown> {
  'items': (T)[];
  'pageIndex': number;
  'pageSize': number;
  'totalCount': number;
  'totalPages': number;
  'hasPreviousPage': boolean;
  'hasNextPage': boolean;
}

export interface ParentCheckDto {
  'checkId': number;
  'storyVersionId': number;
  'contextFingerprint': string;
  'canPrepare': boolean;
  'errors': (string)[];
  'warnings': (string)[];
  'coverage': string;
  /** Kết quả AI kiểm tra vùng xám; null khi hệ thống không dùng AI này. Thiếu ở các lần kiểm tra cũ. */
  'grayZoneStatus'?: string | null;
  'assessmentWarnings'?: ParentAssessmentWarningDto[];
  'requiresParentAcknowledgement'?: boolean;
}

export interface ParentAssessmentWarningDto {
  'source': string;
  'code': string;
  'reason': string;
  'evidence': (string)[];
  'occurredAtUtc': string;
}

export interface ParentCheckRequest {
  'operationId': string;
  'revisionToken': string;
  'baseVersionId': number | null;
}

export interface ParentChecklist {
  'intendedMeaning': boolean;
  'suitableForChild': boolean;
  'privacyChecked': boolean;
  'endingChecked': boolean;
}

export interface ParentContentConfirmRequest {
  'operationId': string;
  'revisionToken': string;
  'baseVersionId': number | null;
  'checkId': number;
  'checklist': ParentChecklist | null;
  'acknowledgeAssessmentWarnings'?: boolean;
}

export interface ParentContentConfirmationDto {
  'confirmationId': number;
  'storyVersionId': number;
  'checkId': number;
  'checklist': ParentChecklist;
}

export interface ParentDraftDto {
  'story': CreatorDraftDto;
  'childProfileId': number;
  'purpose': string;
  'isReadOnly': boolean;
  'readOnlyReason': string | null;
  'canUseAiAssistance': boolean;
  'aiUnavailableReason': string | null;
  /** Mã danh mục bé đang bị chặn (truyện chưa gắn bé thì rỗng); dùng để ẩn thể loại khỏi ô chọn. */
  'blockedCategoryCodes'?: (string)[] | null;
}

export interface ParentFamilyConfirmRequest {
  'operationId': string;
  'revisionToken': string;
  'baseVersionId': number | null;
  'preparationId': number;
}

export interface ParentFamilyConfirmationDto {
  title?: string | null;
  'confirmationId': number;
  'storyId': number;
  'storyVersionId': number;
  'childProfileId': number;
  'preparationId': number;
  'confirmedAt': string;
  'parentStoryPackageId'?: number | null;
}

export interface ParentFamilyRevokeRequest {
  'operationId': string;
  'revisionToken': string;
  'baseVersionId': number | null;
  'confirmationId': number;
}

export interface ParentOperationDto {
  'id': number;
  'kind': string;
  'storyVersionId': number | null;
  'sourceIsCurrent': boolean;
  'revokedAt': string | null;
  'result': unknown;
}

export interface ParentPreparationDto {
  mediaPackageRevision?: number | null;
  /** Có khi truyện giao theo gói: bé đọc bằng trang đọc thường. */
  parentStoryPackageId?: number | null;
  media?: import('@/app/types/aiStory').StoryMediaPackage | null;
  'preparationId': number;
  'storyId': number;
  'storyVersionId': number;
  'childProfileId': number;
  'audienceRevision': number;
  'contextFingerprint': string;
  'title': string;
  'language': string;
  'experienceMode': string;
  'segments': (ParentSegmentDto)[];
  'isReady': boolean;
  'missingRequirements': (string)[];
}

export interface ParentPrepareRequest {
  'operationId': string;
  'revisionToken': string;
  'baseVersionId': number | null;
  'contentConfirmationId': number;
  'segmentEnds': (number)[] | null;
}

export interface ParentSegmentDto {
  'order': number;
  'startOffset': number;
  'endOffset': number;
  'text': string;
}

export interface ParentSetupRequest {
  'operationId': string;
  'revisionToken': string;
  'baseVersionId': number | null;
  'purpose': string | null;
  'language': string | null;
  'experienceMode': string | null;
  /** Tên thể loại; null giữ nguyên, chuỗi rỗng bỏ thể loại. */
  'genre'?: string | null;
}

export interface PartialEditRequestDto {
  'versionId': number;
  'selection': TextSelectionDto;
  'instruction': string;
}

export type PasswordPolicy = Record<string, never>;

export type PaymentStatus = 'Pending' | 'Paid' | 'Expired' | 'MismatchAmount';

export interface ParentAccountDto {
  id: number;
  username: string;
  fullName: string;
  email: string;
  status: string;
  createdAt: string;
  lastLoginAt: string | null;
  currentPlanType: string;
  currentPlanName: string;
  currentCycleEndAt: string | null;
  childProfileCount: number;
}

/** Quản trị chỉ xem tuổi và trạng thái của bé, không có tên. */
export interface ParentChildProfileDto {
  age: number | null;
  ageBand: string;
  status: string;
}

export interface ParentAccountDetailDto extends ParentAccountDto {
  activeChildProfileCount: number;
  /** Thiếu khi backend cũ chưa trả danh sách. */
  childProfiles?: ParentChildProfileDto[];
  currentCycle: ParentCycleDto | null;
  upcomingCycles: ParentCycleDto[];
  cycleHistory: ParentCycleDto[];
  libraryStories: ParentLibraryStoriesDto;
  aiCredits: MyQuotaDto;
  recentPayments: ParentPaymentDto[];
  lockReason: string | null;
  lockedAt: string | null;
}

export type LibraryLimitRule = 'NewStories' | 'Reads' | 'Opens';

export interface ParentLibraryStoriesDto {
  limit: number | null;
  used: number;
  period: string;
  periodStart: string;
  resetsAt: string;
  rule?: LibraryLimitRule;
}

export interface ParentCycleDto {
  subscriptionId: number;
  planName: string | null;
  planType: string | null;
  status: string;
  startAt: string;
  endAt: string;
  paymentId: number;
  newLibraryStoriesLimit: number | null;
  libraryLimitRule?: LibraryLimitRule;
}

export interface ParentPaymentDto {
  id: number;
  planName: string | null;
  planType: string | null;
  amount: number;
  status: PaymentStatus;
  createdAt: string;
  paidAt: string | null;
}
export interface PaymentTransactionDto {
  'id': number;
  'planId': number;
  'planName': string;
  'planType': PlanType;
  'amount': number;
  /** Số đơn vị đã mua; bỏ trống khi Backend cũ. */
  'quantity'?: number;
  /** Phần trăm đã giảm theo số lượng; bỏ trống khi Backend cũ. */
  'discountPercent'?: number;
  'transactionCode': string;
  /** Chỉ có khi giao dịch Pending còn hạn. */
  'qrCodeUrl': string | null;
  'status': PaymentStatus;
  'createdAt': string;
  'expiresAt': string;
  'paidAt': string | null;
  'sepayTransactionId': string | null;
}

/** Giao dịch trong trang Admin: thêm người mua. */
export interface AdminPaymentTransactionDto extends PaymentTransactionDto {
  'payerUserId': number;
  'payerEmail': string;
  'payerName': string;
}

export type Permission = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type PermissionName = 'ViewProgress' | 'ViewResults' | 'AssignActivity' | 'ReceiveReport' | 'ApproveReadingLevel' | 'ApproveStory' | 'ManageSafetySettings' | 'GenerateStory';
export interface PermissionRequestDto {
  'id': number;
  'supervisionRelationshipId': number;
  'requesterUserId': number;
  'status': string;
  'permissions': (string)[];
  'createdAt': string;
  'respondedAt': string | null;
}

export type PolicyRule = 1 | 2 | 3;
export type PolicyRuleName = 'Allowed' | 'Restricted' | 'Blocked';
export interface PreviewCreatorImportRequest {
  'operationId': string;
  'revisionToken': string;
  'content': string;
}

export interface PublicReviewChecklistDto {
  'safety': boolean | null;
  'ageFit': boolean | null;
  'education': boolean | null;
  'language': boolean | null;
  'copyright': boolean | null;
  'image': boolean | null;
  'audio': boolean | null;
  'interaction': boolean | null;
  'allPassed': boolean;
}

export interface PublicReviewDecisionResultDto {
  'itemId': number;
  'decision': string;
  'storyId': number;
  'storyVersionId': number;
  'storyPublished': boolean;
  'decidedAt': string;
}

export interface PublicReviewDiscussionDto {
  'id': number;
  'question': string;
  'isMoralLesson': boolean;
}

export interface PublicReviewFlagDto {
  'startOffset': number | null;
  'endOffset': number | null;
  'criterionCode': string | null;
  'evidenceQuote': string | null;
  'contextNote': string | null;
  'flagId': string;
  'kind': string;
  'name': string;
  'reason': string | null;
  'resolved': boolean;
  'resolvedReason': string | null;
}

export interface PublicReviewFlagsResultDto {
  'flags': (PublicReviewFlagDto)[];
  'allFlagsResolved': boolean;
  'versionCleared': boolean;
}

export interface PublicReviewHistoryEntryDto {
  'itemId': number;
  'storyVersionId': number | null;
  'versionNo': number | null;
  'decision': string;
  'decidedByUserId': number | null;
  'decidedByName': string | null;
  'decidedAt': string | null;
  'reason': string | null;
  'feedback': string | null;
}

export interface PublicReviewIllustrationDto {
  /** AiGenerated hoặc nguồn Creator tải lên. */
  'source'?: string;
  'sourceDeclaration'?: string | null;
  'rightsDeclaration'?: string | null;
  'beatOrder': number;
  'visualFocus': string;
  'assetId': number | null;
  'url': string | null;
}

export interface PublicReviewLabelDto {
  'contentCategoryId': number;
  'code': string;
  'displayName': string;
  'source': string;
}

export interface PublicReviewPackageDto {
  hasPublicComparison?: boolean;
  'readingMediaOnly'?: boolean;
  'itemId': number;
  'storyId': number;
  'storyVersionId': number;
  'versionNo': number;
  'isResubmission': boolean;
  'createdByUserId'?: number | null;
  'createdByName'?: string | null;
  'submittedAt'?: string;
  /** Nhãn do Creator đề xuất khi gửi duyệt; Moderator không tự gắn nhãn cho truyện công khai. */
  'proposedLabels': (PublicReviewLabelDto)[];
  'story': PublicReviewStoryDto;
  'version': PublicReviewVersionDto;
  'scenes': (PublicReviewSceneDto)[];
  'vocabulary': (PublicReviewVocabularyDto)[];
  'quizzes': (PublicReviewQuizDto)[];
  /** Tương tác khi nghe của phiên bản đang duyệt. */
  'listeningInteractions'?: (PublicReviewListeningDto)[];
  /** Backend đã bỏ câu hỏi thảo luận (thay bằng listeningInteractions); giữ tuỳ chọn cho dữ liệu cũ. */
  'discussionQuestions'?: (PublicReviewDiscussionDto)[];
  'flags': (PublicReviewFlagDto)[];
  'allFlagsResolved': boolean;
  'progress': PublicReviewProgressDto;
  'checklist': PublicReviewChecklistDto;
  'approveBlockers': (ApproveBlockerDto)[];
  'canApprove': boolean;
  'safetyScan'?: PublicReviewSafetyScanDto | null;
  'previousModeratorName': string | null;
  'reviewHistory': (PublicReviewHistoryEntryDto)[];
  'eventSubmissions'?: (ModerationItemEventSubmissionDto)[];
  /** Mục lỗi đã ghi cho chính mục duyệt này. */
  'findings'?: (ModerationFindingDto)[];
  /** Mục lỗi vòng trước kèm phản hồi của Creator; có thì Duyệt / Yêu cầu sửa / Từ chối phải gửi findingVerdicts đủ từng mục. */
  'previousFindings'?: (ModerationFindingDto)[];
}

export interface PublicReviewSafetyScanDto {
  'status': string;
  'zone': string | null;
  'riskScore': number | null;
  'phase': string | null;
  'provider': string | null;
  'model': string | null;
  'advisoryFindings': (PublicReviewFlagDto)[];
}

export interface PublicReviewListeningOptionDto {
  id: number;
  sortOrder: number;
  text: string;
  feedback: string | null;
  isMatch: boolean;
  /** None, Item, Target, Result, Clue, Node, Card, Fact. */
  role?: string;
  correctOrder: number | null;
  sourceQuote: string | null;
  imageDescription: string | null;
  imageUrl: string | null;
}

export interface PublicReviewListeningDto {
  id: number;
  type: string;
  kind: string | null;
  storySceneId: number | null;
  anchorOffset: number;
  prompt: string | null;
  sourceQuote: string | null;
  characterName: string | null;
  hiddenWord: string | null;
  hint: string | null;
  revealOffset: number | null;
  explanation: string | null;
  matchFeedback: string | null;
  noMatchFeedback: string | null;
  waitFeedback: string | null;
  options: (PublicReviewListeningOptionDto)[];
}

export interface PublicReviewProgressDto {
  'totalScenes': number;
  'missingSceneIds': (number)[];
  'audioHeardCount': number;
  'missingWarningSegmentIds': (number)[];
  'needsAtLeastOneAudio': boolean;
  'requiredViewsComplete': boolean;
}

export interface PublicReviewQuizDto {
  'id': number;
  'type': string;
  'question': string;
  'correctAnswer': string | null;
  'hint'?: string | null;
  'choices': string | null;
}

export interface PublicReviewSceneDto {
  'sceneId': number;
  'sceneIndex': number;
  'sceneText': string;
  'visualDescription': string | null;
  'viewed': boolean;
  'illustrations': (PublicReviewIllustrationDto)[];
  'segments': (PublicReviewSegmentDto)[];
}

export interface PublicReviewSegmentDto {
  'audioSource'?: string;
  'requiresFullAudioReview'?: boolean;
  'sourceDeclaration'?: string | null;
  'rightsDeclaration'?: string | null;
  'segmentId': number;
  'segmentOrder': number;
  'text': string;
  'audioAssetId': number | null;
  'audioUrl': string | null;
  'hasPronunciationWarning': boolean;
  'heard': boolean;
}

export interface PublicReviewStoryDto {
  'title': string | null;
  'description': string | null;
  'genre': string | null;
  'ageBand': string;
  /** Tuổi cụ thể 6–10 đã ghim khi tạo truyện; null thì hiện theo ageBand. */
  'age'?: number | null;
  'readingLevel': number | null;
  'vocabularyLevel': string | null;
  'language': string;
  'moralLesson': string | null;
  'coverImageUrl': string | null;
  'labels': (PublicReviewLabelDto)[];
}

export interface PublicReviewVersionDto {
  'title': string;
  'outlineOpening': string | null;
  'outlineDevelopment': string | null;
  'outlineEnding': string | null;
  'content': string | null;
  'lesson': string | null;
  /** Lời nhắn bé nghe sau khi đọc xong; null khi truyện không có phần này. */
  'lessonMessage'?: string | null;
}

export interface PublicReviewVocabularyDto {
  'id': number;
  'term': string;
  'definition': string;
}

export interface PublicStorySubmissionResultDto {
  'itemId': number;
  'storyId': number;
  'storyVersionId': number;
  'status': string;
  'isResubmission': boolean;
  'previousItemId': number | null;
}

export type FindingChangeStatus = 'Changed' | 'Unchanged' | 'Removed' | 'NotComparable' | 'NotPrepared';

/** Một mục lỗi và trạng thái thay đổi tại đúng vị trí đó giữa hai phiên bản (không có nghĩa là sửa đúng). */
export interface FindingChangeMarkDto {
  'findingId': number;
  'partType': ModerationFindingPartType | string;
  'partId': number | null;
  'sceneIndex': number | null;
  'quote': string | null;
  'key': string | null;
  'severity': 'Minor' | 'Safety';
  'note': string;
  'creatorResponse': FindingCreatorResponse | null;
  'status': FindingChangeStatus;
  'fixedButUnchanged': boolean;
  'before': string | null;
  'after': string | null;
}
export interface SavedStoryVersionDto {
  id: number;
  versionNo: number;
  title: string;
  editType: string;
  createdAt: string;
  isCurrent: boolean;
  content: string | null;
  lesson: string | null;
  /** Backend cũ không trả trường này. */
  lessonMessage?: string | null;
}
export interface PublicVersionComparisonDto {
  'findingMarks': FindingChangeMarkDto[];
  fieldChanges?: TextDiffEntryDto[];
  'against': string;
  'baseVersionId': number;
  'baseVersionNo': number;
  'currentVersionId': number;
  'currentVersionNo': number;
  'isIdentical': boolean;
  'textDiff': (TextDiffEntryDto)[];
  'baseMetrics': PublicVersionMetricsDto;
  'currentMetrics': PublicVersionMetricsDto;
  'changedFields': (string)[];
  /** Bản mới chưa chuẩn bị tranh và giọng đọc nên chưa so sánh theo cảnh. */
  currentScenesNotPrepared?: boolean;
  'sceneChanges': (SceneChangeDto)[];
  'artifactChanges': (ArtifactChangeDto)[];
}

export interface PublicVersionMetricsDto {
  safetyScore?: number | null;
  'wordCount': number;
  'sentenceCount': number;
  'averageSentenceLength': number;
  'readabilityFkgl': number | null;
  'readabilityFre': number | null;
}

export interface QuizItemDto {
  'id': number | null;
  'type': string;
  'question': string;
  'correctAnswer': string | null;
  'choices': (string)[] | null;
}

export interface QuizReviewDto {
  'storyId': number;
  'versionId': number;
  'items': (QuizItemDto)[];
}

export type ReadingMode = 1 | 2;
export type ReadingModeName = 'ListenFirst' | 'ReadFirst';
export interface ReasonRequestDto {
  'reason': string;
}

export interface RefreshTokenRequestDto {
  'refreshToken': string;
}

export interface RegenerateOutlineRequestDto {
  'operationKey': string;
}

export interface RegisterRequestDto {
  'username': string;
  'email': string;
  'fullName': string;
  'password': string;
  'confirmPassword': string;
  'phoneNumber': string | null;
}

export interface RejectDataRequestDto {
  'reason': string;
}

export interface RejectInvitationRequestDto {
  'invitationCode': string;
}

export interface RejectOutlineRequestDto {
  'reason': string;
}

export interface RejectRequestDto {
  'readingMediaOnlyVerified'?: boolean;
  'reason': string;
  'rejectionReasons'?: string[];
  'violatedParts'?: (ViolatedPart)[];
  /** Vị trí lỗi tùy chọn để Creator hiểu lý do; không có vòng phản hồi. */
  'parts'?: (ChangeRequestPartDto)[];
  'targetVersionId'?: number | null;
  'archiveReason'?: ArchivedReasonName | null;
  /** Bắt buộc đủ từng mục khi hồ sơ là lần gửi lại có mục lỗi vòng trước. */
  'findingVerdicts'?: (FindingVerdictDto)[];
}

export interface RenderGuideRequest {
  'values': Record<string, string> | null;
}

export interface RenderGuideResult {
  'catalogVersion': string;
  'guideId': string;
  'text': string;
  'isPlainText': boolean;
}

export interface ReportedDiscussionDto {
  'question': string;
  'isMoralLesson': boolean;
}

export interface ReportedLabelDto {
  'code': string;
  'displayName': string;
}

export interface ReportedQuizDto {
  /** Mã câu đố (partId của mục lỗi quiz). Backend luôn trả; để optional chỉ phòng gói báo cáo cũ. */
  'id'?: number;
  'type': string;
  'question': string;
  'correctAnswer': string | null;
  'choices': string | null;
}

export interface ReportedSceneDto {
  /** Mã cảnh (partId của mục lỗi scene_*). Backend luôn trả; để optional chỉ phòng gói báo cáo cũ không có thì không chỉ được vị trí cảnh. */
  'sceneId'?: number;
  'sceneIndex': number;
  'text': string;
  'imageUrls': (string)[];
  'audioUrls': (string)[];
}

export interface ReportedStoryDto {
  'isPublished'?: boolean;
  'storyId': number;
  'title': string | null;
  'description': string | null;
  'genre': string | null;
  'ageBand': string;
  'readingLevel': number | null;
  'language': string;
  'scope': string;
  'isArchived': boolean;
  /** Creator tác giả; chỉ có ở chi tiết report khi scope = "Creator". */
  'authorUserId': number | null;
  'authorName': string | null;
  'labels': (ReportedLabelDto)[];
}

export interface ReportedVersionDto {
  'versionId': number;
  'versionNo': number;
  'title': string;
  'content': string | null;
  'lesson': string | null;
  'lessonMessage'?: string | null;
}

export interface ReportedVocabularyDto {
  /** Mã từ vựng (partId của mục lỗi vocabulary). Backend luôn trả; để optional chỉ phòng gói báo cáo cũ. */
  'id'?: number;
  'term': string;
  'definition': string;
}

export interface RequestChangesDto {
  'readingMediaOnlyVerified'?: boolean;
  'generalNote': string;
  /** Bắt buộc ≥ 1 phần, trừ khi có mục NotPassed của vòng trước được chuyển sang. */
  'parts': (ChangeRequestPartDto)[];
  /** Backend suy ra từ parts; không cần gửi. */
  'violatedParts'?: (ViolatedPart)[];
  'targetVersionId'?: number | null;
  /** Bắt buộc đủ từng mục khi hồ sơ là lần gửi lại có mục lỗi vòng trước. */
  'findingVerdicts'?: (FindingVerdictDto)[];
}

export interface RequestEmailChangeRequestDto {
  'currentPassword': string;
  'newEmail': string;
}

export interface ResendVerificationEmailRequestDto {
  'email': string;
}

export interface ResetPasswordRequestDto {
  'email': string;
  'resetToken': string;
  'newPassword': string;
  'confirmPassword': string;
}

export interface ResolveFlagRequestDto {
  'flagId': string;
  'reason': string;
}

export interface RestoreCreatorVersionRequest {
  'operationId': string;
  'revisionToken': string;
  'baseVersionId': number | null;
  'sourceVersionId': number;
}

export interface ResumeChildProfileRequestDto {
  'acceptCurrentConsent': boolean;
}

export interface RetryAIStoryInputRequestDto {
  'topic': string;
  'genre': string | null;
  'characterMode': string;
  'characters': (string)[];
  'settingMode': string;
  'setting': string | null;
  'lesson': string;
  'vocabularyLevel': string;
  'language': string | null;
  'targetLength': number;
  'retryKey': string;
}

export interface RetryContentGenerationRequestDto {
  'retryKey': string;
}

export interface RetryOutlineRequestDto {
  'operationKey': string;
}

export interface ReviewPackageDto {
  'assistanceRevisionToken'?: string | null;
  'storyId': number;
  'outputMode': string;
  'storyVersionId': number;
  'storyStatus': string;
  'title': string;
  'content': string;
  'lesson': string;
  'readabilityAlgorithm': string;
  'readabilityFkgl': number | null;
  'readabilityFre': number | null;
  'vocabulary': ArtifactStatusDto;
  'quiz': ArtifactStatusDto;
  'discussion': ArtifactStatusDto;
  'canEdit': boolean;
  'canApprove': boolean;
  'canConfirmContent': boolean;
  'canArchive': boolean;
}

export interface SafetyPolicyCategoryDto {
  'contentCategoryId': number;
  'rule': string;
}

export interface SafetyPolicyDto {
  'id': number;
  'childProfileId': number;
  'maxStoryLength': number;
  'storyLengthTarget'?: number | null;
  'requiredApprovalMode': string;
  'parentalGateEnabled': boolean;
  'consentRecorded': boolean;
  'consentRecordedAt': string | null;
  'consentPolicyVersion': number;
  'consentedByUserId': number | null;
  'safetyScoreThreshold': number | null;
  'readabilityScoreThreshold': number | null;
  'allowInteractiveStories': boolean;
  'childCreationEnabled': boolean;
  'childCreationMode': string;
  'voiceAnswersEnabled': boolean;
  'voiceConsentAt': string | null;
  'voiceConsentRequired': boolean;
  'consentOutdated': boolean;
  'effectiveVoiceAnswersEnabled': boolean;
  'aiIntentUnderstandingEnabled': boolean;
  'effectiveAiIntentUnderstandingEnabled': boolean;
  'aiIntentConsentAt': string | null;
  'storytellingAvailable'?: boolean;
  'storytellingConversationEnabled'?: boolean;
  'storytellingVoiceInputMode'?: string;
  'storytellingBedtimeMode'?: boolean;
  'childStorytellingPlaybackRate'?: number | null;
  'childStorytellingConversationMuted'?: boolean;
  'quizEnabled'?: boolean;
  'notebookEnabled'?: boolean;
  'libraryBrowseEnabled'?: boolean;
  'reflectionEnabled'?: boolean;
  'rewardsEnabled'?: boolean;
  'categories': (SafetyPolicyCategoryDto)[];
}

export interface SaveCreatorContentRequest {
  'operationId': string;
  'revisionToken': string;
  'baseVersionId': number | null;
  'assistanceReferences': (unknown)[] | null;
  'title': string;
  'content': string;
  'sourceDeclaration': string;
  'rightsDeclaration': string;
}

export interface SceneChangeDto {
  'sceneIndex': number;
  'change': string;
  'textChanged': boolean;
  'imageChanged': boolean;
  'audioChanged': boolean;
}

export interface SceneMediaItem {
  text: string;
  audio: NonNullable<import('@/app/types/aiStory').StoryMediaPackage['scenes'][number]['audio']>;
  'sceneId': number;
  'sceneIndex': number;
  'illustrations': (IllustrationBeatMediaItem)[];
}

export interface SePayWebhookPayloadDto {
  'content': string | null;
  'transferAmount': number;
  'referenceCode': string | null;
}

export interface SessionDto {
  'id': number;
  'issuedAt': string;
  'expiresAt': string;
}

export interface SetContentLabelsRequestDto {
  'contentCategoryIds': (number)[];
}

export interface SetLearningProfileRequestDto {
  'readingLevel': number;
  'readingMode': ReadingModeName | null;
  'targetSkillCodes': (string)[];
  'topics': (SetLearningProfileTopicRequestDto)[];
}

export interface SetLearningProfileTopicRequestDto {
  'topic': string;
  'relation': TopicRelationName;
}

export interface SetSafetyPolicyCategoryRequestDto {
  'contentCategoryId': number;
  'rule': PolicyRuleName;
}

export interface SetSafetyPolicyRequestDto {
  'maxStoryLength': number;
  'storyLengthTarget'?: number | null;
  'requiredApprovalMode': ApprovalModeName;
  'parentalGateEnabled': boolean;
  'consentRecorded': boolean;
  'safetyScoreThreshold': number | null;
  'readabilityScoreThreshold': number | null;
  'allowInteractiveStories': boolean;
  'childCreationEnabled': boolean;
  'childCreationMode': ChildCreationModeName;
  'voiceAnswersEnabled': boolean;
  'voiceConsentAccepted': boolean;
  'aiIntentUnderstandingEnabled'?: boolean | null;
  'aiIntentConsentAccepted'?: boolean;
  aiIntentConsentVersion?: number;
  'storytellingConversationEnabled'?: boolean | null;
  'storytellingVoiceInputMode'?: string | null;
  'storytellingBedtimeMode'?: boolean | null;
  'resetChildStorytellingPreferences'?: boolean;
  'quizEnabled'?: boolean | null;
  'notebookEnabled'?: boolean | null;
  'libraryBrowseEnabled'?: boolean | null;
  'reflectionEnabled'?: boolean | null;
  'rewardsEnabled'?: boolean | null;
  'applyAgePreset': boolean | null;
  'categories': (SetSafetyPolicyCategoryRequestDto)[];
}

export interface SetTokenQuotaConfigRequestDto {
  'scope': string;
  'childProfileId': number | null;
  'userId': number | null;
  'quotaLimit': number;
  'periodStart': string;
  'periodEnd': string;
}

export interface StaffActivationRequestDto {
  'email': string;
  'inviteToken': string;
  'newPassword': string;
  'confirmPassword': string;
  'commitmentAccepted': boolean;
}

export interface StartSupervisedChildSessionRequestDto {
  'supervisorRefreshToken': string;
}

export interface Stories_UpdateStoryRequestDto {
  'title': string;
  'description': string | null;
  'content': string | null;
  'coverImageUrl': string | null;
  'genre': string | null;
  'moralLesson': string | null;
  'ageBand': string;
  'language': string;
}

export interface StoryDto {
  'id': number;
  'title': string;
  'description': string | null;
  'content': string | null;
  'coverImageUrl': string | null;
  'genre': string | null;
  'moralLesson': string | null;
  'ageBand': string;
  'targetAge': number | null;
  'language': string;
  'source': string;
  'outputMode': string;
  'status': string;
  'isPublished': boolean;
  'authorUserId': number;
  'authorName': string | null;
  'authorIsPartner'?: boolean;
  'createdAt': string;
  'updatedAt': string | null;
  'publishedAt': string | null;
}

/** Truyện trong thư viện cộng đồng (`GET /Story/community`, `GET /creator/stories/published`), kèm số tổng hợp. */
export interface CommunityLibraryStoryDto extends StoryDto {
  'viewCount': number;
  'favoriteCount': number;
}

/**
 * `GET /Story/community/recommended?childProfileId=`: truyện cộng đồng hợp với mục "Bé thích đọc về" của một bé.
 * `hasInterests = false` nghĩa là bé chưa chọn chủ đề nào (khác với "đã chọn nhưng chưa có truyện khớp").
 */
export interface ChildRecommendedStoriesDto {
  'childProfileId': number;
  'interests': string[];
  'hasInterests': boolean;
  'stories': PagedResult<CommunityLibraryStoryDto>;
}

/** `orderBy` của thư viện cộng đồng; bỏ trống = theo ngày tạo. */
export type CommunityStoryOrderBy = 'views' | 'favorites';

/** `GET /Story/community/showcase`: truyện cộng đồng xem nhiều nhất cho khách chưa đăng nhập; chỉ tên, bìa, tuổi. */
export interface CommunityShowcaseStoryDto {
  'id': number;
  'title': string;
  'coverImageUrl': string | null;
  'ageBand': string;
  'targetAge': number | null;
}

export interface StoryFilterRequestDto {
  'pageIndex': number;
  'pageSize': number;
  'searchTerm': string | null;
  'orderBy': string | null;
  'isDescending': boolean;
  'genre': string | null;
  'ageBand': string | null;
  'targetAge': number | null;
  'status': string | null;
  'isPublished': boolean | null;
  'authorUserId': number | null;
}

export interface StoryMediaPackage extends MediaPackageState {
  isReady: boolean;
  'storyId': number;
  'storyVersionId': number;
  'scenes': (SceneMediaItem)[];
}

export interface StoryReview_UpdateStoryRequestDto {
  'versionId': number;
  'title': string;
  'content': string;
  'lesson': string;
}

export interface StorySafetyWarningDto {
  'category': string;
  'reason': string;
  'kind': string;
  'name': string;
  'startOffset': number | null;
  'endOffset': number | null;
}

export interface StoryReviewDto {
  'storyId': number;
  'outputMode': string;
  'versionId': number;
  'title': string;
  'content': string;
  'lesson': string;
  'readabilityAlgorithm': string;
  'readabilityFkgl': number | null;
  'readabilityFre': number | null;
  'safetyWarnings'?: StorySafetyWarningDto[];
}

export type StoryStatus = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type StoryStatusName = 'Draft' | 'OutlineReview' | 'ContentReview' | 'Approved' | 'MediaProcessing' | 'MediaReview' | 'Ready' | 'Rejected' | 'Archived';
export interface SubmitAIStoryInputRequestDto {
  'generationMode'?: string;
  'quizQuestionCount'?: number | null;
  'topic': string;
  'genre': string | null;
  'characterMode': string;
  'characters': (string)[];
  'settingMode': string;
  'setting': string | null;
  'lesson': string;
  'vocabularyLevel': string;
  'language': string | null;
  'targetLength': number;
  'outputMode': string;
  'childProfileId': number;
  'existingStoryId': number | null;
  'idempotencyKey': string;
}

export interface SubmitCreatorAIStoryInputRequestDto {
  'eventId'?: number | null;
  'sourceStoryId'?: number | null;
  /** Tuổi cụ thể 6–10 nằm trong ageBand; quyết định bộ tương tác của truyện học tập. */
  'age'?: number | null;
  'generationMode'?: string;
  'quizQuestionCount'?: number | null;
  'topic': string;
  'genre': string | null;
  'characterMode': string;
  'characters': (string)[];
  'settingMode': string;
  'setting': string | null;
  'lesson': string;
  'vocabularyLevel': string;
  'language': string | null;
  'targetLength': number;
  'ageBand': string;
  'readingLevel': number;
  'outputMode': string;
  'existingStoryId': number | null;
  'idempotencyKey': string;
}

export interface SubmitPublicStoryRequestDto {
  'storyId': number;
  'storyVersionId': number;
  'contentCategoryIds': (number)[];
}

/** Loại gói (Luồng 2). `CreatorMonthly` là gói tháng của Creator; `CreatorPack` (mua một lần) và `Legacy` chỉ còn trong lịch sử. */
export type PlanType = 'Reading' | 'Creative' | 'AddOn' | 'Legacy' | 'CreatorPack' | 'CreatorMonthly';
/** Mua từ `minQuantity` đơn vị thì giảm `discountPercent` phần trăm. */
export interface QuantityDiscount {
  'minQuantity': number;
  'discountPercent': number;
}
export interface SubscriptionPlanDto {
  'id': number;
  'name': string;
  'planType': PlanType;
  'priceVnd': number;
  /** Lượt tạo truyện AI: Gói Sáng tạo là mỗi chu kỳ, Add-on là cộng thêm. */
  'aiCredits': number;
  'isPurchasable': boolean;
  /** Lý do chưa mua được (ví dụ Add-on khi chưa có gói). */
  'lockedReason': string | null;
  'audience'?: string;
  'submitCredits'?: number;
  'benefits'?: PlanBenefitsInput | null;
  /** Phần cộng thêm của Gói bổ sung; null với gói khác. */
  'addOnBenefits'?: AddOnBenefits | null;
  /** Ngày các phần mua thêm hết hạn cùng chu kỳ; lượt AI và lượt gửi duyệt của phụ huynh theo số ngày riêng bên dưới. Null khi chưa mua được. */
  'addOnExpiresAt'?: string | null;
  /** Số ngày dùng được của lượt AI mua thêm, tính từ lúc thanh toán; null khi hết hạn cùng chu kỳ, bỏ trống khi Backend cũ. */
  'aiCreditsValidDays'?: number | null;
  /** Như trên, cho lượt gửi duyệt mua thêm. */
  'submitCreditsValidDays'?: number | null;
  /** Mua gói tháng này là gì so với gói đang dùng; null với gói mua thêm, bỏ trống khi Backend cũ. */
  'changeType'?: 'New' | 'Renew' | 'Upgrade' | 'Switch' | null;
  /** Số đơn vị tối đa mỗi lần mua, một đơn vị là toàn bộ lượt ghi trên gói; bỏ trống khi Backend cũ (coi như 1). */
  'maxQuantity'?: number;
  /** Bậc giảm giá tăng dần; rỗng là không giảm. */
  'quantityDiscounts'?: QuantityDiscount[];
}

/** `GET /TokenQuota/creator/me` (chỉ role ContentCreator): lượt tạo truyện AI và lượt gửi duyệt. */
export interface CreatorQuotaDto {
  'aiCredits': CreatorCreditBalanceDto;
  'submitCredits': CreatorCreditBalanceDto;
  'monthlyAllowanceResetsAt': string;
  /** Gói tháng đang dùng; null là mức Miễn phí. */
  'plan'?: QuotaPlanDto | null;
  /** Gói đã trả tiền, bắt đầu sau chu kỳ hiện tại. */
  'nextPlan'?: QuotaPlanDto | null;
}

/** Số lượt của một loại, tách theo nguồn. */
export interface CreatorCreditBalanceDto {
  'monthlyAllowance': number;
  'monthlyRemaining': number;
  /** Lượt trong gói tháng, hết hạn cùng chu kỳ. */
  'planRemaining'?: number;
  /** Lượt mua thêm, hết hạn cùng chu kỳ. */
  'addOnRemaining'?: number;
  /** Lượt từ gói mua một lần trước đây, không hết hạn. */
  'purchasedRemaining': number;
  'otherRemaining': number;
  'totalRemaining': number;
}

export interface AdminSubscriptionPlanDto {
  'id': number;
  'name': string;
  'planType': PlanType;
  'priceVnd': number;
  'aiCredits': number;
  'isActive': boolean;
  'benefits'?: PlanBenefitsInput | null;
  /** Phần cộng thêm (chỉ Gói bổ sung); null với gói khác. */
  'addOnBenefits'?: AddOnBenefits | null;
  /** Số đơn vị tối đa mỗi lần mua; bỏ trống khi Backend cũ. */
  'maxQuantity'?: number;
  'quantityDiscounts'?: QuantityDiscount[];
}

export interface UpdateSubscriptionPlanRequestDto {
  'name': string;
  'priceVnd': number;
  'aiCredits': number;
  'isActive': boolean;
  'benefits'?: PlanBenefitsInput;
  /** Phần cộng thêm (chỉ Gói bổ sung); bỏ trống thì Backend giữ nguyên. */
  'addOnBenefits'?: AddOnBenefits;
  /** Hai trường mua nhiều; bỏ trống thì Backend giữ nguyên, danh sách rỗng là xóa hết bậc giảm. */
  'maxQuantity'?: number;
  'quantityDiscounts'?: QuantityDiscount[];
}

export interface QuotaPlanDto {
  'planType': PlanType;
  'planName': string;
  'startAt': string;
  'endAt': string;
}

/** `GET /TokenQuota/me`: gói hiện tại và lượt AI còn lại tách theo nguồn. `plan` null là mức Miễn phí. */
export interface MyQuotaDto {
  'plan': QuotaPlanDto | null;
  /** Chu kỳ đã trả trước (gia hạn sớm / hạ gói), bắt đầu khi chu kỳ hiện tại kết thúc. */
  'nextPlan': QuotaPlanDto | null;
  'trialCredits': number;
  'cycleCredits': number;
  'addOnCredits': number;
  /** Hạn sớm nhất trong các lượt AI mua thêm còn dùng được; bỏ trống khi Backend cũ. */
  'addOnCreditsExpiresAt'?: string | null;
  /** Lượt không hết hạn: còn dư từ gói Personal cũ hoặc Admin cấp. */
  'otherCredits': number;
  'totalRemaining': number;
  'benefits'?: {
    /** Đã gồm phần gói mua thêm cộng vào (`addOnChildProfiles`). */
    'maxChildProfiles'?: number;
    'addOnChildProfiles'?: number;
    'weeklyNewLibraryStories': number | null;
    'libraryLimitRule'?: LibraryLimitRule;
    'newLibraryStoriesPeriod': 'Week' | 'Cycle';
    'newLibraryStoriesPeriodStart': string;
    'newLibraryStoriesResetsAt': string;
    /** Phần Gói bổ sung đã cộng vào hạn mức lượt đọc của chu kỳ này. */
    'addOnLibraryStories'?: number;
  };
  'newLibraryStoriesUsed'?: number;
}

export interface AdjustCreditsRequestDto {
  'userId': number;
  /** Dương là cấp, âm là trừ. */
  'amount': number;
  'reason': string;
}

export interface CreditAdjustmentDto {
  'id': number;
  'userId': number;
  'amount': number;
  'reason': string;
  'adminId': number;
  'adminName': string;
  'createdAt': string;
  'totalRemainingAfter': number | null;
}

export interface ReconciliationExceptionDto {
  'id': number;
  'status': 'Open' | 'Resolved';
  'reason': string;
  'createdAt': string;
  'resolvedAt': string | null;
  'resolvedByName': string | null;
  'transaction': AdminPaymentTransactionDto;
}

export interface SuggestAssistanceRequest {
  'operationId': string;
  'expectedTaskRevision': number;
  'answerStepId': number | null;
}

export interface SupervisionRelationshipDto {
  'id': number;
  'childProfileId': number;
  'supervisorUserId': number;
  'supervisorRole': string;
}

export interface TextDiffEntryDto {
  'type': string;
  'before': string | null;
  'after': string | null;
}

export interface TextSelectionDto {
  'start': number;
  'endExclusive': number;
  'text': string;
}

export interface TokenQuotaConfigDto {
  'id': number;
  'scope': string;
  'childProfileId': number | null;
  'userId': number | null;
  'quotaLimit': number;
  'quotaUsed': number;
  'periodStart': string;
  'periodEnd': string;
}

export interface TokenQuotaStatusDto {
  'isUnlimited': boolean;
  'scope': string | null;
  'quotaLimit': number | null;
  'quotaUsed': number | null;
  'remaining': number | null;
  'periodStart': string | null;
  'periodEnd': string | null;
}

export type TopicRelation = 1 | 2;
export type TopicRelationName = 'FavoriteTopic';
export interface TransferOwnershipRequestDto {
  'targetSupervisorUserId': number;
}

export interface UpdateChildProfileRequestDto {
  'nickname': string;
  'ageBand': AgeBandName;
  'language': string;
  'avatarId': string | null;
  'age': number | null;
}

export interface UpdateContentCategoryRequestDto {
  'displayName': string;
  'isActive': boolean;
  'defaultBlockedAgeBands': (string)[] | null;
}

export interface UpdateDiscussionRequestDto {
  'versionId': number;
  'items': (DiscussionItemDto)[];
}

export interface UpdateProfileRequestDto {
  'fullName': string;
  'avatarUrl': string | null;
}

export interface UpdateQuizRequestDto {
  'versionId': number;
  'items': (QuizItemDto)[];
}

export interface UpdateVocabularyRequestDto {
  'versionId': number;
  'items': (VocabularyItemDto)[];
}

export interface UserProfileDto {
  'id': number;
  'username': string;
  'email': string;
  'fullName': string;
  'phoneNumber': string | null;
  'avatarUrl': string | null;
  'role': string;
  'status': string;
}

export type UserRole = 1 | 2 | 3 | 4;
export type UserRoleName = 'Parent' | 'Moderator' | 'Administrator' | 'ContentCreator';
export interface ValidationCheckDto {
  'name': string;
  'passed': boolean;
  'message': string | null;
}

export interface ValidationResultDto {
  'canApprove': boolean;
  'canConfirmContent': boolean;
  'checks': (ValidationCheckDto)[];
  'issues': (string)[];
}

export interface VerifyEmailRequestDto {
  'email': string;
  'otp': string;
}

export interface VerifyInvitationOtpRequestDto {
  'invitationCode': string;
  'otp': string;
}

export interface VerifyMfaRequestDto {
  'challengeToken': string;
  'code': string;
}

export interface VerifyParentalGateRequestDto {
  'email': string;
  'password': string;
}

export interface VersionMutationResponseDto {
  'storyId': number;
  'storyVersionId': number;
  'storyStatus': string;
  'editType': string;
  'decision': string | null;
}

export interface VocabularyItemDto {
  'id': number | null;
  'term': string;
  'definition': string;
}

export interface VocabularyReviewDto {
  'storyId': number;
  'versionId': number;
  'items': (VocabularyItemDto)[];
}

export interface AddRoadmapStoryRequestDto {
  'storyId': number;
  'childProfileIds': (number)[];
  'position': RoadmapInsertPositionName;
  'stageNumber'?: number | null;
  'expectedDays': number | null;
  'note': string | null;
}

export interface AddRoadmapStoryResultDto {
  'results': (ChildAddResultDto)[];
}

export interface ArchiveRoadmapRequestDto {
  'reason': string;
}

export interface CandidateQueryDto {
  'ageBand': string | null;
  'targetAge'?: number | null;
  'interactionType'?: string | null;
  'readingLevelMin': number | null;
  'readingLevelMax': number | null;
  'contentCategoryId': number | null;
  'pageIndex': number;
  'pageSize': number;
}

export interface CandidateStoryDto {
  'storyId': number;
  'title': string | null;
  'ageBand': string;
  'readingLevel': number | null;
  'labels': (RoadmapCategoryDto)[];
  'publishedAt': string | null;
  'readyInteractionTypes'?: string[];
  /** Link ảnh bìa đã ký; null khi chưa có bìa. */
  'coverImageUrl'?: string | null;
}

export interface CheckRequest {
  'versionId': number;
}

export interface ChildAddResultDto {
  'childProfileId': number;
  'outcome': string;
  'skipCode': string | null;
  'message': string | null;
  'itemId': number | null;
  'warnings': (string)[];
}

export interface ChildRoadmapDto {
  'childProfileId': number;
  'openItems': (ChildRoadmapItemDto)[];
  'currentStage': number | null;
  'waiting': (ChildRoadmapItemDto)[];
  'history': (ChildRoadmapItemDto)[];
  'completedCount': number;
  'totalCount': number;
}

export interface ChildRoadmapItemDto {
  'id': number;
  'storyId': number;
  'title': string | null;
  'position': number;
  'status': string;
  'source': string;
  'skipReason': string | null;
  'note': string | null;
  'expectedDays': number | null;
  'expectedCompletionAt': string | null;
  'openedAt': string | null;
  'completedAt': string | null;
  'addedByUserId': number;
  'isStoryAvailable': boolean;
}

export interface CommunityLibraryQueryDto {
  'pageIndex': number;
  'pageSize': number;
}

export type CopyrightDeclaration = 1 | 2 | 3;
export type CopyrightDeclarationName = 'AiGenerated' | 'OwnWork' | 'FamilyUse';
export interface CreateReviewItemRequestDto {
  'storyId': number;
  'readingRoadmapId': number | null;
  'reason': ContentReportReasonName;
  'description': string | null;
  'attachmentUrl': string | null;
}

export interface CreatorPublicationResult {
  'storyId': number;
  'versionId': number;
  'itemId': number | null;
  'status': string;
  'revisionToken': string;
}

export type ViolatedPart = 'input' | 'content' | 'cover' | 'illustration' | 'audio';
export type ModerationStoryOutcome = 'None' | 'Approved' | 'RequestEditAndResubmit' | 'RemoveAndLock';

export interface CreatorStoryAllowedActionsDto {
  'canCreateRevision'?: boolean;
  'canViewRemovalReason'?: boolean;
  'canEditContent'?: boolean;
  'canEditMedia'?: boolean;
  'canEditCover'?: boolean;
  'canSubmitReview'?: boolean;
  'canResumeAi'?: boolean;
  'canReuseIdea'?: boolean;
  'hasSavedInput'?: boolean;
  'canMoveToTrash'?: boolean;
  'canRestoreFromTrash'?: boolean;
}

export interface CreatorApprovalHistoryItemDto {
  'itemId'?: number | null;
  'versionId': number;
  'versionNo': number;
  'approvedAt': string;
  'decidedByName'?: string | null;
}

export interface CreatorModerationDecisionHistoryItemDto {
  'itemId'?: number | null;
  'decisionType': string;
  'outcome': string;
  'status'?: string | null;
  'archivedReason'?: string | null;
  'reason': string | null;
  'violatedParts'?: (ViolatedPart)[];
  'targetVersionId'?: number | null;
  'targetVersionNo'?: number | null;
  'decidedAt': string;
  'decidedByName'?: string | null;
}

export interface IdeaReuseReviewDto {
  'reviewId': number;
  'storyId': number;
  'storyGenerationRequestId': number;
  'noCopyrightInfringement': boolean;
  'noBlockedSensitiveContent': boolean;
  'isAllowed': boolean;
  'reviewerUserId': number;
  'reviewerName'?: string | null;
  'reviewedAt': string;
  'reason': string;
}

export interface SavedInputReviewDetailDto {
  'storyId': number;
  'title': string;
  'storyLocked': boolean;
  'hasSavedInput': boolean;
  'savedInput'?: {
    'topic': string;
    'lesson': string;
    'genre': string | null;
    'characters': (string)[];
    'setting': string | null;
  } | null;
  'violatedParts'?: (ViolatedPart)[];
  'currentReview'?: IdeaReuseReviewDto | null;
  'history'?: (IdeaReuseReviewDto)[];
}

export interface ReviewSavedInputRequestDto {
  'noCopyrightInfringement': boolean;
  'noBlockedSensitiveContent': boolean;
  'allowReuse': boolean;
  'reason': string;
}

export interface RemovalRecordSummaryDto {
  'storyId': number;
  'title': string;
  'authorUserId': number;
  'authorName'?: string | null;
  'archivedAt'?: string | null;
  'archivedReason'?: string | null;
  'moderationOutcome'?: ModerationStoryOutcome | string;
  'violatedParts'?: (ViolatedPart)[];
  'targetVersionId'?: number | null;
  'targetVersionNo'?: number | null;
  'decisionReason'?: string | null;
  'hasSavedInput': boolean;
  'currentReview'?: IdeaReuseReviewDto | null;
}

export interface CreatorPublicationStatus {
  'revisionDueAt'?: string | null;
  'revisionExpiredUnpublished'?: boolean;
  /** Số mục lỗi của lần yêu cầu sửa mới nhất và số mục Creator đã phản hồi. */
  'findingCount'?: number;
  'answeredFindingCount'?: number;
  'safetyCheck'?: CreatorSafetyCheckDto;
  'storyId': number;
  'versionId': number;
  'isPublished': boolean;
  'reviewStatus': string;
  'openItemId': number | null;
  'openItemType': string | null;
  'openItemStatus': string | null;
  /** true khi Moderator trả về chỉ vì phần thông tin chung (nhãn): Creator chọn lại nhãn và gửi lại ngay trên phiên bản này, không cần sửa truyện hay tạo lại media. */
  'canResubmitLabels'?: boolean;
  /** Được gửi lại cùng phiên bản sau khi rút yêu cầu lúc Pending; không mở quyền sửa content/media. */
  'canResubmitWithdrawn'?: boolean;
  /** Nhãn đang gắn cho truyện. */
  'labels'?: (PublicReviewLabelDto)[];
  /** Bộ nhãn của lần gửi duyệt gần nhất. */
  'lastProposedLabels'?: (PublicReviewLabelDto)[];
  'isArchived'?: boolean;
  'archivedAt'?: string | null;
  'archivedReason'?: string | null;
  'latestDecisionType'?: string | null;
  'latestDecisionStatus'?: string | null;
  'latestDecisionReason'?: string | null;
  'latestDecidedAt'?: string | null;
  'reviewFeedback'?: string | null;
  'moderationOutcome'?: ModerationStoryOutcome | string;
  'violatedParts'?: (ViolatedPart)[];
  'targetVersionId'?: number | null;
  'targetVersionNo'?: number | null;
  'isLocked'?: boolean;
  /** Truyện đang có báo cáo nội dung chờ Moderator xử lý: chưa được yêu cầu gỡ hay tạo bản sửa. */
  'hasOpenContentReport'?: boolean;
  'isTrashed'?: boolean;
  'trashedAt'?: string | null;
  'restoreDeadlineAt'?: string | null;
  'allowedActions'?: CreatorStoryAllowedActionsDto;
  'priorApprovals'?: (CreatorApprovalHistoryItemDto)[];
  'removalHistory'?: (CreatorModerationDecisionHistoryItemDto)[];
}

export type CreatorTrashKind = 'UnsentDraft' | 'RemovedAndLocked';

export interface CreatorTrashedStoryDto {
  'storyId': number;
  'title': string;
  'source': string;
  'status': string;
  'moderationOutcome'?: ModerationStoryOutcome | string;
  'trashKind': CreatorTrashKind | string;
  'trashedAt': string;
  'restoreDeadlineAt': string;
  'coverImageUrl'?: string | null;
  'lastVersionNo': number;
  'archivedReason'?: string | null;
  'violatedParts'?: (ViolatedPart)[];
  'canRestore': boolean;
}

export interface CreatorTrashActionResultDto {
  'storyId': number;
  'trashKind': CreatorTrashKind | string;
  'trashedAt': string;
  'restoreDeadlineAt': string;
}
export interface CreatorSafetyCheckDto {
  required: boolean;
  state: 'NotChecked' | 'Current' | 'Stale' | 'Unavailable';
  zone: 'Safe' | 'GrayZone' | 'HardBlock' | null;
}

export interface CreatorRemovalRequest {
  'reason': string;
}

export interface CreatorRevisionRequest {
  'sourceVersionId': number;
}

export interface GrayZoneCheckFindingDto {
  'kind': string;
  'name': string;
  'criterionCode': string;
  'reason': string;
  'evidenceQuote'?: string | null;
  'contextNote'?: string | null;
  'startOffset'?: number | null;
  'endOffset'?: number | null;
}

export interface GrayZoneContentCheckDto {
  'storyVersionId': number;
  'status': string;
  'waitingForModeration': boolean;
  'riskScore'?: number | null;
  'findings'?: GrayZoneCheckFindingDto[];
}

export interface GrayZoneCriterionScore {
  'code': string;
  'level': number;
}

export interface GrayZoneDecisionRequest {
  'decision': string;
  'reason': string;
  'rowVersion': number;
}

export interface GrayZoneFinding {
  'criterionCode': string;
  'kind': string;
  'name': string;
  'evidenceQuote': string;
  'reason': string;
  'contextNote': string;
}

export interface GrayZoneReviewDto {
  'itemId': number;
  'storyVersionId': number;
  'versionNo': number;
  'title': string;
  'content': string;
  'ageBand': string;
  'readingLevel': number | null;
  'flags': string | null;
  'rowVersion': number;
}

export interface MyRoadmapDoneDto {
  'stage': number;
  'storyId': number;
  'title': string | null;
  'coverImageUrl': string | null;
  'completedAt': string | null;
}

export interface MyRoadmapDto {
  'openStories': (MyRoadmapOpenStoryDto)[];
  'upcoming': (MyRoadmapUpcomingDto)[];
  'done': (MyRoadmapDoneDto)[];
  'completedCount': number;
  'totalCount': number;
  'isFinished': boolean;
}

export interface MyRoadmapOpenStoryDto {
  'stage': number;
  'storyId': number;
  'title': string | null;
  'coverImageUrl': string | null;
  'note': string | null;
  'expectedBy': string | null;
}

export interface MyRoadmapUpcomingDto {
  'order': number;
  'storyId': number;
  'title': string | null;
  'coverImageUrl': string | null;
  'isLocked': boolean;
}

export interface PiiFindingDto {
  'kind': string;
  'location': string;
  'excerpt': string;
}

export interface PublishedContentItemDto {
  'source': string;
  'id': number;
  'title': string;
  'ageBand': string;
  'targetAge'?: number | null;
  'labels': (ReportedLabelDto)[];
  'publishedAt': string | null;
  'storyCount': number | null;
  'needsUpdate': boolean;
  'coverImageUrl': string | null;
  'authorName': string | null;
}

export interface PublishedContentQueryDto {
  'source': PublishedContentSourceName;
  'ageBand': string | null;
  /** Tuổi cụ thể 6–10, chỉ áp dụng cho RoadmapTemplate. */
  'targetAge'?: number | null;
  'contentCategoryId': number | null;
  'publishedFrom': string | null;
  'publishedTo': string | null;
  'pageIndex': number;
  'pageSize': number;
}

export type PublishedContentSource = 1 | 2;
export type PublishedContentSourceName = 'PublicLibrary' | 'RoadmapTemplate';
export interface PublishedRoadmapDto {
  'roadmapId': number;
  'name': string;
  'description': string | null;
  'ageBand': string;
  'targetAge'?: number | null;
  'categories': ReportedLabelDto[];
  'readingLevelMin': number;
  'readingLevelMax': number;
  'defaultDaysPerStory': number;
  'publishedAt': string | null;
  'needsUpdate': boolean;
  'stories': (PublishedRoadmapStoryDto)[];
}

export interface PublishedRoadmapStoryDto {
  'storyId': number;
  'position': number;
  'days': number | null;
  'title': string | null;
  'ageBand': string;
  'isArchived': boolean;
}

export interface PublishedStoryContentDto {
  'story': ReportedStoryDto;
  'version': ReportedVersionDto | null;
  'scenes': (ReportedSceneDto)[];
  'vocabulary': (ReportedVocabularyDto)[];
  'quizzes': (ReportedQuizDto)[];
  'discussionQuestions': (ReportedDiscussionDto)[];
  'listening'?: (ReportedListeningDto)[];
}

export interface RejectRoadmapRequestDto {
  'reason': string;
}

export interface RemovalDecisionRequest {
  'approve': boolean;
  'reason': string;
  'rowVersion': number;
}

export interface ReorderRoadmapRequestDto {
  'stages': (number[])[];
}

export interface RequestRoadmapChangesDto {
  'generalNote': string;
  'parts': (RoadmapChangePartDto)[];
}

export interface RoadmapCategoryDto {
  'id': number;
  'code': string;
  'displayName': string;
}

export interface RoadmapChangePartDto {
  'partType': string;
  'storyId': number | null;
  'action': string | null;
  'note': string;
}

export interface RoadmapCheckDto {
  'code': string;
  'passed': boolean;
  'message': string;
  'relatedRoadmapId': number | null;
  'isWarning'?: boolean;
}

export interface RoadmapChecklistEntryDto {
  'code': string;
  'label': string;
  'passed': boolean;
  'note': string | null;
}

export interface RoadmapChildPlanDto {
  'childProfileId': number;
  'outcome': string;
  'skipCode': string | null;
  'message': string | null;
  'steps': (RoadmapStepPlanDto)[];
  'warnings': (string)[];
}

export interface RoadmapCloneResultDto {
  'roadmapId': number;
  'sourceRoadmapId': number;
  'alreadyExisted': boolean;
}

export interface RoadmapCopyPlanDto {
  'roadmapId': number;
  'roadmapName': string;
  'children': (RoadmapChildPlanDto)[];
}

export interface RoadmapCopyRequestDto {
  'childProfileIds': (number)[];
  'position': RoadmapInsertPositionName;
  'daysPerStory': number | null;
}

export interface RoadmapDetailDto {
  'id': number;
  'name': string;
  'description': string | null;
  'ageBand': string;
  'categories': RoadmapCategoryDto[];
  'readingLevelMin': number;
  'readingLevelMax': number;
  'defaultDaysPerStory': number;
  'targetAge'?: number | null;
  'domain'?: RoadmapDomainDto | null;
  'outcomeGoal'?: string | null;
  'skills'?: RoadmapSkillDto[];
  'status': string;
  'createdByUserId': number;
  'createdByName': string | null;
  'isMine': boolean;
  'submittedAt': string | null;
  'publishedAt': string | null;
  'clonedFromId': number | null;
  'stories': (RoadmapStoryDto)[];
  'checks': (RoadmapCheckDto)[];
  'canSubmit': boolean;
  'lastReview': RoadmapLastReviewDto | null;
  'needsUpdate': boolean;
  'retiredStoryIds': (number)[];
}

export type RoadmapInsertPosition = 1 | 2 | 3;
export type RoadmapInsertPositionName = 'NextUp' | 'End' | 'Stage';
export interface RoadmapItemInputDto {
  'storyId': number;
  'days': number | null;
  'phase'?: string | null;
  'focusInteractionType'?: string | null;
}

export interface RoadmapLastReviewDto {
  'decision': string;
  'reviewerName': string | null;
  'generalNote': string | null;
  'reason': string | null;
  'parts': (RoadmapChangePartDto)[];
  'decidedAt': string | null;
}

export interface RoadmapLibraryDetailDto {
  'id': number;
  'name': string;
  'description': string | null;
  'ageBand': string;
  'categories': RoadmapCategoryDto[];
  'readingLevelMin': number;
  'readingLevelMax': number;
  'defaultDaysPerStory': number;
  'targetAge'?: number | null;
  'domain'?: RoadmapDomainDto | null;
  'skills'?: RoadmapSkillDto[];
  'outcomeGoal'?: string | null;
  'totalDays'?: number;
  'storyCount': number;
  'needsUpdate': boolean;
  'publishedAt': string | null;
  'stories': (RoadmapLibraryStoryDto)[];
}

export interface RoadmapLibraryItemDto {
  'id': number;
  'name': string;
  'description': string | null;
  'ageBand': string;
  'categories': RoadmapCategoryDto[];
  'readingLevelMin': number;
  'readingLevelMax': number;
  'defaultDaysPerStory': number;
  'targetAge'?: number | null;
  'domain'?: RoadmapDomainDto | null;
  'skills'?: RoadmapSkillDto[];
  'outcomeGoal'?: string | null;
  'totalDays'?: number;
  'storyCount': number;
  'needsUpdate': boolean;
  'publishedAt': string | null;
}

export interface RoadmapLibraryQueryDto {
  'ageBand': string | null;
  'readingLevel': number | null;
  'contentCategoryId': number | null;
  'pageIndex': number;
  'pageSize': number;
}

export interface RoadmapLibraryStoryDto {
  'storyId': number;
  'position': number;
  'days': number | null;
  'title': string | null;
  'ageBand': string;
  'readingLevel': number | null;
  'isAvailable': boolean;
  'phase'?: string | null;
  'focusInteractionType'?: string | null;
}

export type RoadmapListGroup = 1 | 2 | 3 | 4 | 5;
export type RoadmapListGroupName = 'Drafts' | 'Pending' | 'Published' | 'Archived' | 'Orphaned';
export interface RoadmapListItemDto {
  'id': number;
  'name': string;
  'ageBand': string;
  'categories': RoadmapCategoryDto[];
  'targetAge'?: number | null;
  'domain'?: RoadmapDomainDto | null;
  'skills'?: RoadmapSkillDto[];
  'storyCount': number;
  'status': string;
  'createdByUserId': number;
  'createdByName': string | null;
  'isMine': boolean;
  'submittedAt': string | null;
  'publishedAt': string | null;
  'openCloneId': number | null;
  'needsUpdate': boolean;
  'retiredStoryCount': number;
}

export interface RoadmapListQueryDto {
  'group': RoadmapListGroupName;
  'pageIndex': number;
  'pageSize': number;
}

export interface RoadmapReviewBlockerDto {
  'code': string;
  'message': string;
  'relatedRoadmapId': number | null;
}

export interface RoadmapReviewDecisionResultDto {
  'itemId': number;
  'decision': string;
  'roadmapId': number;
  'roadmapStatus': string;
  'replacedRoadmapId': number | null;
  'decidedAt': string;
}

export interface RoadmapReviewInfoDto {
  'id': number;
  'name': string;
  'description': string | null;
  'ageBand': string;
  'categories': RoadmapCategoryDto[];
  'readingLevelMin': number;
  'readingLevelMax': number;
  'defaultDaysPerStory': number;
  'targetAge'?: number | null;
  'domain'?: RoadmapDomainDto | null;
  'outcomeGoal'?: string | null;
  'skills'?: RoadmapSkillDto[];
  'createdByUserId': number;
  'createdByName': string | null;
  'submittedAt': string | null;
  'clonedFromId': number | null;
}

export interface RoadmapReviewPackageDto {
  'itemId': number;
  'roadmap': RoadmapReviewInfoDto;
  'stories': (RoadmapStoryDto)[];
  'checks': (RoadmapCheckDto)[];
  'checklist': (RoadmapChecklistEntryDto)[];
  'blockers': (RoadmapReviewBlockerDto)[];
  'canApprove': boolean;
  'claimExpiresAt': string;
}

export interface RoadmapStepPlanDto {
  'storyId': number;
  'title': string | null;
  'position': number;
  'days': number;
  'action': string;
  'skipCode': string | null;
  'message': string | null;
}

export interface RoadmapStoryDto {
  'storyId': number;
  'position': number;
  'days': number | null;
  'title': string | null;
  'ageBand': string;
  'readingLevel': number | null;
  'isEligible': boolean;
  /** Link ảnh bìa đã ký; null khi chưa có bìa. */
  'coverImageUrl'?: string | null;
  'phase'?: string | null;
  'focusInteractionType'?: string | null;
  'focusReady'?: boolean;
}

export interface RoadmapSubmitResultDto {
  'roadmapId': number;
  'status': string;
  'itemId': number | null;
}

export interface RubricCloneRequest {
  'versionNo': string;
  'name': string;
}

export interface RubricCriterion {
  'code': string;
  'name': string;
  'check': string;
  'context': string;
  'levels': Record<string, string>;
  'examples': (RubricExample)[];
}

export interface RubricDefinition {
  'purpose': string;
  'criteria': (RubricCriterion)[];
}

export interface RubricDto {
  'id': number;
  'versionNo': string;
  'name': string;
  'status': string;
  'revision': number;
  'schemaVersion': string;
  'contentHash': string;
  'definition': RubricDefinition;
  'createdByUserId': number;
  'createdAt': string;
  'activatedByUserId': number | null;
  'activatedAt': string | null;
  'retiredAt': string | null;
}

export interface RubricEvaluationRequest {
  'revision': number;
  'phase': string;
  'ageBand': string;
  'language': string;
  'title': string;
  'content': string;
}

export interface RubricExample {
  'text': string;
  'level': number;
  'reason': string;
}

export interface RubricRevisionRequest {
  'revision': number;
}

export interface RubricSnapshot {
  'id': number;
  'version': string;
  'schemaVersion': string;
  'contentHash': string;
  'definition': RubricDefinition;
}

export interface RubricWriteRequest {
  'versionNo': string;
  'name': string;
  'definition': RubricDefinition;
  'revision': number;
}

export interface SaveRoadmapChecklistRequestDto {
  'entries': (RoadmapChecklistEntryDto)[];
}

export interface SaveRoadmapRequestDto {
  'name': string;
  'description': string | null;
  'ageBand': string;
  'categoryIds': number[];
  'readingLevelMin': number;
  'readingLevelMax': number;
  'defaultDaysPerStory': number;
  'targetAge'?: number | null;
  'domain'?: string | null;
  'skillCodes'?: string[];
  'outcomeGoal'?: string | null;
}

export interface RoadmapSkillDto { code: string; name: string; scoringMode: string; interactionTypes: string[] }
export interface RoadmapDomainDto { code: string; name: string; skills: RoadmapSkillDto[] }
export interface RoadmapSkillCatalogDto { age: number; domains: RoadmapDomainDto[] }
export interface ChildSkillVoiceDto { recordings: number; goodWords: number; retryWords: number; skippedWords: number; totalWords: number }
export interface ChildSkillResultDto { code: string; name: string; domain: string; domainName: string; scoringMode: string; label: string; labelText: string; score: number | null; observedScore: number | null; validTurns: number; storyCount: number; participatedCount: number; voice: ChildSkillVoiceDto | null; note: string | null }
export interface ChildSkillProfileDto { childProfileId: number; age: number | null; windowDays: number; skills: ChildSkillResultDto[]; message: string | null }
export interface ChildRoadmapEnrollmentDto { id: number; childProfileId: number; roadmapId: number; roadmapName: string; targetAge: number | null; domain: RoadmapDomainDto | null; skills: RoadmapSkillDto[]; outcomeGoal: string | null; status: string; enrolledAt: string; startedAt: string | null; completedAt: string | null; cancelledAt: string | null; totalCount: number; completedCount: number; skippedCount: number; removedCount: number }
export interface ChildRoadmapEnrollmentDetailDto extends ChildRoadmapEnrollmentDto { stories: { itemId: number; storyId: number; title: string | null; status: string; position: number; phase: string | null; focusInteractionType: string | null; openedAt: string | null; completedAt: string | null }[] }
export interface ChildSkillComparisonDto { status: string; reason: string | null; beforeScore: number | null; afterScore: number | null; beforeTurns: number; afterTurns: number; delta: number | null; smallSample: boolean; note: string | null }
export interface ChildEnrollmentReportDto { enrollment: ChildRoadmapEnrollmentDetailDto; validInteractionCount: number; neededRetryCount: number; skills: { code: string; name: string; scoringMode: string; overallScore: number | null; overallTurns: number; participatedCount: number; voice: ChildSkillVoiceDto | null; comparison: ChildSkillComparisonDto }[] }
export interface RoadmapRecommendationDto { roadmapId: number; name: string; targetAge: number | null; domain: RoadmapDomainDto | null; skills: RoadmapSkillDto[]; outcomeGoal: string | null; storyCount: number; totalDays: number; matchedSkillCodes: string[]; completedBefore: boolean; reason: string | null }
export interface ChildRoadmapRecommendationsDto { childProfileId: number; age: number | null; mode: string; message: string | null; weakSkills: ChildSkillResultDto[]; roadmaps: RoadmapRecommendationDto[] }

export interface SetRoadmapItemsRequestDto {
  'items': (RoadmapItemInputDto)[];
}


/** Creator Manual Phase 5 extension from the current local backend source. */
/** `mediaMode` chỉ dùng cho Creator: 'auto' (mặc định, AI tạo hết) hoặc 'choose' (tự chọn từng phần). */
export interface ConfirmManualContentRequest { versionId: number; revisionToken: string; mediaMode?: 'auto' | 'choose'; narrationMode?: 'standard' | 'directed' }
/** Lệnh chọn media cho một tranh / đoạn (upload hoặc nhờ AI) của Creator. */
export interface CreatorMediaCommand { operationId: string; storyVersionId: number; packageRevision: number; expectedConfirmed: boolean }
export interface CreatorSelectedMedia { assetId: number; storyVersionId: number; packageRevision: number; status: string }
export interface ConfirmManualContentResult { storyId: number; versionId: number; jobId: number; status: string; jobStatus: string; progressUrl: string; packageUrl: string }

/** `GET /BusinessReport/admin/{reportId}` và `/admin` (danh sách): báo cáo đã lưu, có số liệu doanh thu/tài khoản nếu là báo cáo mới; báo cáo cũ thì revenue và accounts là null. */
export interface AdminBusinessReportDto {
  'id': number; 'periodStart': string; 'periodEnd': string; 'storiesGenerated': number; 'storiesApproved': number; 'storiesRejected': number; 'readingSessionsCompleted': number; 'status': string; 'publishedAt': string | null;
  'revenue': RevenueStatisticsDto | null; 'accounts': UserAccountStatisticsDto | null;
  /** Kỳ đã hết nhưng còn chờ chốt thu nhập tác giả; backend cũ chưa trả trường này. */
  'awaitingEarningsClose'?: boolean;
  /** false = tạm tính: kỳ chưa kết thúc hoặc chờ chốt thu nhập tác giả, số liệu tính lại mỗi lần đọc. */
  'isFinalized': boolean; 'finalizedAt': string | null; 'dataAsOf': string;
}
export interface RevenueStatisticsDto {
  'periodStart': string; 'periodEnd': string; 'totalRevenueVnd': number; 'paidTransactionCount': number;
  'transactionsByStatus': TransactionStatusCountsDto; 'revenueByPlan': PlanRevenueDto[]; 'revenueByPlanType': PlanTypeRevenueDto[];
  'buyingParents': number; 'repeatBuyingParents': number; 'manuallyMarkedPaidCount': number; 'manuallyMarkedPaidRevenueVnd': number;
  'creditsGranted': number; 'creditsGrantedBySource': CreditSourceCountDto[]; 'creditsUsed': number;
  'readingFundRate': number; 'creativeFundRate': number; 'creatorFundVnd': number;
}
export interface TransactionStatusCountsDto { 'paid': number; 'pending': number; 'expired': number; 'mismatchAmount': number; }
export interface PlanRevenueDto { 'planId': number; 'planName': string; 'planType': string; 'transactionCount': number; 'revenueVnd': number; }
export interface PlanTypeRevenueDto { 'planType': string; 'transactionCount': number; 'revenueVnd': number; }
export interface CreditSourceCountDto { 'source': string; 'credits': number; }
export interface UserAccountStatisticsDto {
  'periodStart': string; 'periodEnd': string; 'totalParentAccounts': number; 'newAccounts': number; 'activeAccounts': number; 'lockedOrDisabledAccounts': number; 'childProfiles': number;
}
/** `GET /CreatorStatistics/reading`. favorites là số hiện tại, không theo kỳ. completionRate từ 0 đến 1. */
export interface CreatorReadingStatisticsDto {
  'periodStart': string; 'periodEnd': string; 'views': number; 'favorites': number; 'completedReadings': number; 'validReads': number; 'completionRate': number; 'stories': CreatorStoryReadingDto[];
}
export interface CreatorStoryReadingDto { 'storyId': number; 'title': string; 'views': number; 'favorites': number; 'completedReadings': number; 'validReads': number; 'completionRate': number; 'ageBand': string; 'targetAge'?: number | null; 'genre': string | null; 'isPublished': boolean; }
/** `GET /CreatorStatistics/revenue`. */
export interface CreatorRevenueStatisticsDto {
  'periodStart': string; 'periodEnd': string; 'readingFundRate': number; 'creativeFundRate': number; 'addOnFundRate'?: number; 'minimumReadSeconds': number;
  'validReadsPerStoryPerChildPerDay': number;
  'validReadsPerChildPerDay': number;
  'validReadsPerFamilyPerMonth': number;
  'myValidReads': number; 'estimatedEarningsVnd': number;
  'closedEarningsVnd'?: number; 'unclosedEstimatedEarningsVnd'?: number; 'closedThrough'?: string | null;
  'forfeitedValidReads'?: number; 'forfeitedEarningsVnd'?: number;
  'stories': CreatorStoryRevenueDto[];
}

export interface CreatorContentStatisticsDto {
  periodStart: string;
  periodEnd: string;
  draft: number;
  ready: number;
  pendingReview: number;
  published: number;
  submissionsApproved: number;
  submissionsRejected: number;
  submissionsChangesRequested: number;
  submissionsWithdrawn: number;
  remainingAiCredits: number;
  remainingSubmitCredits: number;
  tier: string;
  partnerProgress: PartnerProgressDto;
}

export interface PartnerProgressDto {
  windowStart: string;
  windowEnd: string;
  windowDays?: number;
  isEligible: boolean;
  criteria: PartnerCriterionDto[];
}

export interface PartnerCriterionDto {
  key: string;
  current: number;
  target: number;
  met: boolean;
}

export interface ModerationStatisticsDto {
  periodStart: string;
  periodEnd: string;
  asOfUtc: string;
  pending: number;
  claimed: number;
  overdue: number;
  queueByType: ModerationQueueCountDto[];
  myApproved: number;
  myRejected: number;
  myChangesRequested: number;
  myDecisionsByType: ModerationDecisionCountDto[];
  resubmissionCount: number;
  grayZoneCount: number;
}

export interface ModerationQueueCountDto {
  itemType: string;
  pending: number;
  claimed: number;
  overdue: number;
}

export interface ModerationDecisionCountDto {
  itemType: string;
  approved: number;
  rejected: number;
  changesRequested: number;
}
export interface CreatorStoryRevenueDto { 'storyId': number; 'title': string; 'validReads': number; 'estimatedEarningsVnd': number; 'forfeitedValidReads'?: number; 'forfeitedEarningsVnd'?: number; 'removedForViolationAt'?: string | null; 'archivedReason'?: ArchivedReasonName | null; }



export interface ParentPackageCommand {
  'operationId': string;
  'packageToken': string;
}

export interface ParentPackageConfirmRequest extends ParentPackageCommand {
  'acknowledgeAssessmentWarnings': boolean;
}

export interface ParentPackageAssessmentWarning {
  'source': string;
  'code': string;
  'reason': string;
  'evidence': string[];
  'occurredAtUtc': string;
}

export interface ParentPackageAssessmentAcknowledgement {
  'packageId': number;
  'packageRevision': number;
  'acknowledgedByUserId': number;
  'acknowledgedAtUtc': string;
  'sourceFingerprint': string;
  'contextFingerprint': string;
  'warnings': ParentPackageAssessmentWarning[];
}

export interface ParentPackageCheck {
  'passed': boolean;
  'errors': string[];
  'safetyScore': number | null;
  'safetyRuleVersion'?: string | null;
  'evidence'?: string[] | null;
  'reasonCode'?: string | null;
  'violations'?: string[] | null;
  'metadata'?: unknown | null;
  'backendPassed'?: boolean | null;
  'safetyStatus'?: string | null;
  'grayZoneStatus'?: string | null;
  'warnings'?: ParentPackageAssessmentWarning[] | null;
  'requiresParentAcknowledgement'?: boolean;
  'acknowledgement'?: ParentPackageAssessmentAcknowledgement | null;
}

/** Trạng thái báo cáo nội dung phía Creator (`GET /creator/content-reports`). */
export type CreatorContentReportState = 'UnderReview' | 'Dismissed' | 'ChangesRequested' | 'RemovedAndLocked' | 'Closed';

/** Báo cáo về truyện của Creator; người báo cáo, mô tả và minh chứng luôn ẩn. */
export interface CreatorContentReportDto {
  'revisionDueAt'?: string | null;
  'revisionExpiredUnpublished'?: boolean;
  'isPublished'?: boolean;
  'reportId': number;
  'storyId': number;
  'storyTitle': string | null;
  'versionId': number | null;
  'versionNo': number | null;
  'reason': string;
  'isInternalReview': boolean;
  'state': CreatorContentReportState | string;
  'reportedAt': string;
  'decidedAt': string | null;
  'decisionReason': string | null;
  'violatedParts': string[];
  'archivedReason': string | null;
  'storyLocked': boolean;
  /** Mã lý do gỡ & khóa Moderator đã chọn. */
  'rejectionReasons'?: string[];
  /** Số mục lỗi của quyết định yêu cầu sửa và số mục Creator đã phản hồi (0 khi chưa quyết định). */
  'findingCount'?: number;
  'answeredFindingCount'?: number;
}

export interface FindingImageOptionsDto {
  eligible: boolean;
  blockedReason: string | null;
  attemptsUsed: number;
  attemptsMax: number;
  storyVersionId: number | null;
  packageRevision: number | null;
  confirmed: boolean | null;
  items: { beatId: number; beatOrder: number; visualFocus: string; assetId: number }[];
}

export interface FindingImageRegenerationRequest {
  beatId: number;
  storyVersionId: number;
  packageRevision: number;
  expectedConfirmed: boolean;
  operationId: string;
}

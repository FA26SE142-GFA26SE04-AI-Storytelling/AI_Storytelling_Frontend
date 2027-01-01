import type { StoryOutputMode } from './story';

export type { StoryOutputMode };

export interface AIStoryInputContextDto {
  childProfileId: number;
  childProfileIds?: number[] | null;
  childNickname: string;
  ageBand: string;
  age?: number | null;
  readingLevel: number;
  defaultVocabularyLevel: VocabularyLevel;
  availableVocabularyLevels: VocabularyLevel[];
  defaultLanguage: string;
  availableLanguages: string[];
  /** 'learning' (kèm học liệu) và/hoặc 'reading_media_only' (chỉ để đọc). */
  availableOutputModes?: StoryOutputMode[];
  maximumLength: number;
  recommendedTargetLength?: number;
  requiredApprovalMode: string;
  parentalGateEnabled: boolean;
  safetyScoreThreshold: number | null;
  readabilityScoreThreshold: number | null;
  comprehensionGoal: string | null;
  interests: string[];
  allowedCategoryCodes: string[];
  restrictedCategoryCodes: string[];
  blockedCategoryCodes: string[];
  characterModes: CharacterMode[];
  settingModes: SettingMode[];
}

export type VocabularyLevel = 'level_1' | 'level_2' | 'level_3' | 'level_4' | 'level_5';
export type CharacterMode = 'specified' | 'ai_suggested';
export type SettingMode = 'specified' | 'ai_suggested';

export interface AIStoryCreativeInputDto {
  topic: string;
  genre?: string;
  characterMode: CharacterMode;
  characters: string[];
  settingMode: SettingMode;
  setting?: string;
  lesson: string;
  vocabularyLevel: VocabularyLevel;
  language?: string;
  targetLength: number;
}

/** Cảnh báo sớm khi các ô lấn vai trò của nhau (trùng quy tắc chặn lúc gửi). */
export interface AIStoryInputWarningDto {
  code: 'TOPIC_HAS_DIALOGUE' | 'NOT_ENOUGH_CHARACTERS' | string;
  message: string;
}

export type StoryElementField = 'characters' | 'setting';

/** Gợi ý cho ô Nhân vật/Bối cảnh còn trống; người dùng xem và sửa trước khi gửi. */
export interface SuggestStoryElementsRequestDto {
  topic: string;
  lesson: string;
  genre?: string;
  fields: StoryElementField[];
  existingCharacters: string[];
  outputMode: string;
  /** Phụ huynh. */
  childProfileId?: number;
  childProfileIds?: number[];
  /** Creator. */
  ageBand?: string;
  readingLevel?: number;
}

export interface StoryElementSuggestionDto {
  characters: { name: string; description: string; text: string }[];
  setting: string | null;
}

export interface AIStoryInputWarningsRequestDto {
  topic?: string;
  characterMode?: CharacterMode;
  characters?: string[];
  outputMode?: string;
}

export type GenerationMode = 'standard' | 'quick';

export interface SubmitAIStoryInputRequestDto extends AIStoryCreativeInputDto {
  outputMode: StoryOutputMode;
  generationMode?: GenerationMode;
  quizQuestionCount?: number;
  childProfileId: number;
  childProfileIds?: number[];
  existingStoryId?: number;
  idempotencyKey: string;
}

export type AIStoryInputStatus =
  | 'pending_input'
  | 'checking_input'
  | 'input_accepted'
  | 'input_blocked'
  | 'input_check_failed';

export interface AIStoryInputProgressDto {
  requestId: number;
  storyId: number;
  outputMode?: StoryOutputMode | string;
  inputStatus: AIStoryInputStatus;
  handoffStatus: string;
  handoffJobId: number | null;
  attemptCount: number;
  maxAttempts: number;
  reasonCode: string | null;
  fallbackMessage: string | null;
  canRetry: boolean;
  createdAt: string;
  updatedAt: string | null;
  guardrailCheckedAt: string | null;
  handoffCreatedAt: string | null;
}

export interface RetryAIStoryInputRequestDto extends AIStoryCreativeInputDto {
  retryKey: string;
}

export interface OutlineVersionDto {
  id: number;
  versionNo: number;
  editType: string;
  title: string;
  opening: string;
  development: string;
  ending: string;
  /** Bài học định hướng, duyệt cùng dàn ý; null với dàn ý viết trước khi có phần này, backend cũ không trả. */
  lesson?: string | null;
  isCurrent: boolean;
  editorUserId: number | null;
  outlineApprovedByUserId: number | null;
  outlineApprovedAt: string | null;
  createdAt: string;
}
/** Nguồn của lỗi AI gần nhất: hệ thống, yêu cầu của người dùng, hoặc chưa xác định. */
export type ErrorSource = 'system' | 'user' | 'unknown';
/** Ngân sách AI của lượt đang giữ cho truyện. Không hiện số token cho phụ huynh và nhà sáng tạo. */
export interface StoryAiBudgetDto {
  /** false: truyện không còn giữ lượt nào có ngân sách (đã viết xong, đã trừ, hoặc truyện cũ). */
  hasBudget: boolean;
  budgetTokens: number;
  usedTokens: number;
  usedPercent: number;
  exhausted: boolean;
  /** Đã hết ngân sách và tài khoản cũng hết lượt: phải mua thêm. Backend cũ chưa trả trường này. */
  outOfCredits?: boolean;
  /** Bỏ truyện ngay bây giờ thì có được trả lượt còn dùng được không. */
  refundOnAbandon: boolean;
  /** Hạn dùng (UTC) của lượt sau khi trả; null khi không hết hạn hoặc không được trả. Backend cũ chưa trả trường này. */
  refundUsableUntil?: string | null;
  /** Tạm khoá thử lại tới thời điểm này (UTC); null khi không khoá. */
  retryAvailableAt?: string | null;
}
export interface OutlineProgressDto {
  familyChildProfileIds?: number[] | null;
  storyId: number;
  /** Bé của truyện; null với truyện của Creator. Backend cũ chưa trả trường này. */
  childProfileId?: number | null;
  storyStatus: string;
  currentVersion: OutlineVersionDto | null;
  /** Phần của bản hiện tại đã được AI soát khi viết lại: request, topic, characters, lesson, title; null khi chưa soát hoặc không còn đúng. */
  checkedParts?: string[] | null;
  activeOperation: string | null;
  activeJobStatus: string | null;
  lastErrorCode: string | null;
  /** Lỗi do ai; backend cũ chưa trả trường này. */
  lastErrorSource?: ErrorSource | null;
  /** Số lần sinh lại dàn ý đã dùng / giới hạn của truyện (Admin cấu hình); backend cũ không trả. */
  regeneration?: RegenerationCounter | null;
  /** Số lần nhờ AI sửa từng phần dàn ý, tách riêng với viết lại; backend cũ không trả. */
  sectionEdit?: RegenerationCounter | null;
  /** Nhân vật/bối cảnh đang dùng để viết truyện; backend cũ không trả. */
  storyElements?: StoryElementsDto | null;
}
/** Ô Nhân vật/Bối cảnh sửa được ở bước dàn ý. */
export interface StoryElementsDto {
  /** Ý tưởng và bài học đã nhập ở bước ý tưởng, chỉ để đối chiếu; máy chủ cũ không trả. */
  topic?: string | null;
  lesson?: string | null;
  characters: string[];
  setting: string | null;
  edited: boolean;
  /** Dàn ý hiện tại viết trước lần sửa gần nhất: phải viết lại hoặc sửa dàn ý rồi mới duyệt. */
  needsOutlineRefresh: boolean;
  /** 2 với truyện học tập (cần lời thoại), 0 với truyện chỉ đọc/nghe. */
  minimumCharacters: number;
}
export interface UpdateStoryElementsRequestDto { versionNo: number; characters: string[]; setting: string | null }
/** Số lần sinh lại miễn phí trong một truyện: đã dùng, giới hạn, còn lại. */
export interface RegenerationCounter { used: number; limit: number; remaining: number }
/** lesson: bỏ trống trường thì giữ bài học đang có. */
export interface EditOutlineRequestDto { title: string; opening: string; development: string; ending: string; lesson?: string }
/** instruction: điều người dùng muốn đổi; bỏ trống thì AI viết một dàn ý khác. keepTitle: giữ đúng tên truyện, tình tiết mới phải hợp với tên. */
export interface RegenerateOutlineRequestDto { operationKey: string; instruction?: string; keepTitle?: boolean }
export type OutlineSection = 'opening' | 'development' | 'ending';
/** Gửi cả dàn ý đang hiện trên màn hình (kể cả chưa lưu) để AI sửa đúng chữ người dùng đang thấy. */
export interface EditOutlineSectionRequestDto extends EditOutlineRequestDto { operationKey: string; section: OutlineSection; instruction: string }
/** Đề xuất của AI cho một phần; chưa lưu vào truyện. */
export interface OutlineSectionProposalDto { section: OutlineSection; text: string; explanation: string; notes: string[]; usage: RegenerationCounter }
export interface RetryOutlineRequestDto { operationKey: string }
export interface ApproveOutlineRequestDto { approvalKey: string }
export interface RejectOutlineRequestDto { reason: string }

export interface ContentQualityFailureDto {
  refinementAttempts: number;
  safetyScore: number | null;
  failedGates: { gate: string; reasonCode: string; violations: string[] }[];
}
export interface ContentGenerationProgressDto {
  waitingForModeration?: boolean;
  storyId: number;
  outputMode?: StoryOutputMode | string;
  storyStatus: string;
  currentStep: string;
  content: string;
  vocabulary: string;
  quiz: string;
  isComplete: boolean;
  lastErrorCode: string | null;
  /** Lỗi do ai; backend cũ chưa trả trường này. */
  lastErrorSource?: ErrorSource | null;
  qualityFailure: ContentQualityFailureDto | null;
  stableStoryVersionId: number | null;
}
export interface StorySafetyWarningDto {
  category: string;
  reason: string;
  kind: string;
  name: string;
  startOffset?: number | null;
  endOffset?: number | null;
}
export interface StoryReviewDto {
  storyId: number;
  outputMode?: StoryOutputMode | string;
  versionId: number;
  title: string;
  /** Mô tả ngắn hiện ở thư viện; backend cũ không trả trường này. */
  description?: string | null;
  content: string;
  lesson: string;
  /** Lời nhắn bé nghe sau khi đọc xong; null khi truyện không có phần này, chuỗi rỗng khi còn thiếu. */
  lessonMessage?: string | null;
  readabilityAlgorithm: string;
  readabilityFkgl: number | null;
  readabilityFre: number | null;
  safetyWarnings?: StorySafetyWarningDto[];
}
/**
 * needsReview: chỉ đọc, đoạn truyện liên quan đã bị sửa nên người duyệt phải xem lại mục này trước khi duyệt.
 * reviewed: gửi khi lưu, người duyệt xác nhận mục đó vẫn đúng.
 */
export interface VocabularyItemDto { id?: number | null; term: string; definition: string; sourceQuote?: string | null; example?: string | null; sourceStart?: number | null; sourceEnd?: number | null; needsReview?: boolean; reviewed?: boolean }
/** hint: gợi ý bé thấy sau khi trả lời chưa khớp; bé chỉ thấy khi người lớn đã duyệt truyện. */
export interface QuizQuestionDto { id?: number | null; type: string; question: string; correctAnswer?: string | null; hint?: string | null; choices?: string[] | null; /** Đoạn truyện làm căn cứ. */ sourceQuote?: string | null; needsReview?: boolean; reviewed?: boolean }
/** regeneration: số lần sinh lại bằng AI của truyện; backend cũ và bản xem trước công khai không có. */
export interface VocabularyReviewDto { storyId: number; versionId: number; items: VocabularyItemDto[]; regeneration?: RegenerationCounter | null }
/** Nghĩa tham khảo cho một từ; dictionaryAvailable là false khi từ điển đang không trả lời. */
export interface VocabularySuggestionsDto { dictionaryAvailable: boolean; dictionary: string[]; dictionaryUrl?: string | null; stories: { definition: string; storyTitle: string }[] }
export interface QuizReviewDto { storyId: number; versionId: number; items: QuizQuestionDto[]; regeneration?: RegenerationCounter | null }
export interface CommunityLearningPreviewDto { storyId: number; versionId: number; listening: ListeningReviewDto | null; quiz: QuizReviewDto | null }
export interface ConfirmStoryPackageResponseDto { storyId: number; versionId: number; status: string; confirmedAt: string }
export interface ArtifactStatusDto { state: string; itemCount: number }
export interface ReviewPackageDto {
  assistanceRevisionToken?: string | null;
  storyId: number;
  /** 'reading_media_only': truyện chỉ để đọc, không có từ vựng / câu đố. */
  outputMode?: StoryOutputMode | string;
  storyVersionId: number;
  storyStatus: string;
  title: string;
  content: string;
  lesson: string;
  readabilityAlgorithm: string;
  readabilityFkgl: number | null;
  readabilityFre: number | null;
  vocabulary: ArtifactStatusDto;
  quiz: ArtifactStatusDto;
  listening: ArtifactStatusDto;
  canEdit: boolean;
  canApprove: boolean;
  canConfirmContent?: boolean;
  canArchive: boolean;
}
export interface ValidationResultDto {
  canApprove: boolean;
  canConfirmContent?: boolean;
  checks: { name: string; passed: boolean; message?: string | null }[];
  issues: string[];
}
export interface AIProposalDto {
  proposalId: string;
  requestedByUserId: number;
  storyId: number;
  storyVersionId: number;
  artifactType: string;
  operationType: string;
  originalContent: unknown;
  suggestedContent: unknown;
  status: string;
  createdAt: string;
  expiresAt: string;
}
export interface PartialEditRequestDto {
  versionId: number;
  selection: { start: number; endExclusive: number; text: string };
  instruction: string;
}
export interface UpdateStoryReviewRequestDto { versionId: number; title: string; description?: string; content: string; lesson: string; lessonMessage?: string; assistanceReferences?: import('./backendContracts').AssistanceReference[] }
export interface UpdateVocabularyRequestDto { versionId: number; items: VocabularyItemDto[] }
export interface UpdateQuizRequestDto { versionId: number; items: QuizQuestionDto[] }
export interface GenerateArtifactsRequestDto {
  storyVersionId?: number;
  includeVocabulary?: boolean;
  includeQuiz?: boolean;
  includeListening?: boolean;
  /** Mỗi request chỉ tạo một loại tương tác nghe còn thiếu hoặc lỗi; gọi lại tới khi listeningRemaining = 0. */
  missingListeningOnly?: boolean;
  /** Loại bỏ qua trong lần này. Có gửi (kể cả rỗng) thì loại AI làm không đạt được trả ở listeningFailed thay vì lỗi 409. */
  skipListening?: ListeningTypeRef[];
}
export interface ListeningTypeRef { type: string; targetAge: number }
export interface ArtifactGenerationResultDto {
  storyId: number; storyVersionId: number; vocabularyCount: number; quizCount: number; listeningCount: number; success: boolean; message: string;
  /** Số loại tương tác nghe còn phải tạo; backend cũ không trả. */
  listeningRemaining?: number | null;
  /** Loại AI chưa làm đạt trong request này; chỉ có khi gửi skipListening. */
  listeningFailed?: (ListeningTypeRef & { message: string }) | null;
}
export interface ApproveResponseDto { success: boolean; storyId: number; status: string; approvedAt: string }
export interface ArchiveRequestDto { reason?: string }
export interface ArchiveResponseDto { success: boolean; storyId: number; status: string }
export interface MediaPackageState {
  packageRevision: number;
  isGenerated: boolean;
  isAwaitingConfirmation: boolean;
  isConfirmed: boolean;
  confirmedByUserId: number | null;
  confirmedAt: string | null;
}
export type NarrationMode = 'standard' | 'directed';
export interface ConfirmMediaPackageRequest { storyVersionId: number; packageRevision: number }
export interface RegenerateMediaRequest extends ConfirmMediaPackageRequest { expectedConfirmed: boolean; operationId: string; narrationPreview?: boolean }
export interface KeepCurrentMediaRequest extends ConfirmMediaPackageRequest { operationId: string }
export interface MediaBranchProgress {
  status: string;
  requiredCount: number;
  readyCount: number;
  errorCode: string | null;
  nextRetryAt: string | null;
  queuedCount: number;
  runningCount: number;
  failedCount: number;
  /** Số ảnh đang chờ vì dịch vụ AI quá tải, chờ từ lúc nào và lúc nào hệ thống thôi tự thử. Backend cũ không trả. */
  waitingCount?: number;
  waitingSince?: string | null;
  stopsWaitingAt?: string | null;
}
export interface MediaProgressDto extends MediaPackageState {
  /** Số ảnh / số lần audio đã sinh lại và giới hạn của truyện; backend cũ không trả. */
  imageRegeneration?: RegenerationCounter | null;
  audioRegeneration?: RegenerationCounter | null;
  images?: MediaBranchProgress;
  audio?: MediaBranchProgress;
  mediaMode?: string;
  narrationMode?: NarrationMode;
  isAwaitingSelection?: boolean;
  storytellingAvailable?: boolean;
  issues?: MediaGenerationIssue[];
  /** Tranh / giọng đọc của tương tác lúc nghe đã dừng vì lỗi; không thuộc tranh của cảnh nào. Backend cũ không trả. */
  /** Số ảnh / âm thanh của tương tác lúc nghe mà gói media phải chờ. Backend cũ không trả. */
  listening?: { requiredImages: number; readyImages: number; requiredAudio: number; readyAudio: number };
  listeningIssues?: { interactionId: number; assetId: number; errorCode: string; message: string; canSkip?: boolean }[];
  /** Tuổi còn thiếu bộ tương tác nghe riêng; gói media không thể hoàn tất cho tới khi có đủ. Backend cũ không trả. */
  missingListeningAges?: number[];
  storyId: number;
  approvedStoryVersionId: number | null;
  storyStatus: string;
  jobStatus: string;
  sceneCount: number;
  readyIllustrations: number;
  readyAudio: number;
  isReady: boolean;
  errorCode: string | null;
  requiredIllustrations: number;
  missingIllustrationBeatIds: number[] | null;
  missingAudioSegmentIds: number[] | null;
  manualReviewAssetIds: number[] | null;
  scenesWithoutValidBeats: number[] | null;
}
/** `GET /stories/{id}/media/listening`: ảnh và âm thanh tương tác lúc nghe để người tạo xem, nghe thử. */
export interface ListeningMediaPreview {
  storyId: number;
  storyVersionId: number;
  items: ListeningMediaItem[];
}
export interface ListeningMediaItem {
  interactionId: number;
  type: string;
  targetAge: number | null;
  sceneIndex: number | null;
  prompt: string | null;
  images: { optionId: number; text: string; status: string; url: string | null }[];
  /** `text`: câu được đọc trong đoạn âm thanh. */
  audio: { optionId: number | null; partKey: string; text: string; status: string; url: string | null }[];
}
export interface MediaGenerationIssue {
  sceneId: number; sceneIndex: number; assetId: number; type: string;
  targetId: number; itemNumber: number; status: string; errorCode: string;
  attemptCount: number; nextRetryAt: string | null;
}
export interface StoryMediaPackage extends MediaPackageState {
  canPrepareStorytelling?: boolean;
  /** Creator thủ công: 'auto' (AI tạo hết) hoặc 'choose' (tự chọn từng tranh / đoạn). */
  mediaMode?: string;
  narrationMode?: NarrationMode;
  /** Còn tranh / đoạn chưa chọn nguồn (chế độ choose). */
  isAwaitingSelection?: boolean;
  replacements?: {candidateAssetId:number; previousAssetId:number; type:string; targetId:number; status:string}[];
  isReady: boolean;
  storyId: number;
  storyVersionId: number;
  scenes: {
    sceneId: number;
    sceneIndex: number;
    text?: string;
    /** `source`: Unspecified (chưa chọn), UserUpload, AiGenerated. */
    audio?: {
      segmentId: number; segmentOrder: number; text: string; assetId: number | null; status: string;
      url: string | null; wordTimings: string | null; source?: string;
      canPreviewNarration?: boolean; isNarrationPreview?: boolean; narrationDirectionSource?: 'ai' | 'rule' | null;
    }[];
    illustrations: {
      beatId: number; beatOrder: number; startOffset: number; endOffset: number;
      visualFocus: string; assetId: number | null; status: string; url: string | null; source?: string;
    }[];
  }[];
}

export type StorytellingFactCategory = 'Character' | 'Event' | 'Cause' | 'Effect' | 'Lesson';

export interface StorytellingEvidenceSegmentDto {
  segmentId: number;
  sceneId: number;
  sceneIndex: number;
  segmentOrder: number;
  text: string;
}

export interface StorytellingFactDto {
  factId: string;
  category: StorytellingFactCategory | string;
  title: string;
  statement: string;
  keywords: string[];
  evidenceSegmentIds: number[];
  sourceMatches: boolean;
  isApproved: boolean;
  approvedByUserId: number | null;
  approvedAt: string | null;
  origin: string;
}

export interface UpsertStorytellingFactRequest {
  category: StorytellingFactCategory | string;
  title: string;
  statement: string;
  keywords?: string[];
  evidenceSegmentIds: number[];
}

/** Giọng đọc thử một phần của bản thảo (POST /media/draft-narration). Link hết hạn sau 1 giờ. */
export interface DraftNarrationDto { storyVersionId: number; partIndex: number; audioUrl: string; /** JSON [{ word, start, end }] tính bằng giây; null khi chưa có mốc. */ wordTimings?: string | null }

export interface StorytellingPackageDto {
  storyVersionId: number;
  packageRevision: number;
  isConfirmed: boolean;
  canConfirm: boolean;
  /** Bé vẫn dùng bản đã xác nhận trước trong lúc gói này đang được bổ sung. */
  hasLiveVersion?: boolean;
  items: {
    itemId: string;
    sceneId: number;
    sceneIndex: number;
    /** st:invite, st:recap, st:explain, st:qa1.., st:char1.., st:agree/decline/afraid/fallback */
    partKey: string;
    kind: string;
    text: string;
    triggerRatio: number | null;
    timeoutMs: number | null;
    audioStatus: string;
    audioUrl: string | null;
    sourceMatches: boolean;
    /** Các cách bé có thể hỏi (hỏi–đáp) hoặc tên + tên gọi khác (nhân vật). */
    matchPhrases?: string[] | null;
    /** "ai" = do AI soạn, "template" = câu mẫu, "manual" = người tạo tự viết. */
    origin?: string | null;
  }[];
  facts?: StorytellingFactDto[] | null;
  segments?: StorytellingEvidenceSegmentDto[] | null;
}
export interface AddStorytellingQuestionRequest { sceneId: number; phrases: string[]; answer: string }
export interface StorytellingUnansweredDto { sceneId: number; sceneIndex: number; questionKind: string; count: number }
export type ReviewArtifact = 'story' | 'vocabulary' | 'quiz';
export interface CreateProposalResponseDto { proposalId: string; message: string }
export interface ApplyDiscardResponseDto { success: boolean; message: string }


/** Tương tác khi nghe (GET /review/listening). `required` = false thì truyện không có tương tác nào. */
export type ListeningType = 'Checkpoint' | 'RolePlay' | 'FillBlank' | 'EventOrdering' | 'PicturePrediction' | 'ReadAloud'
  | 'CharacterLetter' | 'WhoSaidIt' | 'PictureSearch' | 'TrueFalse' | 'FollowAction' | 'SentenceBuilder' | 'AlternateReading'
  | 'InferenceQuestion' | 'CauseEffect' | 'SceneTitle' | 'ThoughtBubble' | 'CharacterTrial' | 'FindWrongDetail'
  | 'RelationshipMap' | 'StoryEditor' | 'WhatIf'
  | 'LogicPuzzle' | 'CompareTable' | 'ProblemPlan' | 'ConsequenceChain' | 'ParallelTracks';
/** Tên tiếng Việt của từng loại tương tác lúc nghe; mọi màn (duyệt, kiểm duyệt, yêu cầu sửa) dùng chung. */
export const LISTENING_TYPE_LABELS: Record<string, string> = {
  Checkpoint: 'Điểm dừng hỏi bé', RolePlay: 'Nhập vai', FillBlank: 'Điền từ còn thiếu',
  EventOrdering: 'Sắp xếp thẻ tranh', PicturePrediction: 'Đoán tiếp bằng tranh', ReadAloud: 'Đọc to',
  CharacterLetter: 'Chữ cái trong tên nhân vật', WhoSaidIt: 'Ai đã nói câu này',
  PictureSearch: 'Tìm chi tiết trong tranh', TrueFalse: 'Phân biệt đúng sai', FollowAction: 'Làm theo lời kể',
  SentenceBuilder: 'Ghép từ thành câu', AlternateReading: 'Đọc luân phiên', InferenceQuestion: 'Suy luận từ chi tiết',
  CauseEffect: 'Nối nguyên nhân và kết quả', SceneTitle: 'Đặt tên cho cảnh', ThoughtBubble: 'Bong bóng suy nghĩ',
  CharacterTrial: 'Phiên tòa nhân vật', FindWrongDetail: 'Tìm chi tiết vô lý', RelationshipMap: 'Sơ đồ quan hệ nhân vật',
  StoryEditor: 'Biên tập viên nhí', WhatIf: 'Nếu… thì…',
  LogicPuzzle: 'Câu đố logic', CompareTable: 'Bảng so sánh giống và khác', ProblemPlan: 'Lập kế hoạch giải quyết vấn đề',
  ConsequenceChain: 'Khám phá chuỗi hệ quả', ParallelTracks: 'Ghép các tuyến truyện',
};
/** Backend trả role của lựa chọn là số (0–7) ở GET review, là tên ở đề xuất AI. */
export type ListeningOptionRole = 'None' | 'Item' | 'Target' | 'Clue' | 'Node' | 'Card' | 'Fact' | 'Result';
const OPTION_ROLES: ListeningOptionRole[] = ['None', 'Item', 'Target', 'Clue', 'Node', 'Card', 'Fact', 'Result'];
export const listeningOptionRole = (role: ListeningOptionRole | number | null | undefined): ListeningOptionRole =>
  typeof role === 'number' ? OPTION_ROLES[role] ?? 'None' : role ?? 'None';

/** Tên của câu dẫn (`prompt`) theo loại tương tác; loại không có ở đây là câu hỏi. */
const LISTENING_PROMPT_LABELS: Record<string, string> = {
  FollowAction: 'Yêu cầu cho bé', PictureSearch: 'Yêu cầu cho bé', CharacterTrial: 'Tình huống', ThoughtBubble: 'Tình huống', ProblemPlan: 'Vấn đề',
  FindWrongDetail: 'Đoạn kể lại (có một chi tiết sai)',
};
export const listeningPromptLabel = (type: string): string => LISTENING_PROMPT_LABELS[type] ?? 'Câu hỏi';
/** Loại mà `isMatch` không có nghĩa "đáp án đúng": [khi true, khi false]. */
const MATCH_LABELS: Record<string, [string, string]> = {
  TrueFalse: ['Câu đúng', 'Câu sai'], StoryEditor: ['Ý chính', 'Chi tiết phụ'], ProblemPlan: ['Việc khả thi', 'Việc không khả thi'],
  ConsequenceChain: ['Thẻ thuộc chuỗi', 'Thẻ gây nhiễu'],
};
const ROLE_LABELS: Partial<Record<ListeningOptionRole, string>> = {
  Target: 'Nơi cần đặt vào', Result: 'Cảnh sau khi đặt đúng', Clue: 'Manh mối', Node: 'Nhân vật', Card: 'Thẻ', Fact: 'Dữ kiện',
};
/** Loại không có đáp án đúng / sai trong từng lựa chọn. */
const PLAIN_LABELS: Record<string, string> = {
  EventOrdering: 'Sự kiện', SentenceBuilder: 'Thẻ từ', AlternateReading: 'Lượt đọc', FillBlank: 'Đáp án chấp nhận',
  CharacterTrial: 'Lý do', WhatIf: 'Kết quả có thể xảy ra',
};
/**
 * Vai trò của từng lựa chọn (cùng thứ tự với `options`), dùng chung cho form sửa tay, mục cần sửa, gợi ý AI và màn kiểm duyệt.
 * Vai trò lặp lại thì đánh số: theo thứ tự đúng nếu có, không thì theo thứ tự hiện. Thiếu `role` thì không đoán vai trò.
 */
export function listeningOptionLabels(type: string, options: readonly {
  isMatch: boolean; role?: ListeningOptionRole | string | number | null; correctOrder?: number | null;
}[]): string[] {
  const graded = options.some(o => o.isMatch);
  const names = options.map(o => {
    if (MATCH_LABELS[type]) return MATCH_LABELS[type][o.isMatch ? 0 : 1];
    if (PLAIN_LABELS[type]) return PLAIN_LABELS[type];
    if (o.role == null) return o.isMatch ? 'Đáp án đúng' : 'Lựa chọn';
    const role = listeningOptionRole(o.role as ListeningOptionRole | number);
    if (type === 'CauseEffect') return role === 'Target' ? 'Nguyên nhân' : 'Kết quả';
    return ROLE_LABELS[role] ?? (!graded ? 'Lựa chọn' : o.isMatch ? 'Đáp án đúng' : 'Lựa chọn sai');
  });
  return names.map((name, i) => {
    const same = options.filter((_, k) => names[k] === name);
    if (same.length < 2) return name;
    const orders = new Set(same.map(o => o.correctOrder ?? null));
    const ordered = !orders.has(null) && orders.size === same.length;
    return `${name} ${ordered ? options[i].correctOrder : names.slice(0, i + 1).filter(n => n === name).length}`;
  });
}
export interface ListeningOptionDto {
  id: number; sortOrder: number; text: string; feedback: string | null; isMatch: boolean;
  correctOrder: number | null; blockId: string | null; sourceQuote: string | null; imageDescription: string | null;
  counterpoint?: string | null; role?: ListeningOptionRole | number; speaker?: string | null; emotion?: string | null;
}
export interface ListeningHotspotDto { assetId: number; x: number; y: number; w: number; h: number }
/** Bản đồ quan hệ: from/to là vị trí nhân vật (thẻ Node), accepted là vị trí thẻ quan hệ (Card) được chấp nhận. */
export interface ListeningRelationDto { from: number; to: number; accepted: number[]; evidence: string; explanation: string }
export interface ListeningInteractionDto {
  sceneIndex?: number | null;
  id: number; type: ListeningType | string; anchorBlockId: string; anchorOffset: number; kind: string | null;
  prompt: string | null; sourceQuote: string | null; characterName: string | null; hiddenWord: string | null; hint: string | null;
  revealBlockId: string | null; explanation: string | null; matchFeedback: string | null; noMatchFeedback: string | null;
  waitFeedback: string | null; isStale: boolean; options: ListeningOptionDto[];
  targetAge?: number | null; blankIndex?: number | null; targetLabel?: string | null;
  hotspot?: ListeningHotspotDto | null; hasValidHotspot?: boolean;
  /** Bố cục riêng của loại LogicPuzzle/ParallelTracks (JSON); null với loại khác. */
  layout?: unknown;
  /** Ghép từ thành câu: mỗi thứ tự là danh sách correctOrder (từ 1) của các thẻ. */
  acceptedOrders?: number[][] | null; relations?: ListeningRelationDto[] | null;
}
export interface ListeningIssueDto { code: string; type: string | null; itemIndex: number | null; field: string | null; /** Lý do bằng tiếng Việt. */ message?: string | null }
/** Số lần sinh lại của một loại tương tác nghe ở một tuổi. */
export interface ListeningRegeneration extends RegenerationCounter { type: string; targetAge: number }
/** Loại đang bỏ; hasContent = false: khôi phục xong vẫn phải tạo nội dung. bySystem: AI soạn không đạt nên hệ thống tự bỏ. */
export interface ListeningSkippedDto { targetAge: number; type: ListeningType | string; hasContent: boolean; bySystem?: boolean }
export interface ListeningReviewDto {
  skipped?: ListeningSkippedDto[];
  regenerations?: ListeningRegeneration[] | null;
  storyId: number; versionId: number; required: boolean; reviewed: boolean;
  plan: { targetAge?: number | null; type: ListeningType | string; count: number; zones: string[][] }[];
  items: ListeningInteractionDto[];
  /** Bộ tương tác riêng từng tuổi (6–9); backend cũ không có thì dùng `items`. */
  ageSets?: { targetAge: number; items: ListeningInteractionDto[] }[];
  /** Lý do bộ tương tác ít hơn 5 (truyện ngắn, thiếu thoại hoặc nhân vật); null khi đủ. */
  shortfallReason?: string | null;
  issues: ListeningIssueDto[];
}
export interface UpdateListeningInteractionRequestDto {
  versionId: number; blankIndex?: number | null; characterName?: string | null; sourceQuote?: string | null;
  prompt?: string | null; targetLabel?: string | null; acceptedOrders?: number[][] | null; relations?: ListeningRelationDto[] | null;
  layout?: unknown;
  hiddenWord?: string | null; hint?: string | null; explanation?: string | null;
  matchFeedback?: string | null; noMatchFeedback?: string | null; waitFeedback?: string | null;
  options?: {
    id: number; text?: string | null; feedback?: string | null; counterpoint?: string | null; imageDescription?: string | null;
    /** Số 0–5 (backend không nhận tên enum ở đây). */
    role?: number | null; correctOrder?: number | null; isMatch?: boolean | null; speaker?: string | null; emotion?: string | null;
  }[];
}

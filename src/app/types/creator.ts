import type {
  ListeningInteractionDto,
  ListeningIssueDto,
  ListeningReviewDto,
  QuizQuestionDto,
  RegenerationCounter,
  VocabularyItemDto,
} from '@/app/types/aiStory';
import type {
  CreatorApprovalHistoryItemDto,
  CreatorModerationDecisionHistoryItemDto,
  CreatorStoryAllowedActionsDto,
  CreatorTrashActionResultDto,
  CreatorTrashedStoryDto,
  CreatorTrashKind,
  ModerationStoryOutcome,
  ViolatedPart,
} from '@/app/types/backendContracts';

export type {
  CreatorApprovalHistoryItemDto,
  CreatorModerationDecisionHistoryItemDto,
  CreatorStoryAllowedActionsDto,
  CreatorTrashActionResultDto,
  CreatorTrashedStoryDto,
  CreatorTrashKind,
  ModerationStoryOutcome,
  ViolatedPart,
};

/** Luồng 5 Bước 5.8 — truyện Content Creator soạn thủ công (`/creator/stories`), theo docs backend CONTENT_CREATOR_MANUAL_API_FRONTEND_GUIDE.md. */

/** Chuỗi của API Creator (không dùng `Age_6_8` / `Age_9_10` của hồ sơ bé). */
export type CreatorAgeBand = '6-8' | '9-10';
export type ExperienceMode = 'reading' | 'listening' | 'combined';
export type ManualOutputMode = 'reading_media_only' | 'learning';

export interface CreatorDraft {
  storyId: number;
  authorUserId: number;
  title: string;
  description: string;
  language: string;
  ageBand: CreatorAgeBand | string;
  age?: number | null;
  readingLevel?: number | null;
  outputMode?: ManualOutputMode | string;
  genre: string;
  experienceMode: ExperienceMode | string;
  audienceRevision: number;
  /** Nhận diện trạng thái chỉnh sửa; gửi kèm mọi lệnh ghi, backend trả 409 nếu đã cũ. */
  revisionToken: string;
  /** ID phiên bản hiện tại (null khi chưa lưu lần nào); gửi làm `baseVersionId`. */
  selectedVersionId: number | null;
  lastVersionNo: number;
  /** Ảnh bìa đã ký (có thể kèm `#crop=`); null khi chưa chọn. */
  coverImageUrl?: string | null;
  createdAt: string;
  updatedAt: string | null;
  /** "Manual" hoặc "Ai". */
  source?: string;
  /** Trạng thái truyện của backend: Draft, ContentReview, MediaProcessing, Ready, Archived… */
  status?: string;
  /** Đã công khai vào Thư viện chung hay chưa. */
  isPublished?: boolean;
  /** Trạng thái Moderator kiểm duyệt phiên bản hiện tại: None, Pending, Approved, ChangesRequested, Rejected. */
  reviewStatus?: string | null;
  openItemId?: number | null;
  openItemType?: string | null;
  openItemStatus?: string | null;
  isArchived?: boolean;
  moderationOutcome?: ModerationStoryOutcome | string;
  violatedParts?: ViolatedPart[];
  targetVersionId?: number | null;
  targetVersionNo?: number | null;
  isLocked?: boolean;
  hasSavedInput?: boolean;
  canReuseIdea?: boolean;
  canMoveToTrash?: boolean;
  isTrashed?: boolean;
  trashedAt?: string | null;
  restoreDeadlineAt?: string | null;
  allowedActions?: CreatorStoryAllowedActionsDto;
}

/** `GET /creator/stories/{id}/publication`. `reviewStatus`: None, Pending, Approved, ChangesRequested, Rejected. */
export interface CreatorPublication {
  storyId: number;
  versionId: number;
  isPublished: boolean;
  reviewStatus: string;
  openItemId: number | null;
  /** PublicStoryReview (duyệt phát hành) hoặc PublicStoryRemoval (yêu cầu gỡ). */
  openItemType: string | null;
  /** Pending hoặc Claimed. */
  openItemStatus: string | null;
  isArchived?: boolean;
  moderationOutcome?: ModerationStoryOutcome | string;
  violatedParts?: ViolatedPart[];
  targetVersionId?: number | null;
  targetVersionNo?: number | null;
  isLocked?: boolean;
  isTrashed?: boolean;
  trashedAt?: string | null;
  restoreDeadlineAt?: string | null;
  allowedActions?: CreatorStoryAllowedActionsDto;
  priorApprovals?: CreatorApprovalHistoryItemDto[];
  removalHistory?: CreatorModerationDecisionHistoryItemDto[];
}

export interface CreatorPublicationResult { storyId: number; versionId: number; itemId: number | null; status: string; revisionToken: string }

export interface CreatorVersion {
  versionId: number;
  storyId: number;
  versionNo: number;
  baseVersionId: number | null;
  restoredFromVersionId: number | null;
  editorUserId: number;
  title: string;
  content: string;
  origin: 'Write' | 'Import' | 'Restore' | string;
  sourceDeclaration: string;
  rightsDeclaration: string;
  importFileName: string | null;
  importSourceHash: string | null;
  audienceRevision: number;
  createdAt: string;
}

export interface ContentSaved { story: CreatorDraft; version: CreatorVersion }

export interface ImportPreview {
  previewToken: string;
  storyId: number;
  content: string;
  inputMethod: 'paste' | 'txt' | 'docx' | string;
  fileName: string | null;
  sourceHash: string;
  expiresAt: string;
}

export interface CreateDraftInput {
  title: string;
  description: string;
  ageBand: CreatorAgeBand;
  age: number;
  readingLevel: number;
  outputMode: ManualOutputMode;
  genre: string;
  experienceMode?: ExperienceMode;
  language?: 'vi' | 'en';
  sourceStoryId?: number | null;
}

export interface ManualVocabularyState {
  regeneration?: RegenerationCounter | null;
  items: VocabularyItemDto[];
  valid: boolean;
  issue?: string | null;
}

export interface ManualQuizState {
  regeneration?: RegenerationCounter | null;
  items: QuizQuestionDto[];
  valid: boolean;
  issue?: string | null;
}

export interface ManualListeningState {
  regenerations?: ListeningReviewDto['regenerations'];
  required: boolean;
  age: number;
  plan: ListeningReviewDto['plan'];
  items: ListeningInteractionDto[];
  issues: ListeningIssueDto[];
  shortfallReason?: string | null;
  /** Truyện đủ đoạn để tạo bộ nghe, dù thiếu vài loại truyện không làm được. Backend cũ chưa trả trường này. */
  canGenerate?: boolean;
  complete: boolean;
}

export interface ManualLearningPackage {
  storyId: number;
  versionId: number;
  outputMode: ManualOutputMode | string;
  age: number;
  readingLevel: number;
  vocabulary: ManualVocabularyState;
  quiz: ManualQuizState;
  listening: ManualListeningState;
  readyToConfirm: boolean;
  blockingIssues: string[];
}

export interface SaveVersionInput { assistanceReferences?: import('@/app/types/backendContracts').AssistanceReference[]; title: string; content: string; sourceDeclaration: string; rightsDeclaration: string }

/**
 * Kết quả một lệnh gọi: `status` 0 = không kết nối được (server có thể đã ghi — thử lại với cùng operationId).
 * `code`: mã lỗi ổn định của backend (errors[0] hoặc message dạng MÃ_LỖI), dùng để quyết định UX thay cho câu chữ.
 */
export interface CreatorResult<T> { ok: boolean; status: number; message: string; data: T | null; code?: string }

export interface CreatorSavedStoryInput {
  topic: string;
  lesson: string;
  genre: string | null;
  characters: string[];
  setting: string | null;
}

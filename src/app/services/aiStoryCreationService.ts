import { ApiResponse } from '@/app/types/auth';
import * as D from '@/app/types/aiStory';
import { authService } from './authService';
import type { ConfirmCreatorContentResponseDto } from '@/app/types/backendContracts';
import { apiRequest } from './apiClient';
import { API_BASE_URL } from './apiConfig';
import { aiStoryConcurrencyMessage, aiStoryConcurrencyText, detailedBackendMessage } from '@/app/lib/backendMessages';
import { validStoryPayload } from './aiStoryContractValidation';

async function parseJsonResponse<T>(response: Response): Promise<T | null> {
  try { const text = await response.text(); return text.trim() ? JSON.parse(text) as T : null; }
  catch { return null; }
}

interface ProblemDetails {
  title?: string;
  detail?: string;
  status?: number;
  errors?: Record<string, string[]> | string[];
}

export const AI_STORY_CONCURRENCY_LIMIT_CODE = 'AI_STORY_CONCURRENCY_LIMIT';
export { aiStoryConcurrencyMessage };

export interface ActiveAiStoryDto {
  storyId: number;
  title: string;
  activityMode: string;
  storyStatus: string;
  startedAt?: string | null;
}

export interface AiGenerationCapacityDto {
  limit: number;
  activeCount: number;
  canStartNewStory: boolean;
  activeStories: ActiveAiStoryDto[];
}

export function isAiConcurrencyLimitResponse(response: Pick<ApiResponse<unknown>, 'status' | 'errors' | 'message'> | null | undefined): boolean {
  if (!response || response.status !== 409) return false;
  return Boolean(response.errors?.includes(AI_STORY_CONCURRENCY_LIMIT_CODE) || response.message?.includes(AI_STORY_CONCURRENCY_LIMIT_CODE));
}

const ARCHIVE_REASON_TEXT: Record<string, string> = { supervisor_preference: 'Không muốn dùng truyện này nữa', safety_concern: 'Nội dung chưa an toàn' };

const HTTP_ERROR_MESSAGES: Record<number, string> = {
  400: 'Dữ liệu tạo truyện chưa hợp lệ. Vui lòng kiểm tra lại các trường đã nhập.',
  401: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  403: 'Tài khoản không có quyền tạo truyện cho hồ sơ bé này.',
  404: 'Không tìm thấy hồ sơ bé hoặc yêu cầu tạo truyện.',
  409: 'Đang có một yêu cầu tạo truyện khác hoạt động. Vui lòng kiểm tra lại trạng thái.',
};

function problemErrors(problem: ProblemDetails): string[] | null {
  if (Array.isArray(problem.errors)) return problem.errors;
  if (!problem.errors) return null;
  const errors = Object.values(problem.errors).flat().filter(Boolean);
  return errors.length > 0 ? errors : null;
}

async function parseApiResponse<T>(response: Response, fallbackMessage: string): Promise<ApiResponse<T>> {
  const body = await parseJsonResponse<unknown>(response);
  if (!body || typeof body !== 'object') {
    return {
      success: false,
      status: response.status,
      message: HTTP_ERROR_MESSAGES[response.status] ?? fallbackMessage,
      data: null,
      errors: [`HTTP ${response.status}: Phản hồi từ máy chủ không có dữ liệu hợp lệ.`],
    };
  }

  const candidate = body as Partial<ApiResponse<T>>;
  if (typeof candidate.success === 'boolean' && typeof candidate.message === 'string') {
    const hasData = candidate.data !== null && candidate.data !== undefined;
    const isConcurrencyLimit = response.status === 409 && candidate.errors?.includes(AI_STORY_CONCURRENCY_LIMIT_CODE);
    return {
      success: response.ok && candidate.success && hasData,
      status: response.status,
      message: isConcurrencyLimit
        ? aiStoryConcurrencyText(candidate.message)
        : detailedBackendMessage(candidate.message, candidate.errors) || HTTP_ERROR_MESSAGES[response.status] || fallbackMessage,
      data: hasData ? (candidate.data as T) : null,
      errors: candidate.errors ?? null,
    };
  }

  const problem = body as ProblemDetails;
  const errors = problemErrors(problem);
  return {
    success: false,
    status: response.status,
    message:
      problem.detail ||
      (errors && errors.length > 0 ? errors[0] : undefined) ||
      HTTP_ERROR_MESSAGES[response.status] ||
      problem.title ||
      fallbackMessage,
    data: null,
    errors,
  };
}


async function request<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal, emptyAccepted = false): Promise<ApiResponse<T>> {
  try {
    const response = await authService.authenticatedFetch(`${API_BASE_URL}${path}`, {
      method, signal, cache: 'no-store',
      ...(body !== undefined ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
    // Regeneration actions deliberately return a bodyless Accepted.
    if (emptyAccepted && response.status === 202) return { success: true, status:response.status, message: 'Đã nhận yêu cầu.', data: null };
    const result = await parseApiResponse<T>(response, 'Không thể hoàn tất thao tác. Vui lòng kiểm tra lại.');
    if (result.data !== null && !validStoryPayload(path, result.data)) {
      return { success: false, status:response.status, data: null, message: 'Phản hồi từ máy chủ chưa đầy đủ. Vui lòng kiểm tra lại trạng thái.' };
    }
    return result;
  } catch (error) {
    return { success: false, status:0, message: signal?.aborted ? 'Đã dừng theo dõi.' : 'Không thể kết nối máy chủ. Vui lòng kiểm tra lại trạng thái trước khi gửi lại.',
      data: null, errors: [(error as Error).message || 'Network error'] };
  }
}
const story = (id: number) => `/stories/${id}`;
const review = (id: number) => `${story(id)}/review`;
const outline = (id: number) => `${story(id)}/outline`;

export const aiStoryCreationService = {
  getAiCapacity: (signal?: AbortSignal) => apiRequest<AiGenerationCapacityDto>('/ai-generation/capacity', 'Không tải được trạng thái giới hạn tạo truyện.', { signal }),
  autoPublishCheck: (id: number) => apiRequest<D.ApproveResponseDto | null>(`/stories/${id}/review/auto-publish-check`, 'Không kiểm tra được điều kiện duyệt tự động.', {method:'POST'}),
  getCreationContext: (id: number, signal?: AbortSignal) => request<D.AIStoryInputContextDto>(`/ai-story-input/children/${id}/context`, 'GET', undefined, signal),
  getFamilyCreationContext: (childProfileIds: number[], signal?: AbortSignal) =>
    request<D.AIStoryInputContextDto>('/ai-story-input/family/context', 'POST', { childProfileIds }, signal),
  getInputWarnings: (input: D.AIStoryInputWarningsRequestDto, signal?: AbortSignal) => request<D.AIStoryInputWarningDto[]>('/ai-story-input/input-warnings', 'POST', input, signal),
  suggestElements: (input: D.SuggestStoryElementsRequestDto, signal?: AbortSignal) => request<D.StoryElementSuggestionDto>('/ai-story-input/suggest-elements', 'POST', input, signal),
  submitInput: (input: D.SubmitAIStoryInputRequestDto, signal?: AbortSignal) => request<D.AIStoryInputProgressDto>('/ai-story-input/requests', 'POST', input, signal),
  getInputProgress: (id: number, requestId: number, signal?: AbortSignal) => request<D.AIStoryInputProgressDto>(`/ai-story-input/stories/${id}/requests/${requestId}`, 'GET', undefined, signal),
  retryInput: (id: number, requestId: number, input: D.RetryAIStoryInputRequestDto, signal?: AbortSignal) => request<D.AIStoryInputProgressDto>(`/ai-story-input/stories/${id}/requests/${requestId}/retry`, 'POST', input, signal),
  getOutline: (id: number, signal?: AbortSignal) => request<D.OutlineProgressDto>(outline(id), 'GET', undefined, signal),
  getOutlineVersions: (id: number, signal?: AbortSignal) => request<D.OutlineVersionDto[]>(`${outline(id)}/versions`, 'GET', undefined, signal),
  getOutlineVersion: (id: number, version: number, signal?: AbortSignal) => request<D.OutlineVersionDto>(`${outline(id)}/versions/${version}`, 'GET', undefined, signal),
  editOutline: (id: number, version: number, input: D.EditOutlineRequestDto, signal?: AbortSignal) => request<D.OutlineVersionDto>(`${outline(id)}/versions/${version}`, 'PUT', input, signal),
  editOutlineSection: (id: number, version: number, input: D.EditOutlineSectionRequestDto, signal?: AbortSignal) => request<D.OutlineSectionProposalDto>(`${outline(id)}/versions/${version}/section-edits`, 'POST', input, signal),
  updateStoryElements: (id: number, input: D.UpdateStoryElementsRequestDto, signal?: AbortSignal) => request<D.OutlineProgressDto>(`${outline(id)}/story-elements`, 'PUT', input, signal),
  regenerateOutline: (id: number, version: number, input: D.RegenerateOutlineRequestDto, signal?: AbortSignal) => request<D.OutlineProgressDto>(`${outline(id)}/versions/${version}/regenerate`, 'POST', input, signal),
  retryOutline: (id: number, input: D.RetryOutlineRequestDto, signal?: AbortSignal) => request<D.OutlineProgressDto>(`${outline(id)}/retry`, 'POST', input, signal),
  approveOutline: (id: number, version: number, input: D.ApproveOutlineRequestDto, signal?: AbortSignal) => request<D.OutlineProgressDto>(`${outline(id)}/versions/${version}/approve`, 'POST', input, signal),
  rejectOutline: (id: number, version: number, input: D.RejectOutlineRequestDto, signal?: AbortSignal) => request<D.OutlineProgressDto>(`${outline(id)}/versions/${version}/reject`, 'POST', input, signal),
  getGenerationProgress: (id: number, signal?: AbortSignal) => request<D.ContentGenerationProgressDto>(`${story(id)}/generation/progress`, 'GET', undefined, signal),
  retryGeneration: (id: number, input: { retryKey: string }, signal?: AbortSignal) => request<D.ContentGenerationProgressDto>(`${story(id)}/generation/retry`, 'POST', input, signal),
  getReviewPackage: (id: number, signal?: AbortSignal) => request<D.ReviewPackageDto>(review(id), 'GET', undefined, signal),
  generateArtifacts: (id: number, input?: D.GenerateArtifactsRequestDto, signal?: AbortSignal) => request<D.ArtifactGenerationResultDto>(`${review(id)}/artifacts/generate`, 'POST', input ?? {}, signal),
  getStoryReview: (id: number, signal?: AbortSignal) => request<D.StoryReviewDto>(`${review(id)}/story`, 'GET', undefined, signal),
  updateStoryReview: (id: number, input: D.UpdateStoryReviewRequestDto, signal?: AbortSignal) => request<D.StoryReviewDto>(`${review(id)}/story`, 'PUT', input, signal),
  getVocabularyReview: (id: number, signal?: AbortSignal) => request<D.VocabularyReviewDto>(`${review(id)}/vocabulary`, 'GET', undefined, signal),
  getVocabularySuggestions: (id: number, term: string, signal?: AbortSignal) => request<D.VocabularySuggestionsDto>(`${review(id)}/vocabulary/suggestions?term=${encodeURIComponent(term)}`, 'GET', undefined, signal),
  updateVocabularyReview: (id: number, input: D.UpdateVocabularyRequestDto, signal?: AbortSignal) => request<D.VocabularyReviewDto>(`${review(id)}/vocabulary`, 'PUT', input, signal),
  getQuizReview: (id: number, signal?: AbortSignal) => request<D.QuizReviewDto>(`${review(id)}/quiz`, 'GET', undefined, signal),
  updateQuizReview: (id: number, input: D.UpdateQuizRequestDto, signal?: AbortSignal) => request<D.QuizReviewDto>(`${review(id)}/quiz`, 'PUT', input, signal),
  getListeningReview: (id: number, signal?: AbortSignal) => request<D.ListeningReviewDto>(`${review(id)}/listening`, 'GET', undefined, signal),
  confirmPackage: (id: number, input: { versionId: number; operationId: string; narrationMode?: D.NarrationMode }, signal?: AbortSignal) =>
    request<D.ConfirmStoryPackageResponseDto | D.ContentGenerationProgressDto>(`${review(id)}/confirm-package`, 'POST', input, signal),
  updateListeningInteraction: (id: number, interactionId: number, input: D.UpdateListeningInteractionRequestDto, signal?: AbortSignal) => request<D.ListeningReviewDto>(`${review(id)}/listening/${interactionId}`, 'PUT', input, signal),
  /** targetAge: chỉ sinh lại bộ của tuổi đó (bỏ trống thì backend lấy tuổi đầu của dải tuổi truyện). */
  regenerateListening: (id: number, type: string, targetAge?: number | null, signal?: AbortSignal) =>
    request<D.CreateProposalResponseDto>(`${review(id)}/listening/${encodeURIComponent(type)}/ai/regenerate${targetAge != null ? `?targetAge=${targetAge}` : ''}`, 'POST', undefined, signal),
  skipListeningType: (id: number, type: string, input: { versionId: number; targetAge: number }, signal?: AbortSignal) =>
    request<D.ListeningReviewDto>(`${review(id)}/listening/${encodeURIComponent(type)}/skip`, 'POST', input, signal),
  restoreListeningType: (id: number, type: string, input: { versionId: number; targetAge: number }, signal?: AbortSignal) =>
    request<D.ListeningReviewDto>(`${review(id)}/listening/${encodeURIComponent(type)}/restore`, 'POST', input, signal),
  completeListening: (id: number, signal?: AbortSignal) => request<boolean>(`${review(id)}/listening/complete`, 'POST', undefined, signal),
  completeStoryReview: (id: number, signal?: AbortSignal) => request<boolean>(`${review(id)}/story/complete`, 'POST', undefined, signal),
  completeReview: (id: number, artifact: D.ReviewArtifact, signal?: AbortSignal) => request<boolean>(`${review(id)}/${artifact}/complete`, 'POST', undefined, signal),
  validateReview: (id: number, signal?: AbortSignal) => request<D.ValidationResultDto>(`${review(id)}/validation`, 'GET', undefined, signal),
  confirmCreatorContent: (id: number, versionId: number, signal?: AbortSignal) => apiRequest<ConfirmCreatorContentResponseDto>(`/creator/stories/${id}/generation/confirm-content`, 'Không xác nhận được nội dung.', { method: 'POST', body: { versionId }, signal }),
  approveStory: (id: number, signal?: AbortSignal) => request<D.ApproveResponseDto>(`${review(id)}/approve`, 'POST', undefined, signal),
  /** Backend đã bỏ /review/archive (trạng thái Archived đổi thành Rejected): huỷ truyện giờ là POST /review/reject kèm lý do, chỉ làm được khi truyện đang ở bước duyệt nội dung. */
  archiveStory: (id: number, input: D.ArchiveRequestDto, signal?: AbortSignal) => request<D.ArchiveResponseDto>(`${review(id)}/reject`, 'POST', { reason: ARCHIVE_REASON_TEXT[input.reason ?? ''] ?? input.reason ?? null }, signal),
  partialEditStory: (id: number, input: D.PartialEditRequestDto, signal?: AbortSignal) => request<D.CreateProposalResponseDto>(`${review(id)}/story/ai/partial-edit`, 'POST', input, signal),
  regenerateReviewArtifact: (id: number, artifact: Exclude<D.ReviewArtifact, 'story'>, signal?: AbortSignal) => request<D.CreateProposalResponseDto>(`${review(id)}/${artifact}/ai/regenerate`, 'POST', undefined, signal),
  getProposal: (id: number, proposalId: string, signal?: AbortSignal) => request<D.AIProposalDto>(`${review(id)}/proposals/${encodeURIComponent(proposalId)}`, 'GET', undefined, signal),
  applyProposal: (id: number, proposalId: string, signal?: AbortSignal) => request<D.ApplyDiscardResponseDto>(`${review(id)}/proposals/${encodeURIComponent(proposalId)}/apply`, 'POST', undefined, signal),
  discardProposal: (id: number, proposalId: string, signal?: AbortSignal) => request<D.ApplyDiscardResponseDto>(`${review(id)}/proposals/${encodeURIComponent(proposalId)}/discard`, 'POST', undefined, signal),
  /** Nghe thử một phần của bản thảo bằng giọng kể cho bé: 0 là tiêu đề, rồi từng đoạn, cuối cùng là bài học. */
  getDraftNarration: (id: number, storyVersionId: number, partIndex: number, signal?: AbortSignal) =>
    request<D.DraftNarrationDto>(`${story(id)}/media/draft-narration`, 'POST', { storyVersionId, partIndex }, signal),
  getMediaProgress: (id: number, signal?: AbortSignal) => request<D.MediaProgressDto>(`${story(id)}/media/progress`, 'GET', undefined, signal),
  getStorytellingPackage: (id: number) => request<D.StorytellingPackageDto>(`${story(id)}/media/storytelling`, 'GET'),
  generateStorytellingPackage: (id: number) => request<D.StorytellingPackageDto>(`${story(id)}/media/storytelling/generate`, 'POST'),
  updateStorytellingItem: (id: number, itemId: string, text: string, matchPhrases?: string[]) =>
    request<D.StorytellingPackageDto>(`${story(id)}/media/storytelling/items/${encodeURIComponent(itemId)}`, 'PUT', {text, matchPhrases}),
  deleteStorytellingItem: (id: number, itemId: string) =>
    request<D.StorytellingPackageDto>(`${story(id)}/media/storytelling/items/${encodeURIComponent(itemId)}`, 'DELETE'),
  regenerateStorytellingItem: (id: number, itemId: string) =>
    request<D.StorytellingPackageDto>(`${story(id)}/media/storytelling/items/${encodeURIComponent(itemId)}/regenerate`, 'POST'),
  confirmStorytellingPackage: (id: number, storyVersionId: number, packageRevision: number) =>
    request<D.StorytellingPackageDto>(`${story(id)}/media/storytelling/confirm`, 'POST', {storyVersionId, packageRevision}),
  reopenStorytellingPackage: (id: number) =>
    request<D.StorytellingPackageDto>(`${story(id)}/media/storytelling/reopen`, 'POST'),
  addStorytellingQuestion: (id: number, body: D.AddStorytellingQuestionRequest) =>
    request<D.StorytellingPackageDto>(`${story(id)}/media/storytelling/questions`, 'POST', body),
  suggestStorytellingQuestions: (id: number) =>
    request<D.StorytellingPackageDto>(`${story(id)}/media/storytelling/questions/suggest`, 'POST'),
  getUnansweredStorytellingQuestions: (id: number) =>
    request<D.StorytellingUnansweredDto[]>(`${story(id)}/media/storytelling/unanswered`, 'GET'),
  suggestStorytellingFacts: (id: number) =>
    request<D.StorytellingPackageDto>(`${story(id)}/media/storytelling/facts/suggest`, 'POST'),
  addStorytellingFact: (id: number, body: D.UpsertStorytellingFactRequest) =>
    request<D.StorytellingPackageDto>(`${story(id)}/media/storytelling/facts`, 'POST', body),
  updateStorytellingFact: (id: number, factId: string, body: D.UpsertStorytellingFactRequest) =>
    request<D.StorytellingPackageDto>(`${story(id)}/media/storytelling/facts/${encodeURIComponent(factId)}`, 'PUT', body),
  approveStorytellingFact: (id: number, factId: string, approved: boolean) =>
    request<D.StorytellingPackageDto>(`${story(id)}/media/storytelling/facts/${encodeURIComponent(factId)}/approve`, 'POST', { approved }),
  deleteStorytellingFact: (id: number, factId: string) =>
    request<D.StorytellingPackageDto>(`${story(id)}/media/storytelling/facts/${encodeURIComponent(factId)}`, 'DELETE'),
  getMediaPackage: (id: number, signal?: AbortSignal) => request<D.StoryMediaPackage>(`${story(id)}/media/package`, 'GET', undefined, signal),
  /** Ảnh và âm thanh của các tương tác lúc nghe; link có hạn nên lấy mới mỗi lần mở. */
  getListeningMedia: (id: number, signal?: AbortSignal) => request<D.ListeningMediaPreview>(`${story(id)}/media/listening`, 'GET', undefined, signal),
  retryMedia: (id: number, signal?: AbortSignal) => request<D.MediaProgressDto>(`${story(id)}/media/retry`, 'POST', undefined, signal),
  /** Bỏ hẳn một tương tác lúc nghe có tranh / âm thanh không tạo được, để phần còn lại của gói hoàn tất. */
  skipListeningInteraction: (id: number, interactionId: number, signal?: AbortSignal) => request<D.MediaProgressDto>(`${story(id)}/media/listening-interactions/${interactionId}/skip`, 'POST', undefined, signal),
  regenerateIllustration: (id: number, beatId: number, body: D.RegenerateMediaRequest, signal?: AbortSignal) => request<null>(`${story(id)}/media/illustration-beats/${beatId}/regenerate`, 'POST', body, signal, true),
  regenerateAudio: (id: number, segmentId: number, body: D.RegenerateMediaRequest, signal?: AbortSignal) => request<null>(`${story(id)}/media/segments/${segmentId}/regenerate`, 'POST', body, signal, true),
  confirmMedia: (id: number, body: D.ConfirmMediaPackageRequest, signal?: AbortSignal) => request<D.MediaProgressDto>(`${story(id)}/media/confirm`, 'POST', body, signal),
  keepCurrentMedia: (id:number, candidateAssetId:number, body:D.KeepCurrentMediaRequest, signal?:AbortSignal) => request<D.MediaProgressDto>(`${story(id)}/media/replacements/${candidateAssetId}/keep-current`, 'POST', body, signal),
};


import type * as B from '@/app/types/backendContracts';
import { apiRequest, apiQuery } from './apiClient';
const root = (id: number) => `/creator/stories/${id}`;
export const creatorPublicationService = {
  /** Các phiên bản đã lưu của truyện (kèm bản hiện hành); dùng để chọn hai bản so sánh. */
  history: (id: number, signal?: AbortSignal) => apiRequest<B.SavedStoryVersionDto[]>(`${root(id)}/history`, 'Không tải được lịch sử phiên bản.', { signal }),
  /** So sánh hai bản đã lưu (from cũ hơn to); khi from là bản bị yêu cầu sửa, kết quả có findingMarks. */
  compareHistory: (id: number, from: number, to: number, signal?: AbortSignal) =>
    apiRequest<B.PublicVersionComparisonDto>(`${root(id)}/history/compare${apiQuery({ from, to })}`, 'Không so sánh được phiên bản.', { signal }),
  findingImageOptions: (id: number, findingId: number, signal?: AbortSignal) =>
    apiRequest<B.FindingImageOptionsDto>(`/stories/${id}/media/findings/${findingId}/image-options`, 'Không tải được danh sách ảnh.', { signal, cache: 'no-store' }),
  regenerateFindingImage: (id: number, findingId: number, body: B.FindingImageRegenerationRequest) =>
    apiRequest<null>(`/stories/${id}/media/findings/${findingId}/image-regeneration`, 'Không tạo lại được ảnh.', { method: 'POST', body, emptyResponse: true }),
  /** Các lượt AI gợi ý sửa của một mục lỗi + số lượt đã dùng / tối đa. */
  suggestions: (id: number, findingId: number, signal?: AbortSignal) =>
    apiRequest<B.FindingSuggestionListDto>(`${root(id)}/findings/${findingId}/ai-suggestions`, 'Không tải được gợi ý của AI.', { signal }),
  /** Nhờ AI gợi ý sửa; chỉ lưu gợi ý, không đổi truyện. Lỗi 409/503 mang câu tiếng Việt trong `message`. */
  createSuggestion: (id: number, findingId: number) =>
    apiRequest<B.FindingSuggestionDto>(`${root(id)}/findings/${findingId}/ai-suggestions`, 'AI chưa tạo được gợi ý.', { method: 'POST' }),
  /** Ghi gợi ý (hoặc bản tự chỉnh) vào bản nháp. Luôn gửi body (`{}` khi không chỉnh) để tránh lỗi body rỗng. */
  applySuggestion: (id: number, suggestionId: number, editedJson?: Record<string, unknown> | null) =>
    apiRequest<B.FindingSuggestionDto>(`${root(id)}/ai-suggestions/${suggestionId}/apply`, 'Không áp dụng được gợi ý.',
      { method: 'POST', body: editedJson ? { editedJson } : {} }),
  discardSuggestion: (id: number, suggestionId: number) =>
    apiRequest<B.FindingSuggestionDto>(`${root(id)}/ai-suggestions/${suggestionId}/discard`, 'Không bỏ được gợi ý.', { method: 'POST' }),
  confirmManual: (id: number, body: B.ConfirmManualContentRequest) => apiRequest<B.ConfirmManualContentResult>(`${root(id)}/manual/confirm-content`, 'Không chốt được nội dung thủ công.', { method: 'POST', body }),
  status: (id: number, signal?: AbortSignal) => apiRequest<B.CreatorPublicationStatus>(`${root(id)}/publication`, 'Không tải được trạng thái phát hành.', { signal }),
  check: (id: number, versionId: number) => apiRequest<B.GrayZoneContentCheckDto>(`${root(id)}/content/check`, 'Không kiểm tra được nội dung.', { method: 'POST', body: { versionId } }),
  /** `contentCategoryIds`: nhãn nội dung Creator đề xuất; backend bắt buộc có ít nhất một nhãn. */
  submit: (storyId: number, storyVersionId: number, contentCategoryIds: number[]) => {
    if (!Array.isArray(contentCategoryIds) || !contentCategoryIds.length || contentCategoryIds.some(id => !Number.isSafeInteger(id) || id < 1))
      return Promise.resolve({ success: false, status: 400, message: 'Hãy chọn ít nhất một nhãn nội dung hợp lệ.', data: null });
    const body: B.SubmitPublicStoryRequestDto = { storyId, storyVersionId, contentCategoryIds: [...new Set(contentCategoryIds)] };
    return apiRequest<B.PublicStorySubmissionResultDto>('/PublicStorySubmission/submit', 'Không gửi được truyện đi duyệt.', { method: 'POST', body });
  },
  /** Creator 'choose': tải file của mình cho một tranh (beat) hoặc một đoạn giọng đọc (segment). */
  uploadMedia: (id: number, kind: 'image' | 'audio', targetId: number, file: File, command: B.CreatorMediaCommand, decl: { sourceDeclaration: string; rightsDeclaration: string }) => {
    const form = new FormData();
    form.append('file', file);
    // Gửi đủ mọi trường, kể cả expectedConfirmed = false.
    Object.entries({ ...command, ...decl }).forEach(([k, v]) => form.append(k, String(v)));
    return apiRequest<B.CreatorSelectedMedia>(`${root(id)}/media/${kind === 'image' ? 'illustration-beats' : 'segments'}/${targetId}/upload`, 'Chưa tải được tệp lên.', { method: 'POST', form });
  },
  /** Creator 'choose': nhờ AI tạo một tranh / một đoạn chưa chọn. */
  generateMedia: (id: number, kind: 'image' | 'audio', targetId: number, command: B.CreatorMediaCommand) =>
    apiRequest<B.CreatorSelectedMedia>(`${root(id)}/media/${kind === 'image' ? 'illustration-beats' : 'segments'}/${targetId}/generate`, 'Chưa nhờ AI tạo được.', { method: 'POST', body: command }),
  withdraw: (itemId: number) => apiRequest<B.PublicStorySubmissionResultDto>(`/PublicStorySubmission/${itemId}/withdraw`, 'Không rút được yêu cầu.', { method: 'POST' }),
  remove: (id: number, reason: string) => apiRequest<B.CreatorPublicationResult>(`${root(id)}/removal-requests`, 'Không yêu cầu gỡ được truyện.', { method: 'POST', body: { reason } }),
  contentReports: (signal?: AbortSignal) => apiRequest<B.CreatorContentReportDto[]>('/creator/content-reports', 'Không tải được báo cáo nội dung.', { signal }),
  /** Mục lỗi của lần yêu cầu sửa mới nhất (kèm snapshot và phản hồi của chính Creator). */
  findings: (id: number, signal?: AbortSignal) => apiRequest<B.ModerationFindingDto[]>(`${root(id)}/findings`, 'Không tải được các mục cần sửa.', { signal }),
  /** Phản hồi "Đã sửa" hoặc "Giải trình" cho một mục lỗi; sửa lại được tới khi gửi duyệt lại (sau đó 409 FINDING_NOT_EDITABLE). */
  respondFinding: (id: number, findingId: number, body: B.FindingResponseRequest) =>
    apiRequest<B.ModerationFindingDto>(`${root(id)}/findings/${findingId}/response`, 'Không lưu được phản hồi.', { method: 'PUT', body }),
  /** `sourceVersionId`: phiên bản bất kỳ chưa xóa của truyện dùng làm bản gốc cho bản chỉnh sửa. */
  revision: (id: number, sourceVersionId: number) => apiRequest<B.CreatorPublicationResult>(`${root(id)}/revisions`, 'Không tạo được phiên bản chỉnh sửa.', { method: 'POST', body: { sourceVersionId } }),
};
export const creatorInputService = {
  context: (ageBand: string, readingLevel: number, language: string, signal?: AbortSignal) => apiRequest<B.CreatorAIStoryInputContextDto>(`/creator/ai-story-input/context${apiQuery({ ageBand, readingLevel, language })}`, 'Không tải được bối cảnh sáng tác.', { signal }),
  inputWarnings: (body: B.AIStoryInputWarningsRequestDto, signal?: AbortSignal) => apiRequest<B.AIStoryInputWarningDto[]>('/creator/ai-story-input/input-warnings', 'Không kiểm tra được ý tưởng.', { method: 'POST', body, signal }),
  suggestElements: (body: import('@/app/types/aiStory').SuggestStoryElementsRequestDto, signal?: AbortSignal) => apiRequest<import('@/app/types/aiStory').StoryElementSuggestionDto>('/creator/ai-story-input/suggest-elements', 'Chưa gợi ý được. Bạn thử lại hoặc tự nhập nhé.', { method: 'POST', body, signal }),
  submit: (body: B.SubmitCreatorAIStoryInputRequestDto, signal?: AbortSignal) => apiRequest<B.AIStoryInputProgressDto>('/creator/ai-story-input/requests', 'Không gửi được ý tưởng.', { method: 'POST', body, signal }),
  progress: (id: number, requestId: number, signal?: AbortSignal) => apiRequest<B.AIStoryInputProgressDto>(`/creator/ai-story-input/stories/${id}/requests/${requestId}`, 'Không kiểm tra được ý tưởng.', { signal }),
  retry: (id: number, requestId: number, body: B.RetryAIStoryInputRequestDto, signal?: AbortSignal) => apiRequest<B.AIStoryInputProgressDto>(`/creator/ai-story-input/stories/${id}/requests/${requestId}/retry`, 'Không thử lại được ý tưởng.', { method: 'POST', body, signal }),
};

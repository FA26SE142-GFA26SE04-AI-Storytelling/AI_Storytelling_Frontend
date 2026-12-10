import type * as B from '@/app/types/backendContracts';
import { apiRequest, apiQuery } from './apiClient';

/** Vai trò dùng thùng rác: phụ huynh (`/parent/stories`) hoặc Content Creator (`/creator/stories`). */
export type TrashRole = 'parent' | 'creator';

/** Mã lỗi 409 backend trả khi truyện đã được bé đọc hoặc chọn cho bé; gọi lại với `confirm=true` để tiếp tục. */
export const STORY_USED_BY_CHILD = 'STORY_USED_BY_CHILD';

/** Khớp `CreatorTrashedStoryDto` của backend (phụ huynh dùng chung kiểu này). */
export interface TrashedStoryDto {
  storyId: number;
  title: string;
  source: string;
  status: string;
  moderationOutcome: string;
  /** `UnsentDraft` | `RemovedAndLocked` (Creator) hoặc `ParentStory` (phụ huynh). */
  trashKind: string;
  trashedAt: string;
  restoreDeadlineAt: string;
  coverImageUrl: string | null;
  lastVersionNo: number;
  archivedReason: string | null;
  violatedParts: string[];
  canRestore: boolean;
}

export interface TrashActionResultDto {
  storyId: number;
  trashKind: string;
  trashedAt: string;
  restoreDeadlineAt: string;
}

// Đường dẫn viết đủ cho từng vai trò (không ghép chuỗi) để bộ kiểm tra độ phủ API nhận ra từng endpoint.
// Chỉ phụ huynh có cờ `confirm` (cảnh báo bé đã đọc); Creator không có.
const confirmQuery = (role: TrashRole, confirm: boolean) => (role === 'parent' ? apiQuery({ confirm: confirm || undefined }) : '');

export const storyTrashService = {
  list: (role: TrashRole, pageIndex = 1, pageSize = 100, signal?: AbortSignal) => {
    const query = apiQuery({ pageIndex, pageSize });
    return apiRequest<B.PagedResult<TrashedStoryDto>>(role === 'parent' ? `/parent/stories/trash${query}` : `/creator/stories/trash${query}`, 'Không tải được thùng rác.', { signal });
  },
  /** `POST /{role}/stories/{id}/trash`; phụ huynh có thể thêm `confirm` sau khi backend báo bé đã đọc truyện. */
  move: (role: TrashRole, storyId: number, confirm = false) =>
    apiRequest<TrashActionResultDto>(role === 'parent' ? `/parent/stories/${storyId}/trash${confirmQuery(role, confirm)}` : `/creator/stories/${storyId}/trash`, 'Không chuyển được truyện vào thùng rác.', { method: 'POST' }),
  restore: (role: TrashRole, storyId: number) =>
    apiRequest<unknown>(role === 'parent' ? `/parent/stories/${storyId}/restore` : `/creator/stories/${storyId}/restore`, 'Không khôi phục được truyện.', { method: 'POST' }),
  /** `DELETE /{role}/stories/trash/{id}`: xóa ngay, không khôi phục được. */
  purge: (role: TrashRole, storyId: number, confirm = false) =>
    apiRequest<boolean>(role === 'parent' ? `/parent/stories/trash/${storyId}${confirmQuery(role, confirm)}` : `/creator/stories/trash/${storyId}`, 'Không xóa được truyện.', { method: 'DELETE' }),
};

/** Backend yêu cầu xác nhận thêm vì bé đã đọc hoặc được chọn truyện này. */
export const needsChildConfirm = (r: { status?: number; errors?: string[] | null }) =>
  r.status === 409 && !!r.errors?.includes(STORY_USED_BY_CHILD);

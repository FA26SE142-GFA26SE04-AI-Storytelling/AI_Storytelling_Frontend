import { apiRequest } from './apiClient';
import type { PublicVersionComparisonDto } from '@/app/types/backendContracts';

export type Author = 'parent' | 'creator';
export type SavedVersion = {
  id: number; versionNo: number; title: string; editType: string; createdAt: string;
  isCurrent: boolean; content: string; lesson?: string | null;
  /** Backend cũ không trả trường này. */
  lessonMessage?: string | null;
  /** false: bản lưu cũ cùng số phiên bản, không hiện trong danh sách chọn. */
  showInList?: boolean;
};
export const storyHistoryService = {
  list(actor: Author, id: number, signal: AbortSignal) {
    const listPath = actor === 'parent' ? `/parent/stories/${id}/history` : `/creator/stories/${id}/history`;
    return apiRequest<SavedVersion[]>(listPath, 'Chưa tải được lịch sử truyện.', {signal});
  },
  compare(actor: Author, id: number, from: number, to: number, signal: AbortSignal) {
    const path = actor === 'parent' ? `/parent/stories/${id}/history/compare` : `/creator/stories/${id}/history/compare`;
    return apiRequest<PublicVersionComparisonDto>(`${path}?from=${from}&to=${to}`, 'Chưa so sánh được hai bản.', {signal});
  },
};

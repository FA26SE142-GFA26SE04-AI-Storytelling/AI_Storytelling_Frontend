import type { StoryAiBudgetDto } from '@/app/types/aiStory';
import { apiRequest } from './apiClient';

/** Ngân sách AI của lượt đang giữ cho một truyện (phụ huynh và nhà sáng tạo dùng chung). */
export const storyAiBudgetService = {
  get: (storyId: number, signal?: AbortSignal) =>
    apiRequest<StoryAiBudgetDto>(`/stories/${storyId}/ai-budget`, 'Không tải được thông tin lượt AI.', { signal, cache: 'no-store' }),
  /** Trừ thêm 1 lượt để mở lại ngân sách; không tự chạy lại bước AI. */
  topUp: (storyId: number) =>
    apiRequest<StoryAiBudgetDto>(`/stories/${storyId}/ai-budget/top-up`, 'Chưa dùng thêm được lượt. Vui lòng thử lại.', { method: 'POST' }),
};

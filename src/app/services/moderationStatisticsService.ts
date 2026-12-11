import type * as B from '@/app/types/backendContracts';
import type { LearningStats, LearningStatsQuery } from '@/app/types/adminStatistics';
import { apiRequest, apiQuery } from './apiClient';

/** Luồng F-19: thống kê hàng đợi kiểm duyệt và quyết định của Moderator (chỉ role Moderator). Ngày gửi dạng yyyy-MM-dd. */
export const moderationStatisticsService = {
  get: (periodStart: string, periodEnd: string, signal?: AbortSignal) =>
    apiRequest<B.ModerationStatisticsDto>(
      `/ModerationQueue/statistics${apiQuery({ periodStart, periodEnd })}`,
      'Không tải được thống kê kiểm duyệt.',
      { signal },
    ),
  /** Thống kê bé đọc (tổng hợp, ẩn danh), cùng dữ liệu tab Học tập của Administrator. */
  getLearning: (q: LearningStatsQuery, signal?: AbortSignal) =>
    apiRequest<LearningStats>(
      `/ModerationQueue/statistics/learning${apiQuery({ ...q, compare: true })}`,
      'Không tải được thống kê bé đọc.',
      { signal },
    ),
};

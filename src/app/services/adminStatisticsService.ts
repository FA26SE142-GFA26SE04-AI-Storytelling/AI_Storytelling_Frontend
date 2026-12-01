import type {
  ContentStatsQuery,
  ContentStatsTab,
  CreatorsStatsQuery,
  CreatorsStatsTab,
  CreditsStatsQuery,
  CreditsStatsTab,
  RevenueStatsQuery,
  RevenueStatsTab,
  UsersStatsQuery,
  UsersStatsTab,
} from '@/app/types/adminStatistics';
import { apiQuery, apiRequest } from './apiClient';

export const adminStatisticsService = {
  revenue: (q: RevenueStatsQuery, signal?: AbortSignal) =>
    apiRequest<RevenueStatsTab>(`/AdminStatistics/revenue${apiQuery(q)}`, 'Không tải được thống kê doanh thu.', { signal }),
  users: (q: UsersStatsQuery, signal?: AbortSignal) =>
    apiRequest<UsersStatsTab>(`/AdminStatistics/users${apiQuery(q)}`, 'Không tải được thống kê người dùng.', { signal }),
  content: (q: ContentStatsQuery, signal?: AbortSignal) =>
    apiRequest<ContentStatsTab>(`/AdminStatistics/content${apiQuery(q)}`, 'Không tải được thống kê nội dung.', { signal }),
  creators: (q: CreatorsStatsQuery, signal?: AbortSignal) =>
    apiRequest<CreatorsStatsTab>(`/AdminStatistics/creators${apiQuery(q)}`, 'Không tải được thống kê nhà sáng tạo.', { signal }),
  credits: (q: CreditsStatsQuery, signal?: AbortSignal) =>
    apiRequest<CreditsStatsTab>(`/AdminStatistics/credits${apiQuery(q)}`, 'Không tải được thống kê lượt AI.', { signal }),
};

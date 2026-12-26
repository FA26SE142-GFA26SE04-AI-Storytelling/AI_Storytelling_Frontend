import type {
  AiCostStats,
  AiCostStatsQuery,
  AiErrorsStats,
  AiErrorsStatsQuery,
  AiSafetyStats,
  AiSafetyStatsQuery,
  CommonStatsQuery,
  CreatorsStatsQuery,
  CreatorsStats,
  LearningStats,
  LearningStatsQuery,
  OverviewStats,
  RevenueStats,
  RevenueStatsQuery,
  StatsMeta,
} from '@/app/types/adminStatistics';
import { apiQuery, apiRequest } from './apiClient';

type CreatorsRequest = CommonStatsQuery & Partial<Omit<CreatorsStatsQuery, keyof CommonStatsQuery>>;

function revenueQuery({ from, to, groupBy, compare, planIds, planTypes }: RevenueStatsQuery): string {
  return apiQuery({ from, to, groupBy, compare, planIds, planTypes });
}

export const adminStatisticsService = {
  getOverview: (q: CommonStatsQuery, signal?: AbortSignal) =>
    apiRequest<OverviewStats>(`/AdminStatistics/overview${apiQuery(q)}`, 'Không tải được thống kê toàn cảnh.', { signal }),
  getLearning: (q: LearningStatsQuery, signal?: AbortSignal) =>
    apiRequest<LearningStats>(`/AdminStatistics/learning${apiQuery(q)}`, 'Không tải được thống kê học tập.', { signal }),
  getAiSafety: (q: AiSafetyStatsQuery, signal?: AbortSignal) =>
    apiRequest<AiSafetyStats>(`/AdminStatistics/ai-safety${apiQuery(q)}`, 'Không tải được thống kê AI và an toàn.', { signal }),
  getAiCost: (q: AiCostStatsQuery, signal?: AbortSignal) =>
    apiRequest<AiCostStats>(`/AdminStatistics/ai-cost${apiQuery(q)}`, 'Không tải được thống kê chi phí AI.', { signal }),
  getAiErrors: (q: AiErrorsStatsQuery, signal?: AbortSignal) =>
    apiRequest<AiErrorsStats>(`/AdminStatistics/ai-errors${apiQuery(q)}`, 'Không tải được thống kê lỗi AI.', { signal }),
  getRevenue: (q: RevenueStatsQuery, signal?: AbortSignal) =>
    apiRequest<RevenueStats>(`/AdminStatistics/revenue${revenueQuery(q)}`, 'Không tải được thống kê doanh thu.', { signal }),
  getCreators: (q: CreatorsRequest, signal?: AbortSignal) =>
    apiRequest<CreatorsStats>(`/AdminStatistics/creators${apiQuery(q)}`, 'Không tải được thống kê tác giả.', { signal }),
  getMeta: () =>
    apiRequest<StatsMeta>('/AdminStatistics/meta', 'Không tải được mốc dữ liệu thống kê.'),
};

import type { PagedResult } from './backendContracts';
import type { AdminCreatorStatisticsRow } from './creatorAdmin';

export type StatGroupBy = 'day' | 'week' | 'month';
export type StatPeriod = { from: string; to: string };
export type StatMetric = { value: number; previous: number | null; changePercent: number | null };
export type StatSeriesPoint = { bucketStart: string; bucketEnd: string; values: Record<string, number> };
export type StatBreakdownRow = { key: string; label: string; value: number; share: number | null };
export type StatOption = { id: number; name: string; type: string | null; isActive: boolean };

export type AdminStatsBase = {
  period: StatPeriod;
  previousPeriod: StatPeriod | null;
  groupBy: StatGroupBy;
  summary: Record<string, StatMetric>;
  series: StatSeriesPoint[];
};

export type RevenueStatsTab = AdminStatsBase & {
  revenueExcludedByStatusFilter: boolean;
  byPlan: StatBreakdownRow[];
  byPlanType: StatBreakdownRow[];
  byStatus: StatBreakdownRow[];
  byConfirmation: StatBreakdownRow[];
  planOptions: StatOption[];
};

export type UsersStatsTab = AdminStatsBase & {
  byStatus: StatBreakdownRow[];
  byPurchase: StatBreakdownRow[];
};

export type TopStory = { storyId: number; title: string; source: string; scope: string; completedReadings: number };

export type ContentStatsTab = AdminStatsBase & {
  byCategory: StatBreakdownRow[];
  bySource: StatBreakdownRow[];
  byScope: StatBreakdownRow[];
  byStatusGroup: StatBreakdownRow[];
  topStories: TopStory[];
  categoryOptions: StatOption[];
};

export type CreatorsStatsTab = AdminStatsBase & {
  creators: PagedResult<AdminCreatorStatisticsRow>;
  byTier: StatBreakdownRow[];
};

export type CreditsStatsTab = AdminStatsBase & {
  grantedBySource: StatBreakdownRow[];
  usedBySource: StatBreakdownRow[];
};

export type CommonStatsQuery = { from: string; to: string; groupBy?: StatGroupBy; compare: boolean };

export type RevenueStatsQuery = CommonStatsQuery & {
  planIds: number[];
  planTypes: string[];
  statuses: string[];
  confirmation: 'All' | 'Auto' | 'Manual';
};

export type UsersStatsQuery = CommonStatsQuery & {
  accountStatuses: string[];
  purchase: 'All' | 'Buyer' | 'NonBuyer';
};

export type ContentStatsQuery = CommonStatsQuery & {
  storyStatuses: string[];
  categoryIds: number[];
  sources: string[];
  scopes: string[];
};

export type CreatorsStatsQuery = CommonStatsQuery & {
  tiers: ('Standard' | 'Partner')[];
  statuses: string[];
  search: string;
  sortBy: 'ValidReads' | 'EstimatedEarnings' | 'Views' | 'StoriesCreated' | 'Favorites';
  sortDir: 'Desc' | 'Asc';
  pageIndex: number;
  pageSize: number;
};

export type CreditsStatsQuery = CommonStatsQuery & { sources: string[] };

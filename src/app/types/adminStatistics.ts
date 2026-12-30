import type { AgeBandName, PagedResult } from './backendContracts';
import type { AdminCreatorStatisticsRow } from './creatorAdmin';

export type StatGroupBy = 'day' | 'week' | 'month';
export type StatPeriod = { from: string; to: string };
export type StatMetric = { value: number; previous: number | null; changePercent: number | null };
export type StatSeriesPoint = { bucketStart: string; bucketEnd: string; values: Record<string, number> };
export type StatBreakdownRow = { key: string; label: string; value: number; share: number | null };
export type StatOption = { id: number; name: string; type: string | null; isActive: boolean };
export type StatFunnelStep = { key: string; label: string; value: number };
export type StatsMeta = { dataStartDate: string; today: string };

export type AdminStatsBase = {
  period: StatPeriod;
  previousPeriod: StatPeriod | null;
  groupBy: StatGroupBy;
  summary: Record<string, StatMetric>;
  series: StatSeriesPoint[];
  previousSeries: StatSeriesPoint[] | null;
};

export type OverviewStats = AdminStatsBase & { funnel: StatFunnelStep[] };

export type LearningStats = AdminStatsBase & {
  byAgeBand: StatBreakdownRow[];
  byFeeling: StatBreakdownRow[];
  quizScoreBands: StatBreakdownRow[];
  topStories: TopStory[];
};

export type AiSafetyStats = AdminStatsBase & {
  pipeline: StatFunnelStep[];
  byReportReason: StatBreakdownRow[];
  byReviewOutcome: StatBreakdownRow[];
  byAgeBand: StatBreakdownRow[];
  /** Số bản ghi làm nên approvalRate, avgReviewHours; backend cũ chưa trả. */
  sampleSizes?: Record<string, StatMetric>;
};

/** Cấu hình ngân sách và đơn giá token đang áp dụng, trả kèm tab Chi phí AI. */
export type AiCostBudgetSettings = {
  tokenBudgetPerCredit: number;
  inputPricePerMillionVnd: number;
  outputPricePerMillionVnd: number;
  /** Ba giá media; backend cũ chưa trả. */
  imageOutputPricePerMillionVnd?: number;
  speechOutputPricePerMillionVnd?: number;
  speechToTextPricePerMinuteVnd?: number;
};

/** Tab Chi phí AI; các tỷ lệ trong summary (…Share, costToRevenueRate) ở dạng 0–1. */
export type AiCostStats = AdminStatsBase & {
  byOperationTokens: StatBreakdownRow[];
  byOperationCost: StatBreakdownRow[];
  byOutcome: StatBreakdownRow[];
  byScope: StatBreakdownRow[];
  budgetUsage: StatBreakdownRow[];
  /** Số bước AI lỗi theo nguồn (system, user, unknown); backend cũ chưa trả. */
  failuresBySource?: StatBreakdownRow[];
  /** Chi phí trọn vẹn trung bình của truyện hoàn thành có đủ số liệu, tách theo loại; backend cũ chưa trả. */
  storyCost?: Record<string, StatMetric>;
  /** Doanh thu đã thanh toán trong kỳ, mẫu số của costToRevenueRate; backend cũ chưa trả. */
  revenueVnd?: number;
  currentBudget: AiCostBudgetSettings;
};

export type AiErrorRow = {
  step: string;
  stepLabel: string;
  category: string;
  categoryLabel: string;
  source: string;
  count: number;
  users: number;
  stories: number;
  lastAt: string;
  codes: { code: string; count: number }[];
};

/** Tab Lỗi AI: mỗi dòng của rows là một bộ (bước, nhóm lỗi, nguồn), nhiều lần nhất trước. */
export type AiErrorsStats = AdminStatsBase & {
  bySource: StatBreakdownRow[];
  byStep: StatBreakdownRow[];
  rows: AiErrorRow[];
};

export type RevenueStats = Omit<AdminStatsBase, 'summary'> & {
  summary: AdminStatsBase['summary'] & { undistributedFund?: StatMetric };
  byPlan: StatBreakdownRow[];
  byPlanType: StatBreakdownRow[];
  planOptions: StatOption[];
  creatorPayouts?: RevenueCreatorPayouts;
  planDetails?: RevenuePlanDetail[];
  transactionHealth?: RevenueTransactionHealth;
  /** Backend cũ không trả. */
  transactions?: RevenueTransactions;
};

export type RevenueTransactions = {
  totalCount: number;
  /** false: người xem không có quyền quản lý thanh toán nên không có tên người mua. */
  payersVisible: boolean;
  /** Tối đa 100 giao dịch mới nhất trong kỳ. */
  items: {
    id: number;
    paidAt: string;
    planName: string;
    planType: string;
    amountVnd: number;
    payerName: string | null;
  }[];
};

export type RevenueCreatorPayouts = {
  closedEarningsVnd: number;
  closedFundVnd: number;
  retainedFundVnd: number;
  paidOutVnd: number;
  payoutCount: number;
  creatorsPaid: number;
  /** Phụ huynh nằm trong creatorsPaid / creatorsWithBalance; backend cũ không trả. */
  parentsPaid?: number;
  outstandingBalanceVnd: number;
  creatorsWithBalance: number;
  parentsWithBalance?: number;
};

export type RevenuePlanDetail = {
  planId: number;
  planName: string;
  planType: string;
  paidTransactions: number;
  revenueVnd: number;
  creatorFundVnd: number;
  profitVnd: number;
  marginPercent: number | null;
};

export type RevenueTransactionHealth = {
  paid: number;
  pending: number;
  expired: number;
  mismatchAmount: number;
  mismatchAmountVnd: number;
  manuallyMarkedPaid: number;
  manuallyMarkedPaidVnd: number;
  paymentSuccessRate: number | null;
};

export type TopStory = {
  storyId: number; title: string; source: string; scope: string; completedReadings: number;
  /** "Phụ huynh" với truyện phụ huynh chia sẻ; null với truyện gia đình; backend cũ không trả. */
  authorName?: string | null;
};

export type CreatorsStats = AdminStatsBase & {
  creators: PagedResult<AdminCreatorStatisticsRow>;
  byTier: StatBreakdownRow[];
  creditsUsedBySource: StatBreakdownRow[];
  /** Phụ huynh có truyện chia sẻ; backend cũ không trả. */
  parentAuthors?: number;
  /** Số liệu theo loại tác giả (ContentCreator, User); backend cũ không trả. */
  earningsByRole?: StatBreakdownRow[];
  validReadsByRole?: StatBreakdownRow[];
};

export type CommonStatsQuery = { from: string; to: string; groupBy?: StatGroupBy; compare: boolean };

export type LearningStatsQuery = CommonStatsQuery & {
  ageBands?: AgeBandName[];
  storySources?: ('Ai' | 'Manual')[];
};

export type AiSafetyStatsQuery = CommonStatsQuery & { scopes?: ('Parent' | 'Creator')[] };

export type AiCostStatsQuery = CommonStatsQuery & { scopes?: ('Parent' | 'Creator')[] };

export type AiErrorsStatsQuery = CommonStatsQuery & {
  scopes?: ('Parent' | 'Creator')[];
  steps?: ('Idea' | 'Outline' | 'Content' | 'Learning' | 'Media' | 'Assistance' | 'SafetyCheck')[];
  sources?: ('System' | 'User' | 'Unknown')[];
};

export type RevenueStatsQuery = CommonStatsQuery & {
  planIds?: number[];
  planTypes?: string[];
};

export type CreatorsStatsQuery = CommonStatsQuery & {
  tiers: ('Standard' | 'Partner')[];
  authorRoles: ('ContentCreator' | 'User')[];
  statuses: string[];
  search: string;
  sortBy: 'ValidReads' | 'EstimatedEarnings' | 'Views' | 'StoriesCreated' | 'Favorites';
  sortDir: 'Desc' | 'Asc';
  pageIndex: number;
  pageSize: number;
};

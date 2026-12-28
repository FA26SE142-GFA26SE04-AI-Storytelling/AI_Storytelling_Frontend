'use client';

import type { GoTo } from '@/app/features/staff/adminTodo';
import { useEffect, useState } from 'react';
import { useUrlQuery } from '@/app/lib/urlQuery';
import StatsFilterBar, { type StatsFilterValue } from '@/app/components/stats/StatsFilterBar';
import StatTabs from '@/app/components/stats/StatTabs';
import { Page } from '@/app/features/staff/ui';
import { allTimeRange, bucketCount, DEFAULT_PRESET, MAX_BUCKETS, presetRange } from '@/app/lib/statPeriods';
import { adminStatisticsService } from '@/app/services/adminStatisticsService';
import type { StatsMeta } from '@/app/types/adminStatistics';
import { AiCostStatsFilters, AiCostStatsTab, DEFAULT_AI_COST_FILTERS } from './AiCostStatsTab';
import { AiErrorsStatsFilters, AiErrorsStatsTab, DEFAULT_AI_ERRORS_FILTERS } from './AiErrorsStatsTab';
import { AiSafetyStatsFilters, AiSafetyStatsTab, DEFAULT_AI_SAFETY_FILTERS } from './AiSafetyStatsTab';
import { DEFAULT_CREATORS_FILTERS, CreatorsStatsFilters, CreatorsStatsTab } from './CreatorsStatsTab';
import { DEFAULT_LEARNING_FILTERS, LearningStatsFilters, LearningStatsTab } from './LearningStatsTab';
import { OverviewStatsTab } from './OverviewStatsTab';
import { DEFAULT_REVENUE_FILTERS, RevenueStatsFilters, RevenueStatsTab } from './RevenueStatsTab';
import { toCommonQuery, useAdminStats } from './useAdminStats';
import '@/app/styles/features/staff/admin-statistics/AdminStatistics.css';

const tabs = [
  { id: 'overview', label: 'Toàn cảnh' },
  { id: 'learning', label: 'Bé học tập' },
  { id: 'aiSafety', label: 'AI & an toàn' },
  { id: 'aiCost', label: 'Chi phí AI' },
  { id: 'aiErrors', label: 'Lỗi AI' },
  { id: 'revenue', label: 'Doanh thu' },
  { id: 'creators', label: 'Tác giả' },
] as const;

type Tab = typeof tabs[number]['id'];

export function AdminStatistics({ go }: { go?: GoTo } = {}) {
  const [filter, setFilter] = useState<StatsFilterValue>(() => ({
    range: presetRange(DEFAULT_PRESET), groupBy: 'auto',
  }));
  const [query, setQuery] = useUrlQuery();
  const rawTab = query.get('tab');
  const tab: Tab = tabs.find((t) => t.id === rawTab)?.id ?? 'overview';
  const setTab = (t: Tab) => setQuery({ tab: t === 'overview' ? null : t });
  const [revenue, setRevenue] = useState(DEFAULT_REVENUE_FILTERS);
  const [creators, setCreators] = useState(DEFAULT_CREATORS_FILTERS);
  const [learning, setLearning] = useState(DEFAULT_LEARNING_FILTERS);
  const [aiSafety, setAiSafety] = useState(DEFAULT_AI_SAFETY_FILTERS);
  const [aiCost, setAiCost] = useState(DEFAULT_AI_COST_FILTERS);
  const [aiErrors, setAiErrors] = useState(DEFAULT_AI_ERRORS_FILTERS);
  const [meta, setMeta] = useState<StatsMeta | null>(null);

  useEffect(() => {
    let alive = true;
    // Chờ hết lượt setup/cleanup của Strict Mode trước khi gửi request.
    queueMicrotask(async () => {
      if (!alive) return;
      try {
        const response = await adminStatisticsService.getMeta();
        if (alive) setMeta(response.success ? response.data : null);
      } catch {
        if (alive) setMeta(null);
      }
    });
    return () => { alive = false; };
  }, []);

  function changeCommonFilter(next: StatsFilterValue) {
    setFilter(next);
    setCreators((current) => current.pageIndex === 1 ? current : { ...current, pageIndex: 1 });
  }

  function showAll() {
    if (!meta) return;
    const range = allTimeRange(meta);
    const { groupBy } = filter;
    const tooMany = groupBy !== 'auto' && bucketCount(range.from, range.to, groupBy) > MAX_BUCKETS;
    changeCommonFilter({ range, groupBy: tooMany ? 'auto' : groupBy });
  }

  const revenueResult = useAdminStats(
    adminStatisticsService.getRevenue, tab === 'revenue' ? { ...toCommonQuery(filter), ...revenue } : null,
    filter.range.preset,
  );
  const label = tabs.find((item) => item.id === tab)?.label;
  const tabProps = { filter, meta, go, onShowAll: meta ? showAll : undefined };
  const filterProps = tab === 'learning' ? {
    filters: <LearningStatsFilters filters={learning} onFilters={setLearning} />,
    activeFilterCount: learning.ageBands.length + learning.storySources.length,
    onClearFilters: () => setLearning(DEFAULT_LEARNING_FILTERS),
  } : tab === 'aiSafety' ? {
    filters: <AiSafetyStatsFilters filters={aiSafety} onFilters={setAiSafety} />,
    activeFilterCount: aiSafety.scopes.length,
    onClearFilters: () => setAiSafety(DEFAULT_AI_SAFETY_FILTERS),
  } : tab === 'aiCost' ? {
    filters: <AiCostStatsFilters filters={aiCost} onFilters={setAiCost} />,
    activeFilterCount: aiCost.scopes.length,
    onClearFilters: () => setAiCost(DEFAULT_AI_COST_FILTERS),
  } : tab === 'aiErrors' ? {
    filters: <AiErrorsStatsFilters filters={aiErrors} onFilters={setAiErrors} />,
    activeFilterCount: aiErrors.scopes.length + aiErrors.steps.length + aiErrors.sources.length,
    onClearFilters: () => setAiErrors(DEFAULT_AI_ERRORS_FILTERS),
  } : tab === 'revenue' ? {
    filters: <RevenueStatsFilters filters={revenue} onFilters={setRevenue}
      planOptions={revenueResult.data?.planOptions ?? []} />,
    activeFilterCount: revenue.planIds.length + revenue.planTypes.length,
    onClearFilters: () => setRevenue(DEFAULT_REVENUE_FILTERS),
  } : tab === 'creators' ? {
    filters: <CreatorsStatsFilters filters={creators} onFilters={setCreators} />,
    activeFilterCount: creators.authorRoles.length + creators.tiers.length + creators.statuses.length,
    onClearFilters: () => setCreators((current) => ({ ...current, authorRoles: [], tiers: [], statuses: [], pageIndex: 1 })),
  } : {};

  return (
    <Page title="Thống kê">
      <div className="admin-stats-page">
        <StatsFilterBar value={filter} onChange={changeCommonFilter} meta={meta} {...filterProps} />
        <StatTabs label="Thống kê" items={[...tabs]} value={tab} onChange={(id) => setTab(id as Tab)} />
        <div role="tabpanel" aria-label={label}>
          {tab === 'overview' && <OverviewStatsTab {...tabProps} onTab={setTab} />}
          {tab === 'learning' && <LearningStatsTab {...tabProps} filters={learning} />}
          {tab === 'aiSafety' && <AiSafetyStatsTab {...tabProps} filters={aiSafety} />}
          {tab === 'aiCost' && <AiCostStatsTab {...tabProps} filters={aiCost} />}
          {tab === 'aiErrors' && <AiErrorsStatsTab {...tabProps} filters={aiErrors} />}
          {tab === 'revenue' && <RevenueStatsTab {...tabProps} {...revenueResult} filters={revenue} />}
          {tab === 'creators' && <CreatorsStatsTab {...tabProps} filters={creators} onFilters={setCreators} />}
        </div>
      </div>
    </Page>
  );
}

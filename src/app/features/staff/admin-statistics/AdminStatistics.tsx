'use client';

import { useState } from 'react';
import StatsFilterBar, { type StatsFilterValue } from '@/app/components/stats/StatsFilterBar';
import StatTabs from '@/app/components/stats/StatTabs';
import { Page } from '@/app/features/staff/ui';
import { presetRange } from '@/app/lib/statPeriods';
import { DEFAULT_REVENUE_FILTERS, RevenueStatsTab } from './RevenueStatsTab';
import { DEFAULT_USERS_FILTERS, UsersStatsTab } from './UsersStatsTab';
import { DEFAULT_CONTENT_FILTERS, ContentStatsTab } from './ContentStatsTab';
import { DEFAULT_CREDITS_FILTERS, CreditsStatsTab } from './CreditsStatsTab';
import { DEFAULT_CREATORS_FILTERS, CreatorsStatsTab } from './CreatorsStatsTab';
import { toCommonQuery } from './useAdminStats';
import '@/app/styles/features/staff/admin-statistics/AdminStatistics.css';

const tabs = [
  { id: 'revenue', label: 'Doanh thu' },
  { id: 'users', label: 'Người dùng' },
  { id: 'content', label: 'Nội dung' },
  { id: 'creators', label: 'Nhà sáng tạo' },
  { id: 'credits', label: 'Lượt AI' },
] as const;

type Tab = typeof tabs[number]['id'];
export function AdminStatistics() {
  const [filter, setFilter] = useState<StatsFilterValue>(() => ({
    range: presetRange('thisMonth'), groupBy: 'auto', compare: false,
  }));
  const [tab, setTab] = useState<Tab>('revenue');
  const [revenue, setRevenue] = useState(DEFAULT_REVENUE_FILTERS);
  const [users, setUsers] = useState(DEFAULT_USERS_FILTERS);
  const [content, setContent] = useState(DEFAULT_CONTENT_FILTERS);
  const [creators, setCreators] = useState(DEFAULT_CREATORS_FILTERS);
  const [credits, setCredits] = useState(DEFAULT_CREDITS_FILTERS);

  function changeCommonFilter(next: StatsFilterValue) {
    setFilter(next);
    setCreators((current) => current.pageIndex === 1 ? current : { ...current, pageIndex: 1 });
  }

  const common = toCommonQuery(filter);
  const label = tabs.find((item) => item.id === tab)?.label;

  return (
    <Page title="Thống kê">
      <StatsFilterBar value={filter} onChange={changeCommonFilter} />
      <StatTabs label="Thống kê" items={[...tabs]} value={tab} onChange={(id) => setTab(id as Tab)} />
      <div role="tabpanel" aria-label={label}>
        {tab === 'revenue' && <RevenueStatsTab common={common} filters={revenue} onFilters={setRevenue} />}
        {tab === 'users' && <UsersStatsTab common={common} filters={users} onFilters={setUsers} />}
        {tab === 'content' && <ContentStatsTab common={common} filters={content} onFilters={setContent} />}
        {tab === 'creators' && <CreatorsStatsTab common={common} filters={creators} onFilters={setCreators} />}
        {tab === 'credits' && <CreditsStatsTab common={common} filters={credits} onFilters={setCredits} />}
      </div>
    </Page>
  );
}

import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { CreatorStatsTable } from '@/app/features/staff/admin-statistics/CreatorStatsTable';
import PlanFreeSections from '@/app/features/staff/plan-settings/PlanFreeSections';
import { toDraft } from '@/app/features/staff/plan-settings/planSettingsDraft';
import type { AdminCreatorStatisticsRow } from '@/app/types/creatorAdmin';
import type { PlanSettings } from '@/app/types/planSettings';

const row = (over: Partial<AdminCreatorStatisticsRow>): AdminCreatorStatisticsRow => ({
  creatorUserId: 1, username: 'a', fullName: 'An', status: 'Active', tier: 'Standard', storiesCreated: 0, publishedStories: 1, views: 0,
  favorites: 0, completedReadings: 0, validReads: 0, estimatedEarningsVnd: 0, ...over,
});

it('dòng phụ huynh có nhãn và không hiện cấp; dòng nhà sáng tạo giữ nguyên', () => {
  const parent = renderToStaticMarkup(<CreatorStatsTable rows={[row({ accountRole: 'User' })]} />);
  expect(parent).toContain('Phụ huynh');
  expect(parent).toContain('<td data-label="Cấp">—</td>');
  for (const accountRole of ['ContentCreator', undefined] as const) {
    const html = renderToStaticMarkup(<CreatorStatsTable rows={[row({ accountRole })]} />);
    expect(html).not.toContain('Phụ huynh');
    expect(html).not.toContain('<td data-label="Cấp">—</td>');
  }
});

it('ô lượt gửi duyệt của phụ huynh chỉ hiện khi backend có trường này', () => {
  const html = (settings: Partial<PlanSettings>) => renderToStaticMarkup(<PlanFreeSections draft={toDraft(settings as PlanSettings)} onChange={vi.fn()} />);
  expect(html({ parentMonthlySubmitCredits: 2 })).toContain('Lượt gửi duyệt mỗi tháng của phụ huynh');
  expect(html({})).not.toContain('Lượt gửi duyệt mỗi tháng của phụ huynh');
});

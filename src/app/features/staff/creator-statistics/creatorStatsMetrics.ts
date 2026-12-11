import type { StatBreakdownRow, StatFunnelStep } from '@/app/types/adminStatistics';
import { money } from '@/app/components/stats/statFormat';
import type {
  CreatorContentStatisticsDto,
  CreatorRevenueStatisticsDto,
  CreatorStoryReadingDto,
  CreatorStoryRevenueDto,
} from '@/app/types/backendContracts';

/** API của creator trả cấp theo PlanBenefits (`PartnerCreator`), API admin trả tên enum (`Partner`): nhận cả hai. */
export function isPartnerTier(tier: string | null | undefined): boolean {
  return tier === 'PartnerCreator' || tier === 'Partner';
}

type Todo = { text: string; action?: 'my-stories' | 'account-plan' | 'content' };

export function creatorTodos({
  ready, remainingSubmitCredits, pendingReview, partnerProgress, tier,
}: Pick<CreatorContentStatisticsDto, 'ready' | 'remainingSubmitCredits' | 'pendingReview' | 'partnerProgress' | 'tier'>): Todo[] {
  const todos: Todo[] = [];
  if (ready > 0 && remainingSubmitCredits > 0) {
    todos.push({ text: `${ready} truyện đã sẵn sàng, chưa gửi duyệt`, action: 'my-stories' });
  }
  if (ready > 0 && remainingSubmitCredits === 0) {
    todos.push({ text: `Hết lượt gửi duyệt, còn ${ready} truyện chờ gửi`, action: 'account-plan' });
  }
  if (pendingReview > 0) {
    todos.push({ text: `${pendingReview} truyện đang chờ kiểm duyệt` });
  }
  if (partnerProgress.isEligible && !isPartnerTier(tier)) {
    todos.push({ text: 'Bạn đã đủ điều kiện lên nhà sáng tạo đối tác', action: 'content' });
  }
  if (!partnerProgress.isEligible) {
    const { criteria } = partnerProgress;
    todos.push({
      text: `Đạt ${criteria.filter(({ met }) => met).length}/${criteria.length} tiêu chí đối tác`,
      action: 'content',
    });
  }
  return todos;
}

export function earningsPerRead(earnings: number, reads: number): number {
  return reads === 0 ? 0 : Math.floor(earnings / reads);
}

export function earningsSubline(
  data: Pick<CreatorRevenueStatisticsDto,
    'estimatedEarningsVnd' | 'closedEarningsVnd' | 'unclosedEstimatedEarningsVnd' | 'closedThrough'>,
  periodEnd: string,
): string {
  const closedEarnings = data.closedEarningsVnd ?? 0;
  const unclosedEarnings = data.unclosedEstimatedEarningsVnd ?? data.estimatedEarningsVnd;
  if (!data.closedThrough) return 'Ước tính tới hôm nay, chưa chốt';
  if (unclosedEarnings === 0 && data.closedThrough >= periodEnd) return 'Đã chốt toàn bộ';
  return `Đã chốt ${money(closedEarnings)} · Ước tính chưa chốt ${money(unclosedEarnings)}`;
}

export function topStories(
  stories: readonly Pick<CreatorStoryReadingDto, 'storyId' | 'title' | 'validReads'>[],
): StatBreakdownRow[] {
  return stories
    .filter(({ validReads }) => validReads > 0)
    .sort((a, b) => b.validReads - a.validReads)
    .slice(0, 5)
    .map(({ storyId, title, validReads }) => ({ key: String(storyId), label: title, value: validReads, share: null }));
}

export function readingFunnel({
  views, completedReadings, validReads,
}: Pick<CreatorStoryReadingDto, 'views' | 'completedReadings' | 'validReads'>): StatFunnelStep[] {
  return [
    { key: 'views', label: 'Lượt xem', value: views },
    { key: 'completedReadings', label: 'Đọc xong', value: completedReadings },
    { key: 'validReads', label: 'Lượt hợp lệ', value: validReads },
  ];
}

export function topEarningStories(stories: readonly CreatorStoryRevenueDto[]): StatBreakdownRow[] {
  return stories
    .filter(({ estimatedEarningsVnd }) => estimatedEarningsVnd > 0)
    .sort((a, b) => b.estimatedEarningsVnd - a.estimatedEarningsVnd)
    .slice(0, 5)
    .map(({ storyId, title, estimatedEarningsVnd }) => ({
      key: String(storyId), label: title, value: estimatedEarningsVnd, share: null,
    }));
}

export function submissionOutcomes(data: CreatorContentStatisticsDto): StatBreakdownRow[] {
  return [
    { key: 'approved', label: 'Được duyệt', value: data.submissionsApproved, share: null },
    { key: 'changes', label: 'Yêu cầu sửa', value: data.submissionsChangesRequested, share: null },
    { key: 'rejected', label: 'Từ chối', value: data.submissionsRejected, share: null },
    { key: 'withdrawn', label: 'Đã rút', value: data.submissionsWithdrawn, share: null },
  ];
}

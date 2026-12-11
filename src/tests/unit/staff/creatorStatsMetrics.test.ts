import { describe, expect, it } from 'vitest';
import { creatorTodos, earningsPerRead, isPartnerTier, earningsSubline, topStories } from '@/app/features/staff/creator-statistics/creatorStatsMetrics';

const content = {
  ready: 2,
  remainingSubmitCredits: 3,
  pendingReview: 1,
  tier: 'Creator',
  partnerProgress: {
    windowStart: '2026-10-01',
    windowEnd: '2026-12-31',
    isEligible: true,
    criteria: [
      { key: 'valid_reads', current: 2, target: 1, met: true },
      { key: 'published_stories', current: 0, target: 1, met: false },
    ],
  },
};

describe('creatorTodos', () => {
  it('orders ready, pending and eligible items', () => {
    expect(creatorTodos(content)).toEqual([
      { text: '2 truyện đã sẵn sàng, chưa gửi duyệt', action: 'my-stories' },
      { text: '1 truyện đang chờ kiểm duyệt' },
      { text: 'Bạn đã đủ điều kiện lên nhà sáng tạo đối tác', action: 'content' },
    ]);
  });

  it('orders the credit limit and partner progress items', () => {
    expect(creatorTodos({
      ...content,
      remainingSubmitCredits: 0,
      pendingReview: 0,
      partnerProgress: { ...content.partnerProgress, isEligible: false },
    })).toEqual([
      { text: 'Hết lượt gửi duyệt, còn 2 truyện chờ gửi', action: 'account-plan' },
      { text: 'Đạt 1/2 tiêu chí đối tác', action: 'content' },
    ]);
  });

  it('returns no items when an eligible partner has no stories to submit or review', () => {
    expect(creatorTodos({ ...content, ready: 0, pendingReview: 0, tier: 'Partner' })).toEqual([]);
  });

  it('does not tell a partner from the creator API (PartnerCreator) to upgrade', () => {
    expect(creatorTodos({ ...content, ready: 0, pendingReview: 0, tier: 'PartnerCreator' })).toEqual([]);
  });
});

describe('isPartnerTier', () => {
  it.each([['PartnerCreator', true], ['Partner', true], ['Creator', false], ['Standard', false], ['', false], [null, false], [undefined, false]] as const)(
    'treats %s as partner: %s', (tier, expected) => {
      expect(isPartnerTier(tier)).toBe(expected);
    });
});

it.each([[10, 0, 0], [6187, 15, 412]])('calculates earnings per valid read', (earnings, reads, expected) => {
  expect(earningsPerRead(earnings, reads)).toBe(expected);
});

describe('earningsSubline', () => {
  it('shows both closed and unclosed amounts', () => {
    expect(earningsSubline({
      estimatedEarningsVnd: 250000,
      closedEarningsVnd: 200000,
      unclosedEstimatedEarningsVnd: 50000,
      closedThrough: '2026-11-20',
    }, '2026-11-30')).toBe('Đã chốt 200.000 đ · Ước tính chưa chốt 50.000 đ');
  });

  it('says fully closed when the closed period reaches period end', () => {
    expect(earningsSubline({
      estimatedEarningsVnd: 250000,
      closedEarningsVnd: 250000,
      unclosedEstimatedEarningsVnd: 0,
      closedThrough: '2026-11-30',
    }, '2026-11-30')).toBe('Đã chốt toàn bộ');
  });

  it('says the period is unclosed when closedThrough is null', () => {
    expect(earningsSubline({
      estimatedEarningsVnd: 250000,
      closedEarningsVnd: 0,
      unclosedEstimatedEarningsVnd: 250000,
      closedThrough: null,
    }, '2026-11-30')).toBe('Ước tính tới hôm nay, chưa chốt');
  });

  it('supports responses without the new closed fields', () => {
    expect(earningsSubline({ estimatedEarningsVnd: 250000 }, '2026-11-30'))
      .toBe('Ước tính tới hôm nay, chưa chốt');
  });
});

it('returns only positive reads, largest first, capped at five stories', () => {
  const stories = [1, 7, 0, 8, 4, 3, 6].map((validReads, storyId) => ({
    storyId, title: String(storyId), validReads,
  }));
  expect(topStories(stories).map(({ value }) => value)).toEqual([8, 7, 6, 4, 3]);
  expect(topStories(stories.filter(({ validReads }) => validReads <= 1)).map(({ key }) => key)).toEqual(['0']);
});

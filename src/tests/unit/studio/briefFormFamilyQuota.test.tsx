import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';
import type { UseAIStoryInputFlowResult } from '@/app/features/story-workflow/useAIStoryInputFlow';

vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  ...(await import('@/tests/unit/helpers/hookHost')).hooks,
  useMemo: (fn: () => unknown) => fn(),
  useId: () => 'test-id',
}));

const childSvc = vi.hoisted(() => ({
  getTokenQuotaForChild: vi.fn(),
  getContentCategoriesCached: vi.fn(async () => []),
}));
const paySvc = vi.hoisted(() => ({ myQuota: vi.fn() }));

vi.mock('@/app/services/childProfileService', () => ({ childProfileService: childSvc }));
vi.mock('@/app/services/paymentService', () => ({ paymentService: paySvc }));
vi.mock('@/app/services/aiStoryCreationService', () => ({
  aiStoryCreationService: { suggestElements: vi.fn(), getInputWarnings: vi.fn(async () => ({ success: true, data: { warnings: [] } })) },
}));
vi.mock('@/app/features/landing/landingIdea', () => ({ takeLandingIdea: () => null }));
vi.mock('@/app/lib/motion', () => ({ useRiseIn: () => ({ current: null }) }));

import BriefForm from '@/app/features/studio/BriefForm';

const makeFlow = (contextOver: Record<string, unknown> = {}): UseAIStoryInputFlowResult => ({
  values: {
    topic: 'Sóc nhỏ giúp bạn',
    lesson: 'Biết sẻ chia',
    genre: 'Phiêu lưu',
    charactersText: '',
    setting: '',
    targetLength: 300,
    vocabularyLevel: 'level_1',
    outputMode: 'learning',
    generationMode: 'auto',
    quizQuestionCount: 3,
  },
  context: {
    childProfileId: 0,
    childProfileIds: [11, 12],
    childNickname: 'Na, Bin',
    ageBand: 'Age_6_8',
    age: null,
    readingLevel: 1,
    maximumLength: 600,
    recommendedTargetLength: 300,
    defaultVocabularyLevel: 'level_1',
    availableVocabularyLevels: ['level_1'],
    allowedCategoryCodes: [],
    blockedCategoryCodes: [],
    allowInteractiveStories: true,
    ...contextOver,
  },
  updateValues: vi.fn(),
  submit: vi.fn(),
  isBusy: false,
  errorMessage: null,
} as unknown as UseAIStoryInputFlowResult);

describe('BriefForm quota cho truyện AI nhóm bé', () => {
  let host: ReturnType<typeof createHost>;

  beforeEach(() => {
    vi.clearAllMocks();
    childSvc.getTokenQuotaForChild.mockResolvedValue({ success: true, data: { isUnlimited: false, remaining: 3 } });
    paySvc.myQuota.mockResolvedValue({ success: true, data: { totalRemaining: 5 } });
  });
  afterEach(() => host?.unmount());

  it('không gọi /TokenQuota/child/0 khi childProfileId === 0 mà dùng childProfileIds[0]', async () => {
    const flow = makeFlow();
    host = createHost(() => <BriefForm flow={flow} locked={false} />);
    for (let i = 0; i < 4; i++) await host.settle();

    expect(childSvc.getTokenQuotaForChild).toHaveBeenCalledTimes(1);
    expect(childSvc.getTokenQuotaForChild).toHaveBeenCalledWith(11);
    expect(paySvc.myQuota).not.toHaveBeenCalled();
    expect(host.text()).toContain('Còn 3 lượt AI');
  });

  it('hiện cảnh báo hết lượt và khoá nút gửi khi remaining === 0 cho truyện nhóm bé', async () => {
    childSvc.getTokenQuotaForChild.mockResolvedValue({ success: true, data: { isUnlimited: false, remaining: 0 } });
    const flow = makeFlow();
    host = createHost(() => <BriefForm flow={flow} locked={false} />);
    for (let i = 0; i < 4; i++) await host.settle();

    expect(host.text()).toContain('Bạn đã hết lượt tạo truyện AI.');
    expect(host.button('Viết dàn ý')?.disabled).toBe(true);
  });

  it('rơi về paymentService.myQuota khi cả childProfileId và childProfileIds đều trống', async () => {
    const flow = makeFlow({ childProfileId: 0, childProfileIds: [] });
    host = createHost(() => <BriefForm flow={flow} locked={false} />);
    for (let i = 0; i < 4; i++) await host.settle();

    expect(childSvc.getTokenQuotaForChild).not.toHaveBeenCalled();
    expect(paySvc.myQuota).toHaveBeenCalledTimes(1);
    expect(host.text()).toContain('Còn 5 lượt AI');
  });
});

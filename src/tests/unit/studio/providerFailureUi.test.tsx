import { describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { UseAIStoryInputFlowResult } from '@/app/features/story-workflow/useAIStoryInputFlow';
import type { StatusSnapshot } from '@/app/features/story-workflow/generationSnapshot';

vi.mock('react', async importActual => ({ ...await importActual<typeof import('react')>(),
  useState: <T,>(initial: T) => [initial, vi.fn()] }));
const childContext = vi.hoisted(() => ({ load: vi.fn((): unknown => null) }));
vi.mock('@/app/features/studio/useChildStoryContext', () => ({ useChildStoryContext: childContext.load }));
vi.mock('@/app/lib/motion', () => ({ useRiseIn: () => null, useSwap: () => null }));
vi.mock('@/app/features/story-workflow/CreditFailureActions', () => ({
  CreditFailureActions: ({ onRetry }: { onRetry?: () => void }) => onRetry ? <button onClick={onRetry}>Thử lại</button> : <p>Không thử lại</p>,
}));
vi.mock('@/app/components/brand/Frog', () => ({ default: () => null }));
vi.mock('@/app/components/brand/PondBackdrop', () => ({ default: () => null }));
vi.mock('@/app/components/shell/AsidePane', () => ({ default: ({ children }: { children: ReactNode }) => <aside>{children}</aside> }));
vi.mock('@/app/features/studio/BriefForm', () => ({ default: () => <div data-testid="brief-form" /> }));
vi.mock('@/app/features/studio/OutlinePanel', () => ({ default: () => null }));
import { CreditFailureActions } from '@/app/features/story-workflow/CreditFailureActions';
import AiCapacityBanner from '@/app/features/studio/AiCapacityBanner';
import StageProgress from '@/app/features/studio/StageProgress';
import StudioPlan from '@/app/features/studio/StudioPlan';

type Node = ReactElement<{ children?: ReactNode; onClick?: () => unknown }>;
function nodes(node: ReactNode): Node[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as Node;
  return [element, ...nodes(element.props.children)];
}

describe('provider access failure UI', () => {
  it.each(['AI_PROVIDER_ACCESS_DENIED', 'AI_PROVIDER_CONFIGURATION_REJECTED'])('refreshes status without retrying generation for %s', async errorCode => {
    const refresh = vi.fn(); const retry = vi.fn(async () => ({ success: true, message: '' }));
    const element = StageProgress({ stage: 'outline_wait', storyId: 7, snapshot: null, errorCode, timedOut: true, onRetry: refresh, onRetryFailed: retry });
    const buttons = nodes(element).filter(n => n.type === 'button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0].props.children).toBe('Kiểm tra lại trạng thái');
    await buttons[0].props.onClick?.();
    expect(refresh).toHaveBeenCalledTimes(1); expect(retry).not.toHaveBeenCalled();
    const html = renderToStaticMarkup(element);
    expect(html).not.toContain('chưa có kết luận tác vụ thất bại');
    expect(html).toContain('không gửi yêu cầu sinh AI mới');
  });

  it('keeps generation retry available for an ordinary failure', async () => {
    const retry = vi.fn(async () => ({ success: true, message: '' }));
    const element = StageProgress({ stage: 'outline_wait', storyId: 7, snapshot: null, errorCode: 'OUTLINE_GENERATION_FAILED', onRetryFailed: retry });
    const actions = nodes(element).find(n => n.type === CreditFailureActions) as ReactElement<{ onRetry?: () => unknown }>;
    expect(renderToStaticMarkup(element)).toContain('Thử lại</button>');
    void actions.props.onRetry?.(); await Promise.resolve();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('never shows a raw error code and explains a learning step that could not be finished', () => {
    const snapshot = { outline: null, generation: { content: 'stable', stableStoryVersionId: 9 } } as never;
    const html = renderToStaticMarkup(<StageProgress stage="generating" storyId={7} snapshot={snapshot} errorCode="ALTERNATE_READING_VALIDATION_FAILED" errorSource="system" onRetryFailed={async () => ({ success: true, message: '' })} />);
    expect(html).not.toContain('Mã lỗi');
    expect(html).not.toContain('sự cố');
    expect(html).toContain('Học liệu chưa soạn xong');
    expect(html).toContain('Truyện của bạn đã viết xong và vẫn được giữ');
    expect(html).toContain('Thử lại</button>');
  });

  it('says the system redoes weak learning parts by itself while it is still running', () => {
    const snapshot = { outline: null, generation: { content: 'stable', stableStoryVersionId: 9 } } as never;
    const html = renderToStaticMarkup(<StageProgress stage="generating" storyId={7} snapshot={snapshot} />);
    expect(html).toContain('AI đang soạn học liệu');
    expect(html).toContain('hệ thống tự làm lại');
  });

  it('explains a blocked request without offering a retry', () => {
    const html = renderToStaticMarkup(<StageProgress stage="outline_wait" storyId={7} snapshot={null} errorCode="MODERATION_HARD_BLOCK" errorSource="user" />);
    expect(html).toContain('Không thử lại');
    expect(html).not.toContain('<button');
  });

  it('shows the child topic rules as readable names with counts instead of raw category codes', () => {
    const context = {
      maximumLength: 1430, defaultVocabularyLevel: 'level_2', requiredApprovalMode: 'AlwaysManual',
      interests: ['Cổ tích - Kỳ ảo'], allowedCategoryCodes: [], blockedCategoryCodes: ['WAR_CONFLICT', 'BULLYING'],
    };
    const html = renderToStaticMarkup(<StudioPlan
      flow={{ context, values: null, errorMessage: null } as unknown as UseAIStoryInputFlowResult}
      stage="brief" storyId={null} snapshot={null} errorCode={null}
      timedOut={false} statusError={null} refresh={() => {}} onOutlineApproved={() => {}} onOutlineChanged={() => {}}
      kidName="Bé An" onOpenStory={() => {}} />);
    // Chưa tải danh mục (SSR không chạy effect): dùng tên dự phòng, không hiện mã in hoa.
    expect(html).not.toContain('WAR_CONFLICT');
    expect(html).toContain('Bullying');
    expect(html).toContain('War conflict');
    expect(html).toContain('Chủ đề bị chặn');
    expect(html).toContain('class="ctx-count">2<');
    expect(html).not.toContain('Chỉ viết trong các chủ đề');
  });

  it('does not render the import existing story tab in AI story creation', () => {
    const context = {
      maximumLength: 1430, defaultVocabularyLevel: 'level_2', requiredApprovalMode: 'AlwaysManual',
      interests: [], allowedCategoryCodes: [], blockedCategoryCodes: [],
    };
    const html = renderToStaticMarkup(<StudioPlan
      flow={{ context, values: null, errorMessage: null, concurrencyLimitReached: false, isBusy: false, submit: vi.fn() } as unknown as UseAIStoryInputFlowResult}
      stage="brief" storyId={null} snapshot={null} errorCode={null}
      timedOut={false} statusError={null} refresh={() => {}} onOutlineApproved={() => {}} onOutlineChanged={() => {}}
      kidName="Bé An" onOpenStory={() => {}}
      capacity={{
        capacity: { activeCount: 1, limit: 2, canStartNewStory: true, activeStories: [{ activityMode: 'FullCreation', storyStatus: 'ContentReview', storyId: 91, title: 'Chú ếch qua cầu' }] },
        loading: false,
        error: null,
        refresh: vi.fn(),
      }} />);
    expect(html).toContain('data-testid="brief-form"');
    expect(html).toContain('Đang thực hiện 1/2 truyện AI.');
    expect(html).toContain('Chú ếch qua cầu');
    expect(html).not.toContain('Nhập truyện có sẵn');
    expect(html).not.toContain('Viết từ ý tưởng');
    expect(html).not.toContain('plan-entry');
    expect(html).not.toContain('Cách tạo truyện');
  });

  it('shows the limit the server sends, not a fixed number', () => {
    const story = (storyId: number, title: string) => ({ activityMode: 'FullCreation', storyStatus: 'ContentReview', storyId, title });
    const banner = (props: Partial<Parameters<typeof AiCapacityBanner>[0]>) => renderToStaticMarkup(
      <AiCapacityBanner capacity={null} loading={false} limitRejected={false} onRefresh={() => {}} onOpenStory={() => {}} {...props} />);

    expect(banner({ capacity: { limit: 3, activeCount: 1, canStartNewStory: true, activeStories: [story(1, 'Chú ếch')] } }))
      .toContain('Đang thực hiện 1/3 truyện AI.');
    const lowered = banner({ capacity: { limit: 1, activeCount: 2, canStartNewStory: false, activeStories: [story(1, 'Chú ếch'), story(2, 'Bạn thỏ')] } });
    for (const text of ['tối đa 1 truyện AI cùng lúc', 'Chú ếch', 'Bạn thỏ']) expect(lowered).toContain(text);
    expect(banner({ limitRejected: true })).toContain('Bạn đã đạt số truyện AI được làm cùng lúc.');
    // Admin vừa giảm giới hạn: số đã tải còn nói "được tạo thêm" nên đã cũ, không nêu số đó.
    const stale = banner({ limitRejected: true, capacity: { limit: 3, activeCount: 2, canStartNewStory: true, activeStories: [story(1, 'Chú ếch')] } });
    expect(stale).toContain('Bạn đã đạt số truyện AI được làm cùng lúc.');
    expect(stale).not.toContain('tối đa 3');
    expect(banner({ limitRejected: true, capacity: { limit: 2, activeCount: 2, canStartNewStory: false, activeStories: [] } })).toContain('tối đa 2 truyện AI cùng lúc');
  });

  it('shows a terminal sidebar state instead of endless resume text', () => {
    const html = renderToStaticMarkup(<StudioPlan
      flow={{ context: null, values: null, errorMessage: null } as UseAIStoryInputFlowResult}
      stage="outline_wait" storyId={55} snapshot={null} errorCode="AI_PROVIDER_ACCESS_DENIED"
      timedOut={false} statusError={null} refresh={() => {}} onOutlineApproved={() => {}} onOutlineChanged={() => {}}
      kidName="Bé" onOpenStory={() => {}} />);
    expect(html).toContain('Đã dừng do lỗi');
    expect(html).toContain('Truyện #55');
    expect(html).not.toContain('Đang mở lại truyện đã lưu');
  });

  describe('khung thông tin bé khi mở lại truyện đang viết', () => {
    const panel = (saved: unknown, props: Partial<Parameters<typeof StudioPlan>[0]> = {}) => {
      childContext.load.mockClear();
      childContext.load.mockReturnValueOnce(saved);
      return renderToStaticMarkup(<StudioPlan
        flow={{ context: null, values: null, errorMessage: null } as UseAIStoryInputFlowResult}
        stage="generating" storyId={905} snapshot={{ outline: { storyId: 905, childProfileId: 7 }, generation: null } as unknown as StatusSnapshot}
        errorCode={null} timedOut={false} statusError={null} refresh={() => {}} onOutlineApproved={() => {}} onOutlineChanged={() => {}}
        kidName="Bé An" onOpenStory={() => {}} {...props} />);
    };
    const saved = {
      maximumLength: 990, defaultVocabularyLevel: 'level_2', requiredApprovalMode: 'AlwaysManual',
      interests: [], allowedCategoryCodes: [], blockedCategoryCodes: ['WAR_CONFLICT'],
    };

    it('hiện giới hạn của đúng bé có truyện', () => {
      const html = panel(saved);
      expect(childContext.load).toHaveBeenCalledWith(7);
      expect(html).toContain('990 từ');
      expect(html).toContain('Chủ đề bị chặn');
      expect(html).not.toContain('Chưa có thông tin hồ sơ');
    });

    it('chưa tải được thì chỉ ghi số truyện, không báo thiếu hồ sơ', () => {
      const html = panel(null);
      expect(html).toContain('Truyện #905');
      expect(html).not.toContain('Chưa có thông tin hồ sơ');
    });

    it('bước AI lỗi thì vẫn ưu tiên báo lỗi', () => {
      const html = panel(saved, { errorCode: 'AI_PROVIDER_ACCESS_DENIED' });
      expect(html).toContain('notice err');
      expect(html).not.toContain('990 từ');
    });
  });
});

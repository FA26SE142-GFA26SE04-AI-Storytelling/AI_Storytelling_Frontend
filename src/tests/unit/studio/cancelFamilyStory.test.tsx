import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';

vi.mock('react', async (original) => ({ ...await original<typeof import('react')>(), ...(await import('@/tests/unit/helpers/hookHost')).hooks }));
const archiveStory = vi.hoisted(() => vi.fn());
vi.mock('@/app/services/aiStoryCreationService', () => ({ aiStoryCreationService: { archiveStory } }));
vi.mock('@/app/services/storyTrashService', () => ({ storyTrashService: {} }));
vi.mock('@/app/features/story-workflow/useAIStoryInputFlow', () => ({ useAIStoryInputFlow: () => ({ phase: 'idle', progress: null }) }));
vi.mock('@/app/features/story-workflow/useStoryProgressPolling', () => ({ useStoryProgressPolling: () => ({ data: null, error: null, timedOut: false, refresh: () => {} }) }));
vi.mock('@/app/features/story-workflow/generationSnapshot', async (original) => ({
  ...await original<typeof import('@/app/features/story-workflow/generationSnapshot')>(), snapshotStage: () => 'review', pipelineFailure: () => null, needsOutlineEdit: () => false,
}));
import { useStoryPipeline } from '@/app/features/studio/useStoryPipeline';
import { readFamilyAiStory, readStorySession } from '@/app/features/story-workflow/storyStudioSession';

describe('Nhớ truyện đang tạo khi rời trang', () => {
  beforeEach(() => {
    const values = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value) });
    return () => vi.unstubAllGlobals();
  });
  const open = (childId: number | null, group?: number[]) => {
    function Probe() { useStoryPipeline(1, childId, false, null, 7, group); return null; }
    createHost(() => <Probe />);
  };

  it('truyện nhiều bé được nhớ riêng, không gắn vào bé nào', () => {
    open(null, [1, 2]);
    expect(readFamilyAiStory(1)).toBe(7);
    expect(readStorySession(1, 1)).toBeNull();
  });

  it('truyện một bé vẫn nhớ theo bé như trước', () => {
    open(2);
    expect(readStorySession(1, 2)?.storyId).toBe(7);
    expect(readFamilyAiStory(1)).toBeNull();
  });
});

describe('Huỷ truyện ở bước Duyệt', () => {
  let cancel: ReturnType<typeof useStoryPipeline>['cancel'];
  beforeEach(() => {
    function Probe() { cancel = useStoryPipeline(1, null, false, null, 7, [1, 2]).cancel; return null; }
    createHost(() => <Probe />);
  });

  it('truyện đang giao cho bé: nói rõ phải thu hồi trước', async () => {
    const message = 'Truyện đang được giao cho bé. Thu hồi quyền đọc của các bé rồi huỷ truyện.';
    archiveStory.mockResolvedValue({ success: false, status: 409, message, errors: ['FAMILY_STORY_DELIVERED'], data: null });
    expect((await cancel()).message).toBe(message);
  });

  it('lỗi 409 khác vẫn hướng dẫn huỷ ở bước Duyệt', async () => {
    archiveStory.mockResolvedValue({ success: false, status: 409, message: 'INVALID_STORY_STATUS', data: null });
    expect((await cancel()).message).toContain('huỷ khi truyện tới bước Duyệt');
  });
});

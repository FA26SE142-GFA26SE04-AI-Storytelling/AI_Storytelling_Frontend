import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';
import type { StoryAiBudgetDto } from '@/app/types/aiStory';

vi.mock('react', async (original) => ({ ...await original<typeof import('react')>(), ...(await import('@/tests/unit/helpers/hookHost')).hooks }));
const get = vi.hoisted(() => vi.fn());
vi.mock('@/app/services/storyAiBudgetService', () => ({ storyAiBudgetService: { get, topUp: vi.fn() } }));
import { creditNote, failureSourceNote, useStoryAiBudget } from '@/app/features/story-workflow/useStoryAiBudget';

const budget = (patch: Partial<StoryAiBudgetDto> = {}): StoryAiBudgetDto => ({
  hasBudget: true, budgetTokens: 250000, usedTokens: 0, usedPercent: 0, exhausted: false, refundOnAbandon: true, ...patch,
});

describe('creditNote', () => {
  it.each([
    ['API lỗi', null, true, 'Lượt này có thể không được hoàn lại.'],
    ['chưa tải xong', null, false, null],
    ['không còn giữ lượt', budget({ hasBudget: false }), false, null],
    ['được trả lượt', budget(), false, 'Bạn sẽ được trả lại 1 lượt.'],
    ['được trả lượt có hạn dùng', budget({ refundUsableUntil: new Date(2026, 11, 23, 9, 5).toISOString() }), false, 'Bạn sẽ được trả lại 1 lượt, dùng được đến 09:05 ngày 23/12/2026.'],
    ['không được trả lượt', budget({ refundOnAbandon: false }), false, 'Lượt này sẽ không được hoàn lại.'],
  ] as const)('%s', (_name, value, failed, expected) => expect(creditNote(value, failed)).toBe(expected));
});

describe('failureSourceNote', () => {
  it('nói đúng lỗi do ai', () => {
    for (const source of ['system', 'unknown'] as const) {
      expect(failureSourceNote(source, budget())).toContain('sự cố của hệ thống');
      expect(failureSourceNote(source, budget({ hasBudget: false }))).toBeNull();
      expect(failureSourceNote(source, null)).toBeNull();
    }
    expect(failureSourceNote('user', null)).toContain('chưa phù hợp với trẻ');
    expect(failureSourceNote(undefined, budget())).toBeNull();
  });
});

describe('useStoryAiBudget', () => {
  let props: { storyId: number | null; enabled: boolean };
  let result: ReturnType<typeof useStoryAiBudget>;
  function Probe() { result = useStoryAiBudget(props.storyId, props.enabled); return null; }
  const mount = () => createHost(() => <Probe />);

  beforeEach(() => { get.mockReset(); });
  let host: ReturnType<typeof createHost>;
  afterEach(() => host.unmount());

  it('không gọi API khi chưa bật hoặc chưa có truyện', () => {
    props = { storyId: 7, enabled: false };
    host = mount();
    props = { storyId: null, enabled: true };
    host.render();
    expect(get).not.toHaveBeenCalled();
  });

  it('tải ngân sách, và bỏ dữ liệu cũ khi đổi truyện', async () => {
    get.mockResolvedValue({ success: true, data: budget() });
    props = { storyId: 7, enabled: true };
    host = mount();
    await host.settle();
    expect(result.budget?.hasBudget).toBe(true);
    get.mockReturnValue(new Promise(() => {}));
    props = { storyId: 8, enabled: true };
    host.render();
    expect(result.budget).toBeNull();
  });

  it('API lỗi thì báo failed', async () => {
    get.mockResolvedValue({ success: false, data: null });
    props = { storyId: 7, enabled: true };
    host = mount();
    await host.settle();
    expect([result.budget, result.failed]).toEqual([null, true]);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import SavedInputReviewCard from '@/app/features/staff/SavedInputReviewCard';

// Chạy useState/useEffect đồng bộ trong Node để kiểm tra khung sau khi server trả lời.
const host = vi.hoisted(() => {
  type Slot = { value?: unknown; deps?: readonly unknown[] };
  const slots: Slot[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  return {
    getSavedInputReview: vi.fn(),
    begin() { cursor = 0; effects = []; },
    commit() { effects.forEach((effect) => effect()); },
    reset() { slots.length = 0; },
    useState<T>(initial: T) {
      const index = cursor++;
      slots[index] ??= { value: initial };
      return [slots[index].value as T, (next: T | ((current: T) => T)) => {
        slots[index].value = typeof next === 'function' ? (next as (current: T) => T)(slots[index].value as T) : next;
      }] as const;
    },
    useEffect(effect: () => unknown, deps?: readonly unknown[]) {
      const index = cursor++;
      const previous = slots[index]?.deps;
      if (previous && deps?.every((value, i) => Object.is(value, previous[i]))) return;
      slots[index] = { deps };
      effects.push(effect);
    },
  };
});

vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useState: host.useState,
  useEffect: host.useEffect,
}));
vi.mock('@/app/services/moderationService', () => ({
  moderationService: { getSavedInputReview: host.getSavedInputReview, updateSavedInputReview: vi.fn() },
}));

function render(): string {
  host.begin();
  const html = renderToStaticMarkup(<>{SavedInputReviewCard({ storyId: 124 })}</>);
  host.commit();
  return html;
}

async function renderAfterLoad(response: object): Promise<string> {
  host.getSavedInputReview.mockResolvedValue(response);
  render();
  await new Promise((resolve) => setTimeout(resolve, 0));
  return render();
}

beforeEach(() => host.reset());
afterEach(() => vi.clearAllMocks());

describe('SavedInputReviewCard khi truyện chưa bị gỡ và khóa', () => {
  it('hiện hướng dẫn khi nào dùng được thay cho lỗi đỏ', async () => {
    const html = await renderAfterLoad({
      success: false, status: 400, data: null,
      message: 'Truyện này chưa bị gỡ và khóa.', errors: ['IDEA_REUSE_STORY_NOT_LOCKED'],
    });
    expect(html).toContain('Chưa cần đánh giá lúc này');
    expect(html).toContain('Gỡ truyện vi phạm &amp; khóa');
    expect(html).toContain('Hồ sơ gỡ truyện');
    expect(html).toContain('role="status"');
    expect(html).not.toContain('notice err');
    expect(html).not.toContain('role="alert"');
    expect(html).not.toContain('Tải lại');
  });

  it('vẫn báo lỗi đỏ và cho tải lại với lỗi khác', async () => {
    const html = await renderAfterLoad({
      success: false, status: 503, data: null, message: 'Dịch vụ tạm thời không phản hồi.', errors: null,
    });
    expect(html).toContain('notice err');
    expect(html).toContain('Dịch vụ tạm thời không phản hồi.');
    expect(html).toContain('Tải lại');
    expect(html).not.toContain('Chưa cần đánh giá lúc này');
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiResponse } from '@/app/types/auth';
import type { ValidationResultDto } from '@/app/types/aiStory';
import type { StoryReviewBundle } from '@/app/features/story-workflow/storyReviewBundle';

const host = vi.hoisted(() => {
  const slots: { value: unknown }[] = [];
  let cursor = 0;
  let mounted = false;
  return {
    begin() { cursor = 0; },
    reset() { slots.length = 0; mounted = false; },
    useState<T>(initial: T) {
      const slot = slots[cursor++] ??= { value: initial };
      return [slot.value as T, (value: T) => { slot.value = value; }] as const;
    },
    useRef<T>(initial: T) {
      const slot = slots[cursor++] ??= { value: { current: initial } };
      return slot.value as { current: T };
    },
    useEffect(effect: () => void) {
      if (mounted) return;
      mounted = true;
      effect();
    },
    load: vi.fn(),
    validate: vi.fn(),
  };
});

vi.mock('react', () => ({
  useState: host.useState, useRef: host.useRef, useEffect: host.useEffect, useCallback: (fn: unknown) => fn,
}));
vi.mock('@/app/services/aiStoryCreationService', () => ({ aiStoryCreationService: { validateReview: host.validate } }));
vi.mock('@/app/features/story-workflow/storyReviewBundle', async importOriginal => ({
  ...await importOriginal<typeof import('@/app/features/story-workflow/storyReviewBundle')>(),
  loadStoryReviewBundle: host.load,
}));

import { useStoryReview } from '@/app/features/story-workflow/useStoryReview';
import { checkRows } from '@/app/features/review/ValidationChecks';

const bundle = { summary: { storyVersionId: 1, outputMode: 'learning', canEdit: true } } as unknown as StoryReviewBundle;
const result = (canApprove: boolean): ApiResponse<ValidationResultDto> => ({
  success: true, message: '', data: { canApprove, checks: [{ name: 'quiz_valid', passed: canApprove }], issues: [] },
});

const RenderReview = () => { host.begin(); return useStoryReview(7); };
async function ready() {
  RenderReview();
  await vi.waitFor(() => expect(RenderReview().busy).toBe(false));
  return RenderReview();
}

beforeEach(() => {
  host.reset();
  host.load.mockReset().mockResolvedValue(bundle);
  host.validate.mockReset();
});

describe('review validation', () => {
  it('loads validation once the bundle has loaded', async () => {
    host.validate.mockResolvedValueOnce(result(true));
    await ready();
    await vi.waitFor(() => expect(RenderReview().validation?.canApprove).toBe(true));
    expect(host.validate).toHaveBeenCalledExactlyOnceWith(7, expect.any(AbortSignal));
  });

  it('reloads validation after the content changes', async () => {
    host.validate.mockResolvedValueOnce(result(false)).mockResolvedValueOnce(result(true));
    const review = await ready();
    await vi.waitFor(() => expect(RenderReview().validation?.canApprove).toBe(false));
    await review.refresh();
    await vi.waitFor(() => expect(RenderReview().validation?.canApprove).toBe(true));
    expect(host.validate).toHaveBeenCalledTimes(2);
  });

  it('drops a stale result when a newer validation was requested', async () => {
    const first = Promise.withResolvers<ApiResponse<ValidationResultDto>>();
    host.validate.mockReturnValueOnce(first.promise).mockResolvedValueOnce(result(true));
    const review = await ready();
    await review.refresh();
    await vi.waitFor(() => expect(RenderReview().validation?.canApprove).toBe(true));
    first.resolve(result(false));
    await Promise.resolve();
    expect(RenderReview().validation?.canApprove).toBe(true);
    expect(RenderReview().validating).toBe(false);
  });

  it('reports a failed validation without blocking the review', async () => {
    host.validate.mockResolvedValueOnce({ success: false, status: 500, message: 'x', data: null });
    await ready();
    await vi.waitFor(() => expect(RenderReview().validationError).toContain('Chưa kiểm tra được'));
    expect(RenderReview()).toMatchObject({ busy: false, validation: null });
  });
});

describe('checkRows', () => {
  it('translates names, hides not-applicable checks and explains failures', () => {
    const rows = checkRows({
      canApprove: false,
      checks: [
        { name: 'quiz_valid', passed: false, message: 'Còn thiếu dạng câu hỏi' },
        { name: 'listening_valid', passed: true, message: 'Không áp dụng' },
        { name: 'readability_valid', passed: false, message: 'FKGL: grade=9.00' },
        { name: 'listening_reviewed', passed: false, message: 'Chờ người duyệt xác nhận' },
      ],
      issues: ['Truyện chưa đủ dễ đọc cho trình độ đọc 2: câu dài.'],
    });
    expect(rows.map(r => r.label)).toEqual(['Câu hỏi đọc hiểu', 'Độ dễ đọc', 'Xác nhận tương tác khi nghe']);
    expect(rows[0].reason).toBe('Còn thiếu dạng câu hỏi');
    expect(rows[1].reason).toContain('chưa đủ dễ đọc');
    expect(rows[2].warn).toBe(true);
  });
});

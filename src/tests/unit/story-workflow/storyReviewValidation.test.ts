import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ApiResponse } from '@/app/types/auth';
import type { ListeningReviewDto, ValidationResultDto } from '@/app/types/aiStory';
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
    updateListening: vi.fn(),
    skipListening: vi.fn(),
    restoreListening: vi.fn(),
  };
});

vi.mock('react', () => ({
  useState: host.useState, useRef: host.useRef, useEffect: host.useEffect, useCallback: (fn: unknown) => fn,
}));
vi.mock('@/app/lib/toast', () => ({ showToast: vi.fn() }));
vi.mock('@/app/services/aiStoryCreationService', () => ({ aiStoryCreationService: { validateReview: host.validate, updateListeningInteraction: host.updateListening, skipListeningType: host.skipListening, restoreListeningType: host.restoreListening } }));
vi.mock('@/app/features/story-workflow/storyReviewBundle', async importOriginal => ({
  ...await importOriginal<typeof import('@/app/features/story-workflow/storyReviewBundle')>(),
  loadStoryReviewBundle: host.load,
}));

import { useStoryReview } from '@/app/features/story-workflow/useStoryReview';
import { checkRows, outdatedParts, OutdatedNotice, tabProblems } from '@/app/features/review/ValidationChecks';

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
  host.updateListening.mockReset();
  host.skipListening.mockReset();
  host.restoreListening.mockReset();
});

describe('review validation', () => {
  it('saves the selected interaction and replaces the previous confirmation with the server result', async () => {
    const listening = { storyId: 7, versionId: 1, required: true, reviewed: true, items: [], plan: [], issues: [] };
    host.load.mockResolvedValueOnce({ ...bundle, listening });
    host.validate.mockResolvedValue(result(true));
    const review = await ready();
    const saved = vi.fn();
    const input = { versionId: 1, prompt: 'Bạn nghĩ sao?' };
    host.updateListening.mockResolvedValueOnce({ success: true, data: { ...listening, reviewed: false } });
    await review.saveListening(22, input, saved);
    expect(host.updateListening).toHaveBeenCalledExactlyOnceWith(7, 22, input, expect.any(AbortSignal));
    expect(RenderReview().bundle?.listening?.reviewed).toBe(false);
    expect(saved).toHaveBeenCalledOnce();
    expect(host.validate).toHaveBeenCalledTimes(2);
  });

  it('skips and restores an activity with the server result and checks the story again', async () => {
    const listening = { storyId: 7, versionId: 1, required: true, reviewed: true, items: [], plan: [], issues: [], skipped: [] };
    const skipped = [{ targetAge: 9, type: 'WhatIf', hasContent: true }];
    host.load.mockResolvedValueOnce({ ...bundle, listening });
    host.validate.mockResolvedValue(result(true));
    const review = await ready();
    host.skipListening.mockResolvedValueOnce({ success: true, data: { ...listening, reviewed: false, skipped } });
    await review.setListeningSkipped('WhatIf', 9, true);
    expect(host.skipListening).toHaveBeenCalledExactlyOnceWith(7, 'WhatIf', { versionId: 1, targetAge: 9 }, expect.any(AbortSignal));
    expect(RenderReview().bundle?.listening).toMatchObject({ reviewed: false, skipped });
    expect(host.validate).toHaveBeenCalledTimes(2);

    host.restoreListening.mockResolvedValueOnce({ success: false, message: 'Không khôi phục được', data: null });
    await RenderReview().setListeningSkipped('WhatIf', 9, false);
    expect(RenderReview().error).toBe('Không khôi phục được');
    expect(RenderReview().bundle?.listening?.skipped).toEqual(skipped);
    host.restoreListening.mockResolvedValueOnce({ success: true, data: { ...listening, reviewed: false } });
    await RenderReview().setListeningSkipped('WhatIf', 9, false);
    expect(RenderReview().bundle?.listening?.skipped).toEqual([]);
  });

  it('keeps the editor open on stale versions and rejected changes', async () => {
    host.load.mockResolvedValueOnce({ ...bundle, listening: { versionId: 1, reviewed: true } });
    host.validate.mockResolvedValue(result(true));
    const review = await ready();
    const saved = vi.fn();
    await review.saveListening(22, { versionId: 2, prompt: 'Sai bản' }, saved);
    expect(host.updateListening).not.toHaveBeenCalled();
    host.updateListening.mockResolvedValueOnce({ success: false, message: 'Câu không hợp lệ', data: null });
    await review.saveListening(22, { versionId: 1, prompt: 'Thử lại' }, saved);
    expect(RenderReview().error).toBe('Câu không hợp lệ');
    expect(RenderReview().bundle?.listening?.reviewed).toBe(true);
    expect(saved).not.toHaveBeenCalled();
  });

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

describe('tabProblems', () => {
  const check = (name: string, passed: boolean, message = '') => ({ name, passed, message });
  const result = (...checks: ReturnType<typeof check>[]) => ({ canApprove: false, checks, issues: [] });

  it('đưa từng mục chưa đạt về đúng tab, tab đạt thì không có nhãn', () => {
    const tabs = tabProblems(result(
      check('story_complete', true), check('safety_passed', false), check('vocabulary_valid', true),
      check('quiz_valid', false, 'Còn thiếu dạng câu hỏi'), check('listening_valid', true), check('listening_reviewed', false),
    ), { vocabulary: 0, quiz: 0 });
    expect(tabs.story).toMatchObject({ label: 'Chưa đạt', tone: 'flag' });
    expect(tabs.vocabulary).toBeUndefined();
    expect(tabs.quiz).toMatchObject({ label: 'Chưa đạt', why: 'Câu hỏi đọc hiểu: Còn thiếu dạng câu hỏi' });
    expect(tabs.listening).toMatchObject({ label: 'Chờ xác nhận', tone: 'wait' });
  });

  it('báo số mục cần xem lại ngay cả khi chưa có kết quả kiểm tra', () => {
    const tabs = tabProblems(null, { vocabulary: 1, quiz: 0 });
    expect(tabs.vocabulary).toMatchObject({ label: '1 cần xem lại', tone: 'flag' });
    expect(tabs.quiz).toBeUndefined();
  });

  it('bỏ qua mục không áp dụng', () => {
    expect(tabProblems(result(check('listening_reviewed', false, 'Không áp dụng')), { vocabulary: 0, quiz: 0 })).toEqual({});
  });
});

describe('outdatedParts', () => {
  const listening = {
    items: [{ type: 'FindDetail', isStale: true }, { type: 'TrueFalse', isStale: false }],
    ageSets: [{ targetAge: 7, items: [{ type: 'FindDetail', isStale: true }] }],
  } as unknown as ListeningReviewDto;

  it('gộp tương tác lỗi thời theo loại, kèm từ vựng và câu hỏi cần xem lại', () => {
    const parts = outdatedParts(listening, { vocabulary: 2, quiz: 0 });
    expect(parts.map(part => part.tab)).toEqual(['listening', 'vocabulary']);
    expect(parts[0].label.split(',')).toHaveLength(1);
    expect(outdatedParts(null, { vocabulary: 0, quiz: 0 })).toEqual([]);
  });

  it('không nhắc phần của tab đang mở', () => {
    const parts = outdatedParts(listening, { vocabulary: 0, quiz: 0 });
    expect(OutdatedNotice({ parts, tab: 'story', onGo: () => {} })).not.toBeNull();
    expect(OutdatedNotice({ parts, tab: 'listening', onGo: () => {} })).toBeNull();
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

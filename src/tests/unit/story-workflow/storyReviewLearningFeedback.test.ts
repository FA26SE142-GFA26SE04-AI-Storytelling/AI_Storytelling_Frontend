import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArtifactGenerationResultDto } from '@/app/types/aiStory';
import type { ApiResponse } from '@/app/types/auth';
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
    generate: vi.fn(),
    load: vi.fn(),
    regenerate: vi.fn(),
    proposal: vi.fn(),
    discard: vi.fn(),
  };
});

vi.mock('react', () => ({
  useState: host.useState, useRef: host.useRef, useEffect: host.useEffect, useCallback: (fn: unknown) => fn,
}));
vi.mock('@/app/services/aiStoryCreationService', () => ({ aiStoryCreationService: {
  generateArtifacts: host.generate, regenerateReviewArtifact: host.regenerate, regenerateListening: host.regenerate, getProposal: host.proposal, discardProposal: host.discard,
} }));
vi.mock('@/app/features/story-workflow/storyReviewBundle', async importOriginal => ({
  ...await importOriginal<typeof import('@/app/features/story-workflow/storyReviewBundle')>(),
  loadStoryReviewBundle: host.load,
}));

import { useStoryReview } from '@/app/features/story-workflow/useStoryReview';

function bundle(listeningReady: boolean): StoryReviewBundle {
  return {
    summary: { storyVersionId: 103, outputMode: 'learning', canEdit: true },
    vocabulary: { items: [{}] },
    quiz: { items: [{}] },
    listening: {
      required: true,
      plan: [{ type: 'Checkpoint', count: 1 }],
      items: listeningReady ? [{ type: 'Checkpoint' }] : [],
      issues: [],
    },
  } as unknown as StoryReviewBundle;
}

const generated: ApiResponse<ArtifactGenerationResultDto> = {
  success: true,
  message: '',
  data: { storyId: 89, storyVersionId: 103, vocabularyCount: 0, quizCount: 0, listeningCount: 1, success: true, message: '' },
};

function RenderReviewHook() {
  host.begin();
  return useStoryReview(89, 'creator');
}

async function ready() {
  RenderReviewHook();
  await vi.waitFor(() => expect(RenderReviewHook().busy).toBe(false));
  return RenderReviewHook();
}

beforeEach(() => {
  host.reset();
  host.load.mockReset().mockResolvedValueOnce(bundle(false));
  host.generate.mockReset();
});

describe('số lần sinh lại', () => {
  const counter = (used: number) => ({ used, limit: 3, remaining: 3 - used });
  const counted = (used: number) => {
    const value = bundle(true);
    Object.assign(value.vocabulary, { regeneration: counter(used) });
    Object.assign(value.listening!, { regenerations: [{ type: 'Checkpoint', targetAge: 7, ...counter(used) }, { type: 'Checkpoint', targetAge: 8, ...counter(0) }] });
    return value;
  };
  beforeEach(() => {
    host.load.mockReset().mockResolvedValueOnce(counted(1));
    host.regenerate.mockReset().mockResolvedValue({ success: true, message: '', data: { proposalId: 'p1' } });
    host.proposal.mockReset().mockResolvedValue({ success: true, message: '', data: { proposalId: 'p1' } });
    host.discard.mockReset().mockResolvedValue({ success: true, message: '', data: { success: true, message: '' } });
  });

  it('giảm ngay khi có đề xuất và không tăng lại khi bỏ đề xuất', async () => {
    await (await ready()).regenerateArtifact('vocabulary');
    expect(RenderReviewHook().proposal).toMatchObject({ proposalId: 'p1' });
    expect(RenderReviewHook().bundle?.vocabulary.regeneration).toEqual(counter(2));
    host.load.mockResolvedValueOnce(counted(2));
    await RenderReviewHook().decideProposal(false);
    expect(RenderReviewHook().proposal).toBeNull();
    expect(RenderReviewHook().bundle?.vocabulary.regeneration).toEqual(counter(2));
  });

  it('tương tác nghe chỉ giảm đúng loại và tuổi', async () => {
    await (await ready()).regenerateListening('Checkpoint', 7);
    expect(RenderReviewHook().bundle?.listening?.regenerations?.map(x => x.remaining)).toEqual([1, 3]);
  });

  it('hết lần: hiện câu tiếng Việt không kèm mã, số không đổi', async () => {
    host.regenerate.mockResolvedValue({ success: false, status: 409, message: 'REGENERATION_LIMIT_REACHED: đã dùng hết 3 lần sinh lại từ vựng miễn phí của truyện này.' });
    await (await ready()).regenerateArtifact('vocabulary');
    expect(RenderReviewHook().error).toBe('Đã dùng hết 3 lần sinh lại từ vựng miễn phí của truyện này.');
    expect(RenderReviewHook().bundle?.vocabulary.regeneration).toEqual(counter(1));
  });
});

describe('missing learning feedback', () => {
  it('shows pending until the updated draft arrives and blocks duplicate requests', async () => {
    const review = await ready();
    const request = Promise.withResolvers<ApiResponse<ArtifactGenerationResultDto>>();
    const refreshed = Promise.withResolvers<StoryReviewBundle>();
    host.generate.mockReturnValueOnce(request.promise);
    host.load.mockReturnValueOnce(refreshed.promise);

    const generation = review.generateMissingLearning();
    expect(RenderReviewHook()).toMatchObject({ busy: true, learningFeedback: { tone: 'pending' } });
    await RenderReviewHook().generateMissingLearning();
    expect(host.generate).toHaveBeenCalledExactlyOnceWith(89, {
      storyVersionId: 103, includeVocabulary: false, includeQuiz: false, includeListening: true, missingListeningOnly: true, skipListening: [],
    }, expect.any(AbortSignal));

    request.resolve(generated);
    await vi.waitFor(() => expect(host.load).toHaveBeenCalledTimes(2));
    expect(RenderReviewHook().learningFeedback?.tone).toBe('pending');
    refreshed.resolve(bundle(true));
    await generation;
    expect(RenderReviewHook()).toMatchObject({ busy: false, learningFeedback: { tone: 'ok' } });
  });

  it('shows a warning when generation succeeds but the refreshed bundle is still incomplete', async () => {
    const review = await ready();
    host.generate.mockResolvedValueOnce(generated);
    host.load.mockResolvedValueOnce(bundle(false));
    await review.generateMissingLearning();
    expect(RenderReviewHook()).toMatchObject({ busy: false, learningFeedback: { tone: 'warn' } });
  });

  it('reports a rejected generation next to its action', async () => {
    const review = await ready();
    host.generate.mockResolvedValueOnce({ success: false, status: 429, message: 'Đã đạt giới hạn AI.', data: null });
    await review.generateMissingLearning();
    expect(RenderReviewHook()).toMatchObject({
      busy: false,
      learningFeedback: { tone: 'err', message: 'Chưa hoàn tất tạo học liệu. Đã đạt giới hạn AI.' },
    });
  });

  it('distinguishes a failed reload from a failed generation', async () => {
    const review = await ready();
    host.generate.mockResolvedValueOnce(generated);
    host.load.mockRejectedValueOnce(new Error('GET failed'));
    await review.generateMissingLearning();
    expect(RenderReviewHook().learningFeedback).toMatchObject({ tone: 'warn', message: expect.stringContaining('chưa tải được') });
  });
});

describe('missing learning is generated one part per request', () => {
  const step = (data: Partial<ArtifactGenerationResultDto> = {}): ApiResponse<ArtifactGenerationResultDto> => ({ ...generated, data: { ...generated.data!, ...data } });
  const requests = () => host.generate.mock.calls.map(([, input]) => input);

  it('repeats listening until nothing remains and reloads once', async () => {
    const review = await ready();
    host.generate.mockResolvedValueOnce(step({ listeningRemaining: 2 })).mockResolvedValueOnce(step({ listeningRemaining: 1 })).mockResolvedValueOnce(step({ listeningRemaining: 0 }));
    host.load.mockResolvedValueOnce(bundle(true));
    await review.generateMissingLearning();
    expect(requests()).toHaveLength(3);
    expect(host.load).toHaveBeenCalledTimes(2);
    expect(RenderReviewHook()).toMatchObject({ busy: false, learningFeedback: { tone: 'ok' } });
  });

  it('asks for vocabulary, quiz and listening in separate requests, in that order', async () => {
    const empty = bundle(false);
    host.load.mockReset().mockResolvedValueOnce({ ...empty, vocabulary: { items: [] }, quiz: { items: [] } });
    const review = await ready();
    host.generate.mockResolvedValue(step({ listeningRemaining: 0 }));
    host.load.mockResolvedValueOnce(bundle(true));
    await review.generateMissingLearning();
    expect(requests()).toEqual([
      { storyVersionId: 103, includeVocabulary: true, includeQuiz: false, includeListening: false },
      { storyVersionId: 103, includeVocabulary: false, includeQuiz: true, includeListening: false },
      { storyVersionId: 103, includeVocabulary: false, includeQuiz: false, includeListening: true, missingListeningOnly: true, skipListening: [] },
    ]);
  });

  it('stops with a warning when the remaining count does not go down', async () => {
    const review = await ready();
    host.generate.mockResolvedValue(step({ listeningRemaining: 2 }));
    host.load.mockResolvedValueOnce(bundle(false));
    await review.generateMissingLearning();
    expect(requests()).toHaveLength(2);
    expect(RenderReviewHook()).toMatchObject({ busy: false, learningFeedback: { tone: 'warn' } });
  });

  it('calls an older server once when it does not report the remaining count', async () => {
    const review = await ready();
    host.generate.mockResolvedValue(generated);
    host.load.mockResolvedValueOnce(bundle(true));
    await review.generateMissingLearning();
    expect(requests()).toHaveLength(1);
    expect(RenderReviewHook().learningFeedback?.tone).toBe('ok');
  });

  it('never sends more than 12 listening requests', async () => {
    const review = await ready();
    let remaining = 50;
    host.generate.mockImplementation(async () => step({ listeningRemaining: --remaining }));
    host.load.mockResolvedValueOnce(bundle(false));
    await review.generateMissingLearning();
    expect(requests()).toHaveLength(12);
  });

  it.each([['the reload works', true], ['the reload also fails', false]])('keeps finished parts after a later failure when %s', async (_name, reloads) => {
    const review = await ready();
    host.generate.mockResolvedValueOnce(step({ listeningRemaining: 1 }))
      .mockResolvedValueOnce({ success: false, status: 0, message: 'Mất kết nối.', data: null });
    if (reloads) host.load.mockResolvedValueOnce(bundle(false)); else host.load.mockRejectedValueOnce(new Error('GET failed'));
    await review.generateMissingLearning();
    expect(host.load).toHaveBeenCalledTimes(2);
    expect(RenderReviewHook()).toMatchObject({ busy: false, learningFeedback: {
      tone: 'err', message: 'Chưa hoàn tất tạo học liệu. Mất kết nối. Các phần đã tạo xong vẫn được giữ; bấm lại để làm tiếp.',
    } });
  });

  const failure = (type: string, listeningRemaining: number, targetAge = 8) => step({
    listeningCount: 0, listeningRemaining, listeningFailed: { type, targetAge, message: `AI chưa tạo được tương tác “${type}”.` },
  });

  it('skips a failed listening type, keeps going and names it at the end', async () => {
    const review = await ready();
    host.generate.mockResolvedValueOnce(failure('InferenceQuestion', 1)).mockResolvedValueOnce(step({ listeningRemaining: 0 }));
    host.load.mockResolvedValueOnce(bundle(false));
    await review.generateMissingLearning();
    expect(requests().map(input => input.skipListening)).toEqual([[], [{ type: 'InferenceQuestion', targetAge: 8 }]]);
    expect(host.load).toHaveBeenCalledTimes(2);
    expect(RenderReviewHook()).toMatchObject({ busy: false, learningFeedback: {
      tone: 'warn', message: 'AI chưa tạo được tương tác “InferenceQuestion”. Các phần đã tạo xong vẫn được giữ.',
    } });
  });

  it('lists every failed listening type once', async () => {
    const review = await ready();
    host.generate.mockResolvedValueOnce(failure('InferenceQuestion', 3)).mockResolvedValueOnce(failure('CauseEffect', 2))
      .mockResolvedValueOnce(failure('CauseEffect', 1, 7)).mockResolvedValueOnce(step({ listeningRemaining: 0 }));
    host.load.mockResolvedValueOnce(bundle(false));
    await review.generateMissingLearning();
    expect(requests()).toHaveLength(4);
    expect(RenderReviewHook().learningFeedback).toEqual({ tone: 'warn',
      message: 'AI chưa tạo được 2 tương tác: “Suy luận từ chi tiết”, “Nối nguyên nhân và kết quả”. Các phần đã tạo xong vẫn được giữ; bấm lại để thử tiếp.' });
  });

  it('does not claim success or kept parts when the only type fails', async () => {
    const review = await ready();
    host.generate.mockResolvedValueOnce(failure('InferenceQuestion', 0));
    host.load.mockResolvedValueOnce(bundle(false));
    await review.generateMissingLearning();
    expect(requests()).toHaveLength(1);
    expect(RenderReviewHook().learningFeedback).toEqual({ tone: 'warn', message: 'AI chưa tạo được tương tác “InferenceQuestion”.' });
  });

  it('omits kept parts when several types fail and none is created', async () => {
    const review = await ready();
    host.generate.mockResolvedValueOnce(failure('InferenceQuestion', 1)).mockResolvedValueOnce(failure('CauseEffect', 0));
    host.load.mockResolvedValueOnce(bundle(false));
    await review.generateMissingLearning();
    expect(RenderReviewHook().learningFeedback?.message)
      .toBe('AI chưa tạo được 2 tương tác: “Suy luận từ chi tiết”, “Nối nguyên nhân và kết quả”. Bấm lại để thử tiếp.');
  });

  it('stops on a connection error even after a skipped type', async () => {
    const review = await ready();
    host.generate.mockResolvedValueOnce(failure('InferenceQuestion', 2))
      .mockResolvedValueOnce({ success: false, status: 0, message: 'Mất kết nối.', data: null });
    await review.generateMissingLearning();
    expect(requests()).toHaveLength(2);
    expect(RenderReviewHook().learningFeedback).toEqual({ tone: 'err', message: 'Chưa hoàn tất tạo học liệu. Mất kết nối.' });
  });

  it('tells how many parts remain while waiting', async () => {
    const review = await ready();
    const second = Promise.withResolvers<ApiResponse<ArtifactGenerationResultDto>>();
    host.generate.mockResolvedValueOnce(step({ listeningRemaining: 3 })).mockReturnValueOnce(second.promise);
    host.load.mockResolvedValueOnce(bundle(true));
    const generation = review.generateMissingLearning();
    expect(RenderReviewHook().learningFeedback).toEqual({ tone: 'pending', message: 'Đang tạo tương tác khi nghe…' });
    await vi.waitFor(() => expect(requests()).toHaveLength(2));
    expect(RenderReviewHook().learningFeedback).toEqual({ tone: 'pending', message: 'Đang tạo tương tác khi nghe, còn 3 phần…' });
    second.resolve(step({ listeningRemaining: 0 }));
    await generation;
  });
});

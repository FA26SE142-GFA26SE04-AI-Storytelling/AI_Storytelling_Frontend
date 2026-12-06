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
  };
});

vi.mock('react', () => ({
  useState: host.useState, useRef: host.useRef, useEffect: host.useEffect, useCallback: (fn: unknown) => fn,
}));
vi.mock('@/app/services/aiStoryCreationService', () => ({ aiStoryCreationService: { generateArtifacts: host.generate } }));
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
      storyVersionId: 103, includeVocabulary: false, includeQuiz: false, includeListening: true,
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

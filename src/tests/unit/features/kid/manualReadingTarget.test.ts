import { describe, expect, it, vi } from 'vitest';
import { manualReadingTarget } from '@/app/features/kid/ConnectedKidHome';
import { isProxyMediaUrl, reuseMedia, sendWithFreshPackage } from '@/app/features/kid/useChildReader';
import type { ParentFamilyConfirmationDto } from '@/app/types/backendContracts';
import type { ReadingContent } from '@/app/types/childReading';

function contentWith(sceneId: number, illustrationUrl: string | null, audioUrl: string | null): ReadingContent {
  return {
    sessionId: 1,
    storyId: 50,
    title: 'Truyện gia đình',
    lesson: null,
    listenOnly: false,
    scenes: [
      {
        sceneId,
        sceneIndex: 0,
        text: 'Một ngày đẹp trời.',
        illustrationUrl,
        segments: [
          {
            segmentId: 100,
            segmentOrder: 1,
            text: 'Một ngày đẹp trời.',
            audioUrl,
            wordTimingsJson: null,
          },
        ],
        interaction: null,
        attemptedInSession: false,
      },
    ],
    vocabulary: [],
  };
}

describe("sendWithFreshPackage", () => {
  const ok = { success: true, status: 200, message: "", data: "ok" };
  const stale = { success: false, status: 409, message: "", data: null };

  it("asks again with the new revision when the creator confirmed new answers mid-story", async () => {
    const send = vi.fn().mockResolvedValueOnce(stale).mockResolvedValueOnce(ok);
    await expect(sendWithFreshPackage(send, 3, async () => 5)).resolves.toBe(ok);
    expect(send.mock.calls).toEqual([[3], [5]]);
  });

  it("keeps the first answer when nothing changed, the reload failed or the error is another one", async () => {
    const send = vi.fn().mockResolvedValue(stale);
    await expect(sendWithFreshPackage(send, 3, async () => 3)).resolves.toBe(stale);
    await expect(sendWithFreshPackage(send, 3, async () => null)).resolves.toBe(stale);
    const reload = vi.fn();
    await sendWithFreshPackage(async () => ({ ...stale, status: 500 }), 3, reload);
    await sendWithFreshPackage(async () => ok, 3, reload);
    expect(send).toHaveBeenCalledTimes(2);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('manual reading target & proxy media guard', () => {
  it('identifies child manual-story proxy URLs', () => {
    expect(isProxyMediaUrl('https://api.test/api/v1/child/manual-stories/701/assets/5')).toBe(true);
    expect(isProxyMediaUrl('/api/v1/child/manual-stories/701/assets/5')).toBe(true);
    expect(isProxyMediaUrl('https://cdn.test/img.png')).toBe(false);
    expect(isProxyMediaUrl(null)).toBe(false);
    expect(isProxyMediaUrl('')).toBe(false);
  });

  it('does not cache or reuse proxy media URLs across reads of the same scene', () => {
    const proxyIll = '/api/v1/child/manual-stories/701/assets/1';
    const proxyAudio = '/api/v1/child/manual-stories/701/assets/2';
    const freshIll = '/api/v1/child/manual-stories/702/assets/1';
    const freshAudio = '/api/v1/child/manual-stories/702/assets/2';

    const first = reuseMedia(contentWith(99001, proxyIll, proxyAudio));
    expect(first.scenes[0].illustrationUrl).toBe(proxyIll);
    expect(first.scenes[0].segments[0].audioUrl).toBe(proxyAudio);

    const second = reuseMedia(contentWith(99001, freshIll, freshAudio));
    expect(second.scenes[0].illustrationUrl).toBe(freshIll);
    expect(second.scenes[0].segments[0].audioUrl).toBe(freshAudio);

    const cdnFirst = reuseMedia(contentWith(99002, 'https://cdn.test/a.png', 'https://cdn.test/a.mp3'));
    expect(cdnFirst.scenes[0].illustrationUrl).toBe('https://cdn.test/a.png');
    const cdnSecond = reuseMedia(contentWith(99002, 'https://cdn.test/b.png', 'https://cdn.test/b.mp3'));
    expect(cdnSecond.scenes[0].illustrationUrl).toBe('https://cdn.test/a.png');
    expect(cdnSecond.scenes[0].segments[0].audioUrl).toBe('https://cdn.test/a.mp3');
  });

  it('routes packaged family confirmation via familyConfirmationId and single-child via storyId', () => {
    const base: ParentFamilyConfirmationDto = {
      confirmationId: 701,
      storyId: 50,
      storyVersionId: 500,
      childProfileId: 3,
      preparationId: 600,
      confirmedAt: '2026-12-09T00:00:00Z',
    };

    expect(manualReadingTarget({ ...base, parentStoryPackageId: 600 })).toEqual({ familyConfirmationId: 701 });
    expect(manualReadingTarget({ ...base, parentStoryPackageId: null })).toEqual({ storyId: 50 });
    expect(manualReadingTarget(base)).toEqual({ storyId: 50 });
  });
});

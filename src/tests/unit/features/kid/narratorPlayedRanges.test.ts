import { describe, expect, it } from 'vitest';
import { hasPlayedFullSegmentRanges, heardTextRatio } from '@/app/features/kid/KidNarrator';
import { toStorytellingTurnResponse } from '@/app/features/kid/KidStorytellingBar';

describe('hasPlayedFullSegmentRanges (nghe trọn đoạn vs kéo thanh phát)', () => {
  it('accepts a continuous full listen', () => {
    expect(hasPlayedFullSegmentRanges([{ start: 0, end: 12 }], 12)).toBe(true);
  });

  it('accepts a genuine pause to ask a question and resume at the same spot', () => {
    expect(hasPlayedFullSegmentRanges([{ start: 0, end: 5.4 }, { start: 5.48, end: 12 }], 12)).toBe(true);
  });

  it('rejects scrubbing past any middle or starting portion of the segment', () => {
    expect(hasPlayedFullSegmentRanges([{ start: 0, end: 2.0 }, { start: 8.0, end: 12 }], 12)).toBe(false);
    expect(hasPlayedFullSegmentRanges([{ start: 10.5, end: 12 }], 12)).toBe(false);
    expect(hasPlayedFullSegmentRanges([], 12)).toBe(false);
    expect(hasPlayedFullSegmentRanges([{ start: 0, end: 12 }], 0)).toBe(false);
  });
});

describe('heardTextRatio (phần chữ đã nghe liền mạch của đoạn đang kể dở)', () => {
  const text = 'Mèo ra vườn. Mèo thấy bướm. Bướm bay mất.';

  it('reports how much of the text was told when the child interrupts mid-segment', () => {
    const ratio = heardTextRatio(text, [], [{ start: 0, end: 6 }], 12);
    expect(ratio).toBeGreaterThan(0.3);
    expect(ratio).toBeLessThan(0.7);
    expect(heardTextRatio(text, [], [{ start: 0, end: 12 }], 12)).toBe(1);
  });

  it('keeps counting after a pause but stops at a skipped stretch', () => {
    const paused = heardTextRatio(text, [], [{ start: 0, end: 3 }, { start: 3.1, end: 6 }], 12);
    const scrubbed = heardTextRatio(text, [], [{ start: 0, end: 3 }, { start: 9, end: 12 }], 12);
    expect(paused).toBe(heardTextRatio(text, [], [{ start: 0, end: 6 }], 12));
    expect(scrubbed).toBe(heardTextRatio(text, [], [{ start: 0, end: 3 }], 12));
    expect(heardTextRatio(text, [], [{ start: 8, end: 12 }], 12)).toBe(0);
  });
});

describe('toStorytellingTurnResponse (grounded AI audio data URI)', () => {
  it('maps grounded_ai response with data:audio/wav URL to playable clip and resume action', () => {
    const res = toStorytellingTurnResponse({
      turnId: 'turn-1',
      resolvedIntent: 'EXPLAIN',
      action: 'PLAY_APPROVED_RESPONSE',
      responseText: 'Miu buồn vì làm gãy cây bút màu vàng.',
      responseAudioUrl: 'data:audio/wav;base64,UklGRg==',
      playbackRate: null,
      isFallback: false,
      duplicate: false,
      resume: { sceneId: 1, segmentId: 101, playbackTimeMs: 3200 },
      answerSource: 'grounded_ai',
      citedFactIds: ['f2'],
    });
    expect(res).toEqual({
      action: 'resume',
      text: 'Miu buồn vì làm gãy cây bút màu vàng.',
      clip: {
        url: 'data:audio/wav;base64,UklGRg==',
        text: 'Miu buồn vì làm gãy cây bút màu vàng.',
      },
    });
  });
});

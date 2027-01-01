import { describe, expect, it } from 'vitest';
import { hasMissingLearning, listeningIncomplete, missingLearning } from '@/app/features/story-workflow/storyReviewLearning';
import type { StoryReviewBundle } from '@/app/features/story-workflow/useStoryReview';
import type { ListeningReviewDto } from '@/app/types/aiStory';

function bundle(vocabulary: unknown[], quiz: unknown[], count = 0, required = true, stale = false) {
  return { summary: { storyVersionId: 42, outputMode: 'learning' }, vocabulary: { items: vocabulary }, quiz: { items: quiz },
    listening: { required, plan: [{ type: 'Checkpoint', count: 1 }], items: Array.from({ length: count }, () => ({ type: 'Checkpoint', isStale: stale })), issues: [] },
  } as unknown as StoryReviewBundle;
}
describe('learning after story version changes', () => {
  it('requires new learning for an empty new story version', () => {
    const data = bundle([], []);
    expect(hasMissingLearning(data)).toBe(true);
    expect(missingLearning(data)).toEqual({ storyVersionId: 42, includeVocabulary: true, includeQuiz: true, includeListening: true });
  });
  it('regenerates only missing artifacts, preserving completed learning on retry', () => {
    expect(missingLearning(bundle([{}], [], 1))).toEqual({ storyVersionId: 42, includeVocabulary: false, includeQuiz: true, includeListening: false });
  });
  it('requires planned interactions, including regeneration after content changes', () => {
    expect(hasMissingLearning(bundle([{}], [{}]))).toBe(true);
    expect(hasMissingLearning(bundle([{}], [{}], 1))).toBe(false);
    expect(hasMissingLearning(bundle([{}], [{}], 1, true, true))).toBe(true);
  });
  it('allows stories whose backend plan does not require interactions', () => {
    expect(hasMissingLearning(bundle([{}], [{}], 0, false))).toBe(false);
  });
});

describe('listeningIncomplete theo (tuổi, loại)', () => {
  const it6 = (type: string, extra = {}) => ({ type, targetAge: 6, isStale: false, ...extra });
  const it7 = (type: string, extra = {}) => ({ type, targetAge: 7, isStale: false, ...extra });
  const plan = [
    { targetAge: 6, type: 'WhoSaidIt', count: 1 }, { targetAge: 6, type: 'CharacterLetter', count: 1 },
    { targetAge: 7, type: 'TrueFalse', count: 1 },
  ];
  const dto = (sets: { targetAge: number; items: unknown[] }[]) => ({
    required: true, issues: [], plan, items: sets.flatMap(s => s.items), ageSets: sets,
  }) as unknown as ListeningReviewDto;

  it('đủ mọi loại của mọi tuổi trong kế hoạch', () => {
    expect(listeningIncomplete(dto([{ targetAge: 6, items: [it6('WhoSaidIt'), it6('CharacterLetter')] }, { targetAge: 7, items: [it7('TrueFalse')] }]))).toBe(false);
  });
  it('thiếu một loại của một tuổi dù tổng số vẫn bằng kế hoạch', () => {
    // Tuổi 6 có 2 WhoSaidIt, thiếu CharacterLetter: tổng 3 = tổng kế hoạch nhưng vẫn thiếu.
    expect(listeningIncomplete(dto([{ targetAge: 6, items: [it6('WhoSaidIt'), it6('WhoSaidIt')] }, { targetAge: 7, items: [it7('TrueFalse')] }]))).toBe(true);
    expect(listeningIncomplete(dto([{ targetAge: 6, items: [it6('WhoSaidIt'), it6('CharacterLetter')] }, { targetAge: 7, items: [] }]))).toBe(true);
  });
  it('tương tác của tuổi ngoài kế hoạch (kể cả lỗi thời) không làm lệch', () => {
    expect(listeningIncomplete(dto([
      { targetAge: 6, items: [it6('WhoSaidIt'), it6('CharacterLetter')] }, { targetAge: 7, items: [it7('TrueFalse')] },
      { targetAge: 10, items: [{ type: 'LogicPuzzle', targetAge: 10, isStale: true }] },
    ]))).toBe(false);
  });
  it.each([true, false])('loại đang bỏ của đúng tuổi đó không bị coi là thiếu (hệ thống tự bỏ: %s)', bySystem => {
    const sets = [{ targetAge: 6, items: [it6('WhoSaidIt')] }, { targetAge: 7, items: [it7('TrueFalse')] }];
    const skip = (targetAge: number, type: string) => ({ ...dto(sets), skipped: [{ targetAge, type, hasContent: !bySystem, bySystem }] });
    expect(listeningIncomplete(skip(6, 'CharacterLetter'))).toBe(false);
    expect(listeningIncomplete(skip(7, 'CharacterLetter'))).toBe(true); // bỏ ở tuổi khác: tuổi 6 vẫn thiếu
    expect(listeningIncomplete(skip(6, 'WhoSaidIt'))).toBe(true); // bỏ loại khác: loại này vẫn thiếu
  });
  it('lỗi thời trong tuổi có kế hoạch thì cần sinh lại', () => {
    expect(listeningIncomplete(dto([{ targetAge: 6, items: [it6('WhoSaidIt', { isStale: true }), it6('CharacterLetter')] }, { targetAge: 7, items: [it7('TrueFalse')] }]))).toBe(true);
  });
  it('backend cũ: không có ageSets và targetAge, so theo loại trong items', () => {
    const old = (items: unknown[]) => ({ required: true, issues: [], plan: [{ type: 'Checkpoint', count: 2 }, { type: 'FillBlank', count: 1 }], items }) as unknown as ListeningReviewDto;
    const c = { type: 'Checkpoint', isStale: false }, f = { type: 'FillBlank', isStale: false };
    expect(listeningIncomplete(old([c, c, f]))).toBe(false);
    expect(listeningIncomplete(old([c, f, f]))).toBe(true);
  });
  it('backend báo issue thì luôn thiếu; không bắt buộc thì không thiếu', () => {
    expect(listeningIncomplete({ ...dto([]), issues: [{ code: 'LISTENING_MISSING', type: 'TrueFalse', itemIndex: null, field: null }] })).toBe(true);
    expect(listeningIncomplete({ ...dto([]), required: false })).toBe(false);
  });
});

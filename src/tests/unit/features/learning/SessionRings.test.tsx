import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import SessionRings from '@/app/features/learning/SessionRings';
import type { ParentListeningChoice, ParentListeningFeedback, ParentReadingFeedbackItem } from '@/app/types/childReading';

const at = '2026-11-27T08:00:00Z';
const choice = (isMatch: boolean | null): ParentListeningChoice =>
  ({ selectedOptionId: 1, answerText: 'a', isMatch, answeredAt: at });
const fb = (id: number, choices: ParentListeningChoice[], over: Partial<ParentListeningFeedback> = {}): ParentListeningFeedback => ({
  interactionId: id, targetAge: 6, type: 'Checkpoint', prompt: null, choiceCount: choices.length, graded: true,
  choices, taps: [], verdict: null, reasonText: null, freeText: null, hasFreeVoice: false,
  placements: [], keptSentences: [], steps: {}, wordStatuses: [], unclearWords: [], speaker: null, lines: [],
  ...over,
});
const render = (over: Partial<ParentReadingFeedbackItem>) =>
  renderToStaticMarkup(<SessionRings item={{ totalPages: 0, pagesCompleted: 0, readAloud: null, ...over } as ParentReadingFeedbackItem} />);

describe('SessionRings', () => {
  it('không có số liệu thì không hiện gì', () => {
    expect(render({})).toBe('');
    expect(render({ listeningInteractions: [fb(1, [choice(true)], { graded: false }), fb(2, [], {})] })).toBe('');
  });

  it('vòng Đọc: phần trăm và số trang', () => {
    const out = render({ totalPages: 6, pagesCompleted: 5 });
    expect(out).toContain('83%');
    expect(out).toContain('5/6 trang');
    expect(out).not.toContain('Tương tác khi nghe');
  });

  it('vòng nghe: đếm khớp huy hiệu, bỏ qua thẻ chấm riêng', () => {
    const out = render({ listeningInteractions: [
      fb(1, [choice(true)]),
      fb(2, [choice(true)]),
      fb(3, [choice(false), choice(true)]),
      fb(4, [choice(false), choice(false)]),
      fb(5, [choice(true)], { type: 'TrueFalse' }),
    ] });
    expect(out).toContain('75%');
    expect(out).toContain('Đúng ngay</span><b>2/4 câu</b>');
    expect(out).toContain('Đúng sau</span><b>1/4 câu</b>');
    expect(out).toContain('Xem đáp án</span><b>1/4 câu</b>');
  });

  it('vòng Đọc to: chỉ hiện khi có dữ liệu', () => {
    const out = render({ readAloud: { attempts: 3, segmentsPracticed: 2, goodWords: 18, retryWords: 7, totalWords: 25, goodPercent: 72 } });
    expect(out).toContain('72%');
    expect(out).toContain('chữ đọc tốt');
  });
});

import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import SessionRings from '@/app/features/learning/SessionRings';
import type { ParentListeningChoice, ParentListeningFeedback, ParentReadingFeedbackItem, ParentSkippedListening } from '@/app/types/childReading';

const at = '2026-11-27T08:00:00Z';
const choice = (isMatch: boolean | null): ParentListeningChoice =>
  ({ selectedOptionId: 1, answerText: 'a', isMatch, answeredAt: at });
const fb = (id: number, choices: ParentListeningChoice[], over: Partial<ParentListeningFeedback> = {}): ParentListeningFeedback => ({
  interactionId: id, targetAge: 6, type: 'Checkpoint', prompt: null, choiceCount: choices.length, graded: true,
  choices, taps: [], verdict: null, reasonText: null, freeText: null, hasFreeVoice: false,
  placements: [], keptSentences: [], steps: {}, wordStatuses: [], unclearWords: [], speaker: null, lines: [],
  ...over,
});
const skip = (id: number, over: Partial<ParentSkippedListening> = {}): ParentSkippedListening =>
  ({ interactionId: id, type: 'Checkpoint', prompt: null, graded: true, sceneIndex: 0, ...over });
const render =(over: Partial<ParentReadingFeedbackItem>) =>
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

  it('chưa làm có chấm tính vào mẫu số, không vẽ cung', () => {
    const out = render({
      listeningInteractions: [fb(1, [choice(true)]), fb(2, [choice(true)])],
      skippedListeningInteractions: [skip(3), skip(4)],
    });
    expect(out).toContain('50%');
    expect(out).toContain('Đúng ngay</span><b>2/4 câu</b>');
    expect(out).toContain('Chưa làm</span><b>2/4 câu</b>');
    expect(out).toContain('2 chưa làm');
    expect(out.match(/data-d=/g)).toHaveLength(1);
  });

  it('chưa làm không chấm hoặc chấm theo thẻ: không tính vào vòng', () => {
    const out = render({
      listeningInteractions: [fb(1, [choice(true)])],
      skippedListeningInteractions: [skip(2, { graded: false }), skip(3, { type: 'TrueFalse' })],
    });
    expect(out).toContain('100%');
    expect(out).not.toContain('Chưa làm');
  });

  it('bé bỏ qua hết: vòng 0% và Chưa làm n/n câu', () => {
    const out = render({ skippedListeningInteractions: [skip(1), skip(2)] });
    expect(out).toContain('0%');
    expect(out).toContain('Chưa làm</span><b>2/2 câu</b>');
    expect(out).not.toContain('data-d=');
  });

  it('vòng Đọc to: chỉ hiện khi có dữ liệu', () => {
    const out = render({ readAloud: { attempts: 3, segmentsPracticed: 2, goodWords: 18, retryWords: 7, totalWords: 25, goodPercent: 72 } });
    expect(out).toContain('72%');
    expect(out).toContain('chữ đọc tốt');
  });
});

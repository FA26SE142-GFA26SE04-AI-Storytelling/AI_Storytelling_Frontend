import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import SessionRings, { bestReading, storyCompletion } from '@/app/features/learning/SessionRings';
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
    expect(out).toContain('role="progressbar"');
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
    expect(out).toContain('Tự tìm ra</span><b>2/4 câu</b>');
    expect(out).toContain('Tìm ra sau</span><b>1/4 câu</b>');
    expect(out).toContain('Xem gợi ý</span><b>1/4 câu</b>');
  });

  it('chưa làm có chấm tính vào mẫu số, không vẽ cung', () => {
    const out = render({
      listeningInteractions: [fb(1, [choice(true)]), fb(2, [choice(true)])],
      skippedListeningInteractions: [skip(3), skip(4)],
    });
    expect(out).toContain('50%');
    expect(out).toContain('Tự tìm ra</span><b>2/4 câu</b>');
    expect(out).toContain('Bé bỏ qua</span><b>2/4 câu</b>');
    expect(out).toContain('2 bé bỏ qua');
    expect(out.match(/style="flex-grow:\d+" class="lr-seg-ok"/g)).toHaveLength(1);
    expect(out).toContain('class="lr-seg-todo"');
  });

  it('chưa làm không chấm hoặc chấm theo thẻ: không tính vào vòng', () => {
    const out = render({
      listeningInteractions: [fb(1, [choice(true)])],
      skippedListeningInteractions: [skip(2, { graded: false }), skip(3, { type: 'TrueFalse' })],
    });
    expect(out).toContain('100%');
    expect(out).not.toContain('Bé bỏ qua');
  });

  it('bé bỏ qua hết: vòng 0% và Bé bỏ qua n/n câu', () => {
    const out = render({ skippedListeningInteractions: [skip(1), skip(2)] });
    expect(out).toContain('0%');
    expect(out).toContain('Bé bỏ qua</span><b>2/2 câu</b>');
    expect(out).not.toContain('class="lr-seg-ok"');
  });

  it('vòng Đọc to: chỉ hiện khi có dữ liệu', () => {
    const out = render({ readAloud: { attempts: 3, segmentsPracticed: 2, goodWords: 18, retryWords: 7, totalWords: 25, goodPercent: 72 } });
    expect(out).toContain('72%');
    expect(out).toContain('chữ đọc tốt');
  });
});

describe('bestReading', () => {
  const read = (sessionId: number, pagesCompleted: number, over: Partial<ParentReadingFeedbackItem> = {}) =>
    ({ sessionId, totalPages: 6, pagesCompleted, readAloud: null, ...over }) as ParentReadingFeedbackItem;

  it('lấy lần có trung bình các vòng cao nhất, kể cả lần cũ', () => {
    const items = [read(3, 2), read(2, 6), read(1, 3)];
    expect(bestReading(items)?.sessionId).toBe(2);
  });

  it('trung bình gồm cả vòng nghe và đọc to khi có', () => {
    // Lần 2: đọc 100%, nghe 0% -> 50. Lần 1: đọc 67% -> 67.
    const half = read(2, 6, { listeningInteractions: [fb(1, [choice(false), choice(false)])] });
    expect(bestReading([half, read(1, 4)])?.sessionId).toBe(1);
  });

  it('bằng điểm thì lấy lần mới hơn (đứng trước)', () => {
    expect(bestReading([read(2, 3), read(1, 3)])?.sessionId).toBe(2);
  });

  it('lần không có vòng nào hoặc 0% không được chọn; không lần nào > 0% thì trả null', () => {
    expect(bestReading([read(3, 0, { totalPages: 0 }), read(2, 1)])?.sessionId).toBe(2);
    expect(bestReading([read(3, 0), read(2, 1)])?.sessionId).toBe(2);
    expect(bestReading([read(3, 0, { totalPages: 0 }), read(2, 0, { totalPages: 0 })])).toBeNull();
    expect(bestReading([read(2, 0), read(1, 0)])).toBeNull();
    expect(bestReading([])).toBeNull();
  });
});

describe('storyCompletion', () => {
  const read = (pagesCompleted: number, over: Partial<ParentReadingFeedbackItem> = {}) =>
    ({ totalPages: 4, pagesCompleted, readAloud: null, quizTotalQuestions: 0, quizBestPercent: null, ...over }) as ParentReadingFeedbackItem;

  it('đọc hết, tương tác đúng hết, câu đố 100% thì 100%', () => {
    expect(storyCompletion([read(4, { listeningInteractions: [fb(1, [choice(true)])], quizTotalQuestions: 5, quizBestPercent: 100 })])).toBe(100);
  });

  it('chỉ đo đã làm, không đo đúng; câu đố chưa làm tính 0, không có câu đố thì bỏ qua', () => {
    // Đọc 50%, nghe đã làm (dù chưa đúng) 100%, câu đố chưa làm 0% -> 50. Câu đố đã làm (dù điểm thấp) là đủ.
    expect(storyCompletion([read(2, { listeningInteractions: [fb(1, [choice(false), choice(false)])], quizTotalQuestions: 3 })])).toBe(50);
    expect(storyCompletion([read(4, { quizTotalQuestions: 3, quizBestPercent: 20 })])).toBe(100);
    expect(storyCompletion([read(2)])).toBe(50);
  });

  it('mỗi phần lấy lần cao nhất giữa các lần đọc', () => {
    const a = read(4, { skippedListeningInteractions: [skip(1)] });
    const b = read(1, { listeningInteractions: [fb(1, [choice(true)])] });
    expect(storyCompletion([a, b])).toBe(100);
  });

  it('không phần nào có số liệu thì null', () => {
    expect(storyCompletion([read(0, { totalPages: 0 })])).toBeNull();
    expect(storyCompletion([])).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { SessionListening } from '@/app/features/learning/SessionListening';
import { listeningOutcome } from '@/app/features/learning/listeningLabels';
import type { ParentListeningChoice, ParentListeningFeedback } from '@/app/types/childReading';

const at = '2026-11-27T08:00:00Z';
const choice = (text: string | null, isMatch: boolean | null, extra: Partial<ParentListeningChoice> = {}): ParentListeningChoice =>
  ({ selectedOptionId: 1, answerText: text, isMatch, answeredAt: at, ...extra });
const fb = (over: Partial<ParentListeningFeedback>): ParentListeningFeedback => ({
  interactionId: 1, targetAge: 6, type: 'Checkpoint', prompt: null, choiceCount: 0, graded: false,
  choices: [], taps: [], verdict: null, reasonText: null, freeText: null, hasFreeVoice: false,
  placements: [], keptSentences: [], steps: {}, wordStatuses: [], unclearWords: [], speaker: null, lines: [],
  ...over,
});
const html = (items: ParentListeningFeedback[]) => renderToStaticMarkup(<SessionListening items={items} />);

describe('listeningOutcome', () => {
  it('đúng ngay / đúng ở lần 2 / đã xem đáp án', () => {
    expect(listeningOutcome([choice('a', true)])?.text).toBe('⭐ Tự tìm ra');
    expect(listeningOutcome([choice('a', false), choice('b', true)])?.text).toBe('🌱 Tìm ra ở lần 2');
    expect(listeningOutcome([choice('a', false), choice('b', false)])?.text).toBe('💡 Cùng xem gợi ý');
    expect(listeningOutcome([])).toBeNull();
  });
});

describe('SessionListening', () => {
  it('không có tương tác thì không hiện gì', () => {
    expect(html([])).toBe('');
  });

  it('chưa làm: liệt kê sau các tương tác đã làm, kể cả không chấm; chỉ có chưa làm vẫn hiện', () => {
    const skipped = [
      { interactionId: 7, type: 'Checkpoint', prompt: 'Ai đang khóc?', graded: true, sceneIndex: 1 },
      { interactionId: 8, type: 'PicturePrediction', prompt: null, graded: false, sceneIndex: 2 },
    ];
    const only = renderToStaticMarkup(<SessionListening items={[]} skipped={skipped} />);
    expect(only).toContain('Điểm dừng nghĩa đen');
    expect(only).toContain('Ai đang khóc?');
    expect(only).toContain('Đoán tiếp bằng tranh');
    expect(only.match(/Bé bỏ qua/g)).toHaveLength(2);

    const both = renderToStaticMarkup(<SessionListening items={[fb({ interactionId: 1, type: 'FillBlank' })]} skipped={skipped} />);
    expect(both.indexOf('Điền từ còn thiếu')).toBeLessThan(both.indexOf('Điểm dừng nghĩa đen'));
  });

  it('loại có chấm: tên loại, câu hỏi, con chọn, kết quả', () => {
    const out = html([fb({ type: 'Checkpoint', prompt: 'Ai đang khóc?', graded: true, choiceCount: 2,
      choices: [choice('Thỏ', false), choice('Gấu', true)] })]);
    expect(out).toContain('Điểm dừng nghĩa đen');
    expect(out).toContain('Ai đang khóc?');
    expect(out).toContain('“Thỏ”');
    expect(out).toContain('“Gấu”');
    expect(out).toContain('Bé thử “Thỏ”, rồi chọn');
    expect(out).not.toContain('lần thử');
    expect(out).toContain('🌱 Tìm ra ở lần 2');
  });

  it('graded=false: không hiện kết quả đúng/sai', () => {
    const out = html([fb({ type: 'PicturePrediction', graded: false, choiceCount: 1, choices: [choice('Tranh 1', null)] })]);
    expect(out).toContain('Đoán tiếp bằng tranh');
    expect(out).toContain('✨ Ý tưởng riêng');
    expect(out).not.toMatch(/Tự tìm ra|Tìm ra ở lần|Cùng xem gợi ý/);
  });

  it('không hiện JSON thô của PictureSearch/RelationshipMap', () => {
    const out = html([
      fb({ interactionId: 2, type: 'PictureSearch', graded: true, choiceCount: 1, choices: [choice('{"x":0.1,"y":0.2}', true, { selectedOptionId: null })] }),
      fb({ interactionId: 3, type: 'RelationshipMap', graded: true, choiceCount: 1, choices: [choice('[{"EdgeIndex":0}]', false, { selectedOptionId: null })],
        placements: [{ edgeIndex: 0, cardOptionId: 9, cardText: 'giúp đỡ', matched: true }] }),
    ]);
    expect(out).not.toContain('{&quot;');
    expect(out).not.toContain('[{');
    expect(out).toContain('Đường nối 1');
    expect(out).toContain('giúp đỡ');
    expect(out).toContain('Phù hợp');
  });

  it('phân biệt đúng sai: chấm theo từng câu', () => {
    const out = html([fb({ type: 'TrueFalse', graded: true, choiceCount: 3, choices: [
      choice('Thỏ đội nón xanh', true, { selectedOptionId: 5, truth: false }),
      choice('Gấu ngủ trưa', false, { selectedOptionId: 6, truth: false }),
      choice('Gấu ngủ trưa', true, { selectedOptionId: 6, truth: true }),
    ] })]);
    expect(out).toContain('Thỏ đội nón xanh');
    expect(out).toContain('Bé chọn ✗ Sai');
    expect(out).toContain('Tự tìm ra');
    expect(out).toContain('Tìm ra ở lần 2');
  });

  it('chữ cái: bước đọc âm/vẽ; đọc rõ/chưa rõ', () => {
    const out = html([fb({ type: 'CharacterLetter', graded: true, choiceCount: 1, choices: [choice('B', true)],
      steps: { sound: 'tried', trace: 'skipped' }, wordStatuses: ['Good', 'Retry'], unclearWords: ['bé'] })]);
    expect(out).toContain('Đọc âm ✓');
    expect(out).toContain('Vẽ chữ · bỏ qua');
    expect(out).toContain('1/2 chữ đọc rõ');
    expect(out).toContain('bé');
  });

  it('đọc luân phiên: vai con đóng và từng lượt', () => {
    const out = html([fb({ type: 'AlternateReading', targetAge: 8, choiceCount: 1, choices: [choice('Thỏ', null, { selectedOptionId: null })],
      speaker: 'Thỏ', lines: [{ optionId: 3, text: 'Chào bạn Gấu', wordStatuses: ['Good', 'Good', 'Retry'], unclearWords: ['Gấu'], recordedAt: at }] })]);
    expect(out).toContain('Bé hóa thân thành');
    expect(out).toContain('Chào bạn Gấu');
    expect(out).toContain('2/3 chữ đọc rõ');
    expect(out).not.toContain('✨ Ý tưởng riêng');
  });

  it('phiên tòa, biên tập viên nhí, nếu… thì…', () => {
    const out = html([
      fb({ interactionId: 1, type: 'CharacterTrial', targetAge: 9, choiceCount: 1, choices: [choice('{"verdict":"notYet"}', null, { selectedOptionId: null })],
        verdict: 'couldBeBetter', reasonText: 'Vì bạn ấy vội', freeText: 'Nên hỏi mẹ', hasFreeVoice: true }),
      fb({ interactionId: 2, type: 'StoryEditor', targetAge: 9, graded: true, choiceCount: 1, choices: [choice(null, true, { selectedOptionId: null })],
        keptSentences: ['Câu một.', 'Câu hai.'] }),
      fb({ interactionId: 3, type: 'WhatIf', targetAge: 9, choiceCount: 1, choices: [choice(null, null, { selectedOptionId: null })], freeText: 'Thỏ sẽ lạc' }),
    ]);
    expect(out).toContain('Có thể làm tốt hơn');
    expect(out).toContain('Vì bạn ấy vội');
    expect(out).toContain('Nên hỏi mẹ');
    expect(out).toContain('Bé có nói thêm ý riêng');
    expect(out).toContain('Bé thấy nhân vật làm vậy là');
    expect(out).not.toContain('verdict');
    expect(out).toContain('Câu hai.');
    expect(out).toContain('Nếu… thì…');
    expect(out).toContain('Thỏ sẽ lạc');
  });

  it('lý do trùng câu bé chọn thì chỉ hiện một lần', () => {
    const out = html([fb({ type: 'WhatIf', choiceCount: 1, choices: [choice('Minh không hiểu lầm', null)], reasonText: 'Minh không hiểu lầm' })]);
    expect(out.match(/Minh không hiểu lầm/g)).toHaveLength(1);
    expect(out).not.toContain('vì');
  });

  it('CompareTable: hiện cột so sánh và kết quả phù hợp', () => {
    const out = html([
      fb({
        type: 'CompareTable',
        placements: [{ cardOptionId: 1, edgeIndex: 0, slotKey: 'column:2', cardText: 'Cả hai đều dũng cảm', matched: true }],
      }),
    ]);
    expect(out).toMatch(/Cả hai/);
    expect(out).toContain('Cả hai đều dũng cảm');
    expect(out).toContain('Phù hợp');
  });

  it('ProblemPlan: hiện bước giải quyết kèm ưu điểm và hạn chế', () => {
    const out = html([
      fb({
        type: 'ProblemPlan',
        placements: [{
          cardOptionId: 1, edgeIndex: 0,
          slotKey: 'slot:1',
          cardText: 'Hỏi bạn bè',
          matched: true,
          positive: 'Nhanh',
          limitation: 'Chưa chắc chắn',
        }],
      }),
    ]);
    expect(out).toContain('Bước 1');
    expect(out).toContain('Ưu điểm: Nhanh');
    expect(out).toContain('Hạn chế: Chưa chắc chắn');
  });

  it('không chứa chuỗi thô trong slotKey (ParallelTracks)', () => {
    const out = html([
      fb({
        type: 'ParallelTracks',
        placements: [
          { cardOptionId: 1, edgeIndex: 0, matched: null, slotKey: 'track:2:3', cardText: 'Gặp gỡ' },
          { cardOptionId: 2, edgeIndex: 1, matched: null, slotKey: 'meet', cardText: 'Về đích' },
        ],
      }),
    ]);
    const container = { textContent: out };
    expect(out).toContain('Hàng 2, ô 3');
    expect(out).toContain('Điểm gặp nhau');
    expect(container.textContent).not.toContain('track:');
    expect(container.textContent).not.toContain('slot:');
    expect(container.textContent).not.toContain('column:');
    expect(container.textContent).not.toContain('meet');
  });

  it('PictureSearch: chỉ hiện số lần chạm, không hiện toạ độ', () => {
    const out = html([fb({
      type: 'PictureSearch',
      graded: true,
      choiceCount: 1,
      choices: [choice('{"x":0.1}', true, { selectedOptionId: null })],
      taps: [{ x: 0.1, y: 0.2, isMatch: false, answeredAt: at }, { x: 0.3, y: 0.4, isMatch: true, answeredAt: at }],
    })]);
    expect(out).toContain('Bé chạm vào tranh 2 lần');
    expect(out).not.toContain('0.1');
  });
});

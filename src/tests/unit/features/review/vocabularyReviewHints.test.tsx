import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ArtifactItems } from '@/app/features/review/ArtifactList';
import { LearningEditor } from '@/app/features/review/ReviewTools';
import { contextProblem, defaultContext, findContextExcerpt, pickFromStory, splitQuoteByTerm, vocabularyDefinitionHint } from '@/app/features/review/vocabularyReviewHints';

describe('vocabularyReviewHints helpers', () => {
  it('splits quote around matched term case-insensitively with NFC safety', () => {
    const nfdQuote = 'Chú thỏ dũng cảm bước vào khu rừng.'.normalize('NFD');
    const parts = splitQuoteByTerm(nfdQuote, 'Dũng cảm');
    expect(parts).not.toBeNull();
    expect(parts!.match.normalize('NFC')).toBe('dũng cảm');
  });

  it('extracts containing sentence excerpt from story content', () => {
    const content = 'Sáng sớm trời mát mẻ. Chú thỏ dũng cảm bước qua cây cầu gỗ. Cả nhà đều vui.';
    expect(findContextExcerpt(content, 'dũng cảm')).toBe('Chú thỏ dũng cảm bước qua cây cầu gỗ.');
  });

  it('flags definitions longer than 20 words or 120 characters', () => {
    expect(vocabularyDefinitionHint('Không sợ khó khăn, dám thử điều mới.')?.tooLong).toBe(false);
    const longDef = 'Từ này dùng để chỉ một trạng thái cảm xúc rất mạnh mẽ khi nhân vật trong câu chuyện vượt qua mọi nỗi sợ hãi ban đầu để giúp đỡ bạn bè.';
    expect(vocabularyDefinitionHint(longDef)?.tooLong).toBe(true);
  });
});

describe('lấy từ vựng ngay trong truyện', () => {
  const content = 'Thỏ rất dũng cảm. Sóc thì nhút nhát.\n“Ôi!” Thỏ dũng cảm reo lên. Cả nhà vui.';
  const pick = (text: string, from = 0) => { const start = content.indexOf(text, from); return pickFromStory(content, start, start + text.length); };

  it('bôi đen một từ thì lấy từ đó và đúng câu đang chứa nó, kể cả khi từ xuất hiện nhiều lần', () => {
    expect(pick('dũng cảm')).toEqual({ term: 'dũng cảm', context: 'Thỏ rất dũng cảm.' });
    expect(pick('dũng cảm', 20)).toEqual({ term: 'dũng cảm', context: 'Thỏ dũng cảm reo lên.' });
  });

  it('bôi thiếu chữ thì lấy trọn tiếng, bôi dính dấu câu thì bỏ dấu câu', () => {
    expect(pick('út nhá').term).toBe('nhút nhát');
    expect(pick('nhút nhát.').term).toBe('nhút nhát');
  });

  it('chọn trọn câu, cả đoạn hoặc cụm quá dài thì chỉ làm ngữ cảnh, không thành từ', () => {
    expect(pick('Sóc thì nhút nhát.')).toEqual({ term: null, context: 'Sóc thì nhút nhát.' });
    expect(pick('Thỏ rất dũng cảm. Sóc thì nhút nhát.')).toEqual({ term: null, context: 'Thỏ rất dũng cảm. Sóc thì nhút nhát.' });
    const long = 'Một hai ba bốn năm sáu bảy tám.';
    expect(pickFromStory(long, 0, long.indexOf(' tám'))).toEqual({ term: null, context: long });
  });
});

describe('ngữ cảnh của từ', () => {
  const content = 'Bông bay lơ lửng trên bầu trời xanh. Gió nhẹ đưa Bông đi.\nBông lại lơ lửng bên “bạn Gió”.';

  it('giữ câu cũ khi còn trong truyện, câu cũ đã bị sửa thì lấy câu hiện tại', () => {
    expect(defaultContext(content, 'lơ lửng', 'Bông lại lơ lửng bên “bạn Gió”.')).toBe('Bông lại lơ lửng bên “bạn Gió”.');
    expect(defaultContext(content, 'lơ lửng', 'Bông bay lơ lửng trên bầu trời xanh biếc.')).toBe('Bông bay lơ lửng trên bầu trời xanh.');
    expect(defaultContext(content, 'Gió nhẹ', 'Bông lại lơ lửng bên “bạn Gió”.')).toBe('Gió nhẹ đưa Bông đi.');
    expect(defaultContext(content, 'cầu vồng', null)).toBe('');
  });

  it('lấy trọn câu dài, không chèn dấu ba chấm vì câu phải có đúng trong truyện', () => {
    const long = `Bông ${'rất '.repeat(60)}lơ lửng trên trời.`;
    expect(defaultContext(long, 'lơ lửng', null)).toBe(long);
  });

  it('chỉ nhận câu có trong truyện và có chứa từ', () => {
    expect(contextProblem(content, 'lơ lửng', 'Bông  lại lơ lửng bên "bạn Gió".')).toBeNull();
    expect(contextProblem(content, 'lơ lửng', 'Bông lơ lửng trên núi.')).toContain('không có trong truyện');
    expect(contextProblem(content, 'lơ lửng', 'Gió nhẹ đưa Bông đi.')).toContain('chưa có từ');
    expect(contextProblem(content, 'lơ lửng', ' ')).toContain('Nhập câu');
  });
});

describe('Vocabulary review context and length hints', () => {
  const shortDef = 'Không sợ hãi khi gặp khó khăn.';
  const longDef = 'Đây là một lời giải thích rất dài và nhiều ý phức tạp để kiểm tra xem giao diện có hiển thị lời nhắc rút gọn cho phụ huynh và nhà sáng tạo hay không.';

  it('renders highlighted sourceQuote and length hint in ArtifactItems', () => {
    const html = renderToStaticMarkup(
      <ArtifactItems
        kind="vocabulary"
        items={[
          { id: 1, term: 'dũng cảm', definition: shortDef, sourceQuote: 'Chú thỏ dũng cảm giúp bạn.' },
          { id: 2, term: 'lấp lánh', definition: longDef },
        ]}
      />,
    );
    expect(html).toContain('<mark class="voc-quote-term">dũng cảm</mark>');
    expect(html.match(/voc-quote/g)?.length).toBeGreaterThanOrEqual(1);
    expect(html.match(/Giải nghĩa hơi dài/g)).toHaveLength(1);
    expect(html.indexOf('Giải nghĩa hơi dài')).toBeGreaterThan(html.indexOf('lấp lánh'));
  });

  it('renders sourceQuote and soft hint inside LearningEditor', () => {
    const items = [
      { id: 1, term: 'dũng cảm', definition: shortDef, sourceQuote: 'Chú thỏ dũng cảm giúp bạn.' },
      { id: 2, term: 'lấp lánh', definition: longDef },
    ];
    const r = { busy: false, bundle: { summary: { storyId: 1, storyVersionId: 1 }, vocabulary: { items }, quiz: { items: [] } } };
    const html = renderToStaticMarkup(<LearningEditor r={r as never} ageBand="Age_6_8" onClose={() => {}} />);
    expect(html).toContain('<mark class="voc-quote-term">dũng cảm</mark>');
    expect(html.match(/Giải nghĩa hơi dài/g)).toHaveLength(1);
  });
});

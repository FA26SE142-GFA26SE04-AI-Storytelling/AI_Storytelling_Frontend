import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type * as B from '@/app/types/backendContracts';
import {
  SuggestionCompare, hasAiFixDraft,
  attemptsLabel,
  canRequestAiFix,
  fragmentFields,
  setFragmentField,
  supportsAiFix,
} from '@/app/features/staff/FindingAiFix';

const quiz = { type: 'MultipleChoice', question: 'Ai nấu cháo?', choices: ['Bà', 'Ông'], correctAnswer: 'Bà', hint: null, explanation: null };
const listening = {
  prompt: 'Ai nói?', hint: null, explanation: null, targetLabel: null, matchFeedback: 'Đúng rồi', noMatchFeedback: null, waitFeedback: null,
  options: [{ sortOrder: 1, text: 'Bà', feedback: 'Giỏi', counterpoint: null }],
};

describe('supportsAiFix', () => {
  it.each(['scene_text', 'metadata', 'vocabulary', 'quiz', 'listening'])('%s được hỗ trợ', part => expect(supportsAiFix(part)).toBe(true));
  it.each(['scene_image', 'scene_audio', 'cover', 'stop_point'])('%s không được hỗ trợ', part => expect(supportsAiFix(part)).toBe(false));
});

describe('attemptsLabel / canRequestAiFix', () => {
  it('hiển thị số lượt đã dùng', () => expect(attemptsLabel(1, 3)).toBe('Đã dùng 1/3 lượt gợi ý'));
  it('cho tạo khi còn lượt và chưa có gợi ý đang chờ', () =>
    expect(canRequestAiFix({ used: 2, max: 3, busy: false, hasReady: false })).toBe(true));
  it.each([
    { used: 3, max: 3, busy: false, hasReady: false },
    { used: 0, max: 3, busy: true, hasReady: false },
    { used: 1, max: 3, busy: false, hasReady: true },
  ])('không cho tạo: %o', state => expect(canRequestAiFix(state)).toBe(false));
});

describe('fragmentFields', () => {
  it('liệt kê ô chữ của đoạn văn', () => {
    expect(fragmentFields({ text: 'Bé chạy.' })).toEqual([
      { path: ['text'], label: 'Đoạn văn', value: 'Bé chạy.', readOnly: false, multiline: true },
    ]);
  });
  it('khóa từ cần giải nghĩa và loại câu hỏi, bỏ qua giá trị rỗng và số', () => {
    const vocabulary = fragmentFields({ term: 'mưa', definition: 'Nước rơi từ trời', example: null });
    expect(vocabulary.find(f => f.path[0] === 'term')?.readOnly).toBe(true);
    expect(vocabulary.some(f => f.path[0] === 'example')).toBe(false);
    expect(fragmentFields(quiz).find(f => f.path[0] === 'type')?.readOnly).toBe(true);
  });
  it('trải phẳng lựa chọn và các lựa chọn của tương tác nghe, bỏ sortOrder', () => {
    expect(fragmentFields(quiz).filter(f => f.path[0] === 'choices').map(f => f.path)).toEqual([['choices', 0], ['choices', 1]]);
    const paths = fragmentFields(listening).map(f => f.path.join('.'));
    expect(paths).toContain('options.0.text');
    expect(paths).toContain('options.0.feedback');
    expect(paths).not.toContain('options.0.sortOrder');
    expect(paths).not.toContain('options.0.counterpoint');
  });
});

describe('setFragmentField', () => {
  it('đổi một ô mà không sửa đối tượng gốc', () => {
    const next = setFragmentField(quiz, ['choices', 1], 'Bố');
    expect(next.choices).toEqual(['Bà', 'Bố']);
    expect(quiz.choices).toEqual(['Bà', 'Ông']);
  });
  it('đổi ô lồng trong options', () => {
    const next = setFragmentField(listening, ['options', 0, 'text'], 'Ông');
    expect((next.options as Array<{ text: string }>)[0].text).toBe('Ông');
    expect(listening.options[0].text).toBe('Bà');
  });
});

describe('SuggestionCompare', () => {
  const suggestion: B.FindingSuggestionDto = {
    id: 1, findingId: 9, partType: 'scene_text', partId: 19, status: 'Ready',
    original: { text: 'Minh chạy một mình dưới mưa' }, suggested: { text: 'Minh đi cùng bà dưới chiếc ô' },
    explanation: 'Cho bé đi cùng người lớn.', createdAt: '2026-12-21T00:00:00Z', appliedAt: null,
  };
  it('hiện bản gốc, ô chỉnh sửa chứa bản gợi ý và lời giải thích', () => {
    const html = renderToStaticMarkup(<SuggestionCompare suggestion={suggestion} edited={suggestion.suggested!} disabled={false} onEdit={() => {}} />);
    expect(html.replace(/<[^>]+>/g, '')).toContain('Minh chạy một mình dưới mưa');
    expect(html).toContain('Minh đi cùng bà dưới chiếc ô');
    expect(html).toContain('Cho bé đi cùng người lớn.');
    expect(html).toContain('<textarea');
  });
  it('khi chưa sửa thì hiện chữ đọc được, đánh dấu từ bị bỏ và từ mới', () => {
    const html = renderToStaticMarkup(<SuggestionCompare suggestion={suggestion} edited={suggestion.suggested!} disabled onEdit={() => {}} />);
    expect(html).not.toContain('<textarea');
    expect(html).toMatch(/<del>[^<]*chạy[^<]*<\/del>/);
    expect(html).toMatch(/<ins>[^<]*đi[^<]*<\/ins>/);
  });
  it('có nút sửa tay ngay trên khung bản gợi ý, đang sửa thì đổi thành xem lại chỗ đã đổi', () => {
    const render = (disabled: boolean) => renderToStaticMarkup(
      <SuggestionCompare suggestion={suggestion} edited={suggestion.suggested!} disabled={disabled} onEdit={() => {}} onToggleEdit={() => {}} />);
    expect(render(true)).toContain('Sửa tay');
    expect(render(false)).toContain('Xem chỗ đã đổi');
  });
  it('ô khóa (từ cần giải nghĩa) không phải textarea', () => {
    const vocab: B.FindingSuggestionDto = {
      ...suggestion, partType: 'vocabulary', original: { term: 'mưa', definition: 'a', example: null },
      suggested: { term: 'mưa', definition: 'b', example: null },
    };
    const html = renderToStaticMarkup(<SuggestionCompare suggestion={vocab} edited={vocab.suggested!} disabled={false} onEdit={() => {}} />);
    expect(html).toContain('Từ cần giải nghĩa');
    expect(html).not.toContain("<textarea");
    expect(html.match(/<input/g)?.length).toBe(1); // chỉ "Giải nghĩa" (ngắn) sửa được, dạng input
  });
});

describe('hasAiFixDraft', () => {
  const draft = { isPublished: false, versionId: 2, targetVersionId: 1, reviewStatus: 'None' } as B.CreatorPublicationStatus;
  it('requires an unpublished new draft outside review', () => {
    expect(hasAiFixDraft(draft)).toBe(true);
    expect(hasAiFixDraft({ ...draft, versionId: 1 })).toBe(false);
    expect(hasAiFixDraft({ ...draft, isPublished: true })).toBe(false);
    expect(hasAiFixDraft({ ...draft, openItemId: 5 })).toBe(false);
    expect(hasAiFixDraft({ ...draft, reviewStatus: 'Pending' })).toBe(false);
  });
});

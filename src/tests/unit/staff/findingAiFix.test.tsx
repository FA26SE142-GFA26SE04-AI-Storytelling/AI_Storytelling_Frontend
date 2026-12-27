import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { listeningOptionLabels } from '@/app/types/aiStory';
import type * as B from '@/app/types/backendContracts';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import { subscribeConfirm } from '@/app/lib/confirm';
import FindingAiFixCard, {
  confirmAiFixNote,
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
  it('thông tin chung: sửa được tiêu đề, mô tả và bài học cho bé; phần truyện không có thì ẩn', () => {
    const fields = fragmentFields({ title: 'Cơn mưa', description: 'Minh đi học.', lessonMessage: 'Bé nhớ mang ô.', lesson: null });
    expect(fields.map(f => [f.label, f.multiline, f.readOnly])).toEqual([
      ['Tiêu đề', false, false], ['Mô tả truyện', true, false], ['Bài học cho bé', true, false],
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
  const option = (sortOrder: number, isMatch: boolean, role = 'None') => ({ sortOrder, isMatch, role });
  it('câu đúng/sai ghi rõ câu nào đúng; chưa biết loại thì chỉ ghi số lựa chọn', () => {
    const options = [
      { sortOrder: 1, text: 'Hình tròn.', feedback: null, evidenceLabel: 'hình tròn' },
      { sortOrder: 2, text: 'Hình tam giác.', feedback: null, evidenceLabel: null },
    ];
    expect(fragmentFields({ options }, { type: 'TrueFalse', options: [option(1, true), option(2, false)] }).map(f => f.label))
      .toEqual(['Câu đúng', 'Câu đúng: Chi tiết trong tranh', 'Câu sai']);
    expect(fragmentFields(listening).map(f => f.label)).toContain('Lựa chọn 1');
  });
  it('làm theo lời kể: ghi rõ yêu cầu, đáp án, nơi cần đặt vào và không cho sửa nơi đặt', () => {
    const options = ['Tờ giấy xanh', 'Tờ giấy vàng', 'Chiếc lá', 'Bảng gỗ', 'Bảng gỗ có tờ giấy xanh'].map((text, i) => ({ sortOrder: i + 1, text }));
    const fields = fragmentFields({ prompt: 'Bé giúp Vy dán giấy nhé!', options }, {
      type: 'FollowAction',
      options: [option(1, true, 'Item'), option(2, false, 'Item'), option(3, false, 'Item'), option(4, false, 'Target'), option(5, false, 'Result')],
    });
    expect(fields.map(f => f.label)).toEqual(
      ['Yêu cầu cho bé', 'Đáp án đúng', 'Lựa chọn sai 1', 'Lựa chọn sai 2', 'Nơi cần đặt vào', 'Cảnh sau khi đặt đúng']);
    expect(fields.map(f => f.readOnly)).toEqual([false, false, false, false, true, true]);
  });
  it('loại không chấm đúng sai thì không gọi là đáp án', () => {
    const labels = (type: string, options: ReturnType<typeof option>[]) => listeningOptionLabels(type, options);
    expect(labels('Checkpoint', [option(1, false), option(2, false)])).toEqual(['Lựa chọn 1', 'Lựa chọn 2']);
    expect(labels('CauseEffect', [option(1, false, 'Item'), option(2, false, 'Target')])).toEqual(['Kết quả', 'Nguyên nhân']);
    expect(listeningOptionLabels('CauseEffect', [2, 1].map(correctOrder => ({ isMatch: false, role: 'Target', correctOrder })))).toEqual(['Nguyên nhân 2', 'Nguyên nhân 1']);
    expect(listeningOptionLabels('FollowAction', [{ isMatch: true }, { isMatch: false }])).toEqual(['Đáp án đúng', 'Lựa chọn']);
    expect(labels('LogicPuzzle', [option(1, false, 'Fact'), option(2, true), option(3, false)])).toEqual(['Dữ kiện', 'Đáp án đúng', 'Lựa chọn sai']);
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

describe('ghi chú của người viết cho AI', () => {
  afterEach(() => vi.unstubAllGlobals());
  const card = (hasDraft: boolean) => renderToStaticMarkup(
    <FindingAiFixCard storyId={1} hasDraft={hasDraft} finding={{ id: 9, partType: 'scene_text' } as B.ModerationFindingDto} onApplied={() => {}} />);

  it('có ô ghi chú không bắt buộc; chưa có bản sửa thì khóa cùng nút gợi ý', () => {
    expect(card(true)).toContain('Bạn muốn AI sửa thế nào? (không bắt buộc)');
    expect(card(true)).toMatch(/<textarea(?![^>]*disabled)[^>]*maxLength="1000"/);
    expect(card(false)).toMatch(/<textarea[^>]*disabled/);
  });

  it('để trống ghi chú thì hỏi lại trước khi dùng lượt; đã ghi thì không hỏi', async () => {
    vi.stubGlobal('window', {});
    const asked: string[] = [];
    let answer = false;
    const off = subscribeConfirm(({ message, resolve }) => { asked.push(message); resolve(answer); });
    try {
      expect(await confirmAiFixNote('Tách câu ngắn', 3)).toBe(true);
      expect(asked).toHaveLength(0);
      expect(await confirmAiFixNote('  ', 2)).toBe(false);
      expect(asked[0]).toContain('còn 2 lượt');
      answer = true;
      expect(await confirmAiFixNote('', 2)).toBe(true);
    } finally { off(); }
  });

  it('gửi ghi chú đã bỏ khoảng trắng thừa; để trống thì không gửi', async () => {
    const send = vi.fn(async (_url: string, _init?: RequestInit) => new Response(JSON.stringify({ success: true, data: {} }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', send);
    await creatorPublicationService.createSuggestion(1, 9, '  Tách câu ngắn ');
    await creatorPublicationService.createSuggestion(1, 9, '  ');
    expect(send.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))).toEqual([{ creatorNote: 'Tách câu ngắn' }, {}]);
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

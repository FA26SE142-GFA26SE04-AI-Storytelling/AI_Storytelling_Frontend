import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';
import type { ListeningInteractionDto, QuizQuestionDto, StoryReviewDto, VocabularyItemDto } from '@/app/types/aiStory';

vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  ...(await import('@/tests/unit/helpers/hookHost')).hooks,
}));
const confirm = vi.hoisted(() => vi.fn());
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: confirm }));
vi.mock('@/app/components/Dialog', () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
// Phần chọn đoạn trong truyện cần trình duyệt thật; ở đây chỉ cần chữ đang hiện, đoạn đang tô và sự kiện chọn.
vi.mock('@/app/features/review/StoryTab', () => ({
  StoryView: ({ story, ...rest }: { story: StoryReviewDto } & Record<string, unknown>) => <div {...rest}>{story.content}</div>,
}));
const suggest = vi.hoisted(() => vi.fn());
vi.mock('@/app/services/aiStoryCreationService', async (original) => {
  const real = await original<typeof import('@/app/services/aiStoryCreationService')>();
  return { ...real, aiStoryCreationService: { ...real.aiStoryCreationService, getVocabularySuggestions: suggest } };
});
import ListeningEditor from '@/app/features/review/ListeningEditor';
import QuizPanel from '@/app/features/review/QuizPanel';
import VocabularyPanel from '@/app/features/review/VocabularyPanel';
import { quizItemsToSave } from '@/app/features/story-workflow/quizDraft';

const ITEMS: QuizQuestionDto[] = [
  { id: 1, type: 'ShortAnswer', question: 'Vì sao Kiến Đen lắc đầu?', correctAnswer: 'Vì muốn tự làm', hint: 'Bé nhớ đoạn đầu nhé', choices: [] },
  { id: 2, type: 'MultipleChoice', question: 'Kiến Đỏ đứng ở đâu?', correctAnswer: 'Phía sau', hint: null, choices: ['Phía sau', 'Phía trước', 'Bên cạnh'] },
  { id: 3, type: 'TrueFalse', question: 'Kiến Đen rất khỏe sau khi đẩy bánh?', correctAnswer: 'false', hint: null, choices: [] },
];

const FIRST = 'Kiến Đen lắc đầu vì muốn tự làm.';
const SECOND = 'Kiến Đỏ đứng ở phía sau và đẩy mẩu bánh.';
const STORY = { storyId: 5, versionId: 7, title: 'Đàn kiến mang bánh', content: `${FIRST}\n\n${SECOND}`, lesson: '' } as StoryReviewDto;

describe('Thêm, sửa, xoá câu hỏi đọc hiểu', () => {
  let host: ReturnType<typeof createHost>;
  const save = vi.fn<(items: QuizQuestionDto[], onSaved: () => void) => Promise<void>>(async (_, onSaved) => onSaved());
  const show = (over: Partial<React.ComponentProps<typeof QuizPanel>> = {}) => {
    host = createHost(() => <QuizPanel story={STORY} items={ITEMS} busy={false} disabled={false} error={null} save={save} regenerate={() => {}} regeneration={null} {...over} />);
  };
  const labelled = (label: string) => host.find((_, p) => p['aria-label'] === label) as Record<string, (e?: unknown) => void> & { value?: string; checked?: boolean; disabled?: boolean } | undefined;
  const click = async (label: string) => { labelled(label)!.onClick(); await host.settle(); };
  const type = (label: string, value: string) => { labelled(label)!.onChange({ target: { value } }); host.render(); };
  const submit = async () => { host.find((t) => t === 'form')!.onSubmit!({ preventDefault() {} } as never); await host.settle(); };
  const canSave = () => host.find((t, p) => t === 'button' && p.type === 'submit')!.disabled === false;
  const saved = () => save.mock.calls[0][0];

  beforeEach(() => { vi.clearAllMocks(); confirm.mockResolvedValue(true); });
  afterEach(() => host.unmount());

  it('sửa một câu trắc nghiệm, giữ nguyên các câu khác', async () => {
    show();
    await click('Sửa câu hỏi 2');
    expect(canSave()).toBe(false);
    type('Câu hỏi', 'Chị Kiến Vàng xếp Kiến Đỏ đứng ở đâu?');
    type('Phương án 1', 'Ở phía sau');
    await submit();
    expect(saved()).toEqual([ITEMS[0], expect.objectContaining({ id: 2, type: 'MultipleChoice', question: 'Chị Kiến Vàng xếp Kiến Đỏ đứng ở đâu?', correctAnswer: 'Ở phía sau', choices: ['Ở phía sau', 'Phía trước', 'Bên cạnh'] }), ITEMS[2]]);
    expect(host.find((t) => t === 'form')).toBeUndefined();
  });

  it('thêm và bớt phương án; bỏ phương án đúng thì phải chọn lại', async () => {
    show();
    await click('Sửa câu hỏi 2');
    await click('Thêm phương án');
    type('Phương án 4', 'Về tổ');
    await click('Xóa phương án 1');
    expect(canSave()).toBe(false);
    expect(host.text()).toContain('Chọn đáp án đúng');
    labelled('Phương án 3 là đáp án đúng')!.onChange();
    host.render();
    await submit();
    expect(saved()[1]).toMatchObject({ choices: ['Phía trước', 'Bên cạnh', 'Về tổ'], correctAnswer: 'Về tổ' });
  });

  it('thêm câu đúng/sai mới, không gửi id', async () => {
    show();
    await click('Thêm câu hỏi');
    type('Dạng câu hỏi', 'TrueFalse');
    type('Câu hỏi', 'Các bạn cùng nhau mang bánh về tổ?');
    expect(canSave()).toBe(false);
    host.button('Đúng')!.onClick();
    host.render();
    await submit();
    expect(saved()).toHaveLength(4);
    expect(saved()[3]).toEqual({ type: 'TrueFalse', question: 'Các bạn cùng nhau mang bánh về tổ?', correctAnswer: 'true', choices: null, hint: null });
  });

  it('chặn câu trùng, thiếu đáp án và phương án giống nhau', async () => {
    show();
    await click('Sửa câu hỏi 1');
    type('Câu hỏi', 'kiến đỏ đứng ở đâu? ');
    expect(host.text()).toContain('Câu hỏi này đã có trong danh sách.');
    type('Câu hỏi', 'Vì sao?');
    type('Đáp án', ' ');
    expect(canSave()).toBe(false);
    host.button('Hủy')!.onClick();
    host.render();
    await click('Sửa câu hỏi 2');
    type('Phương án 2', 'phía sau');
    expect(host.text()).toContain('Các phương án phải khác nhau.');
    await submit();
    expect(save).not.toHaveBeenCalled();
  });

  it('câu trả lời ngắn chỉ cách ghi nhiều đáp án bằng dấu |, các dạng khác thì không', async () => {
    show();
    await click('Thêm câu hỏi');
    expect(host.text()).not.toContain('dấu |');
    type('Dạng câu hỏi', 'ShortAnswer');
    expect(host.text()).toContain('cách nhau bằng dấu |');
    type('Câu hỏi', 'Kiến Đen mang thứ gì về tổ?');
    type('Đáp án', 'bánh | mẩu bánh');
    await submit();
    expect(saved()[3]).toMatchObject({ type: 'ShortAnswer', correctAnswer: 'bánh | mẩu bánh', choices: null });
  });

  it('luôn cho thấy đang có gì và còn thiếu gì để duyệt được', () => {
    show();
    expect(host.text()).toMatch(/Trắc nghiệm\s*1/);
    expect(host.text()).toContain('Đã đủ số câu và đủ ba dạng.');
    host.unmount();
    show({ items: [ITEMS[1], { ...ITEMS[1], id: 9, question: 'Câu khác?', needsReview: true }] });
    expect(host.text()).toContain('Để duyệt được truyện, còn cần: thêm 1 câu (ít nhất 3 câu); câu dạng Đúng / Sai; câu dạng Trả lời ngắn; xem lại 1 câu “Cần xem lại”.');
  });

  it('bấm "Cách tạo câu hỏi" thì hiện hướng dẫn từng dạng, bấm lại thì đóng', async () => {
    show();
    expect(host.text()).not.toContain('Ví dụ:');
    await click('Cách tạo câu hỏi');
    expect(labelled('Cách tạo câu hỏi')!['aria-expanded' as never]).toBe(true);
    expect(host.text().match(/Ví dụ:/g)).toHaveLength(3);
    expect(host.text()).toContain('Đối chiếu đáp án với truyện');
    await click('Cách tạo câu hỏi');
    expect(host.text()).not.toContain('Ví dụ:');
  });

  it('trong biểu mẫu, hướng dẫn đổi theo dạng câu đang chọn', async () => {
    show();
    await click('Thêm câu hỏi');
    expect(host.text()).toContain('chọn ô tròn ở phương án đúng');
    type('Dạng câu hỏi', 'TrueFalse');
    expect(host.text()).toContain('Viết một câu kể');
    expect(host.text()).not.toContain('chọn ô tròn ở phương án đúng');
  });

  const pick = (text: string | null) => {
    const start = text === null ? 0 : STORY.content.indexOf(text);
    (host.find((_, p) => typeof p.onSelect === 'function' && 'selectable' in p)!.onSelect as unknown as (s: unknown) => void)(text === null ? null : { start, endExclusive: start + text.length, text });
    host.render();
  };
  const picked = () => (host.find((_, p) => typeof p.onSelect === 'function' && 'selectable' in p)!.selection as unknown as { text: string } | null)?.text ?? null;

  it('viết câu hỏi thì đọc được truyện ngay bên cạnh, và lưu kèm đoạn đã chọn làm căn cứ', async () => {
    show();
    expect(host.text()).not.toContain(SECOND);
    await click('Thêm câu hỏi');
    expect(host.text()).toContain('Đàn kiến mang bánh');
    expect(host.text()).toContain(FIRST);
    expect(host.text()).toContain(SECOND);
    type('Dạng câu hỏi', 'ShortAnswer');
    type('Câu hỏi', 'Kiến Đỏ đẩy thứ gì?');
    type('Đáp án', 'mẩu bánh');
    pick(SECOND);
    expect(picked()).toBe(SECOND);
    await submit();
    expect(saved()[3]).toMatchObject({ question: 'Kiến Đỏ đẩy thứ gì?', sourceQuote: SECOND });
  });

  it('không chọn đoạn nào vẫn lưu được', async () => {
    show();
    await click('Thêm câu hỏi');
    type('Dạng câu hỏi', 'ShortAnswer');
    type('Câu hỏi', 'Kiến Đỏ đẩy thứ gì?');
    type('Đáp án', 'mẩu bánh');
    await submit();
    expect(saved()[3]).not.toHaveProperty('sourceQuote');
  });

  it('sửa câu cũ thì tô sẵn đoạn căn cứ; đổi đoạn là lưu được; bỏ chọn thì về đoạn cũ', async () => {
    show({ items: [{ ...ITEMS[0], sourceQuote: FIRST }, ITEMS[1], ITEMS[2]] });
    await click('Sửa câu hỏi 1');
    expect(picked()).toBe(FIRST);
    expect(canSave()).toBe(false);
    pick(SECOND);
    expect(canSave()).toBe(true);
    pick(null);
    expect(picked()).toBe(FIRST);
    pick(SECOND);
    await submit();
    expect(saved()[0]).toMatchObject({ id: 1, sourceQuote: SECOND });
  });

  it('đoạn căn cứ cũ không còn khớp truyện thì không gửi lại', async () => {
    show({ items: [{ ...ITEMS[0], sourceQuote: 'Câu đã bị sửa.', needsReview: true }, ITEMS[1], ITEMS[2]] });
    await click('Sửa câu hỏi 1');
    expect(picked()).toBeNull();
    await submit();
    expect(saved()[0]).not.toHaveProperty('sourceQuote');
    expect(saved()[0]).toMatchObject({ id: 1, reviewed: true });
  });

  it('đoạn chọn dài quá mức máy chủ nhận thì báo trước khi lưu', async () => {
    const long = 'a'.repeat(4001);
    show({ story: { ...STORY, content: long } });
    await click('Sửa câu hỏi 1');
    (host.find((_, p) => typeof p.onSelect === 'function' && 'selectable' in p)!.onSelect as unknown as (s: unknown) => void)({ start: 0, endExclusive: 4001, text: long });
    host.render();
    expect(canSave()).toBe(false);
    expect(host.text()).toContain('Đoạn làm căn cứ dài quá');
  });

  it('xoá gợi ý thì gửi chuỗi rỗng để máy chủ bỏ gợi ý cũ', async () => {
    show();
    await click('Sửa câu hỏi 1');
    const hint = host.find((t, p) => t === 'input' && p.value === 'Bé nhớ đoạn đầu nhé')!;
    (hint.onChange as unknown as (e: unknown) => void)({ target: { value: '' } });
    host.render();
    await submit();
    expect(saved()[0]).toMatchObject({ id: 1, hint: '' });
  });

  it('xoá câu sau khi hỏi lại, nói trước khi việc đó làm truyện chưa duyệt được', async () => {
    show();
    confirm.mockResolvedValueOnce(false);
    await click('Xóa câu hỏi 3');
    expect(save).not.toHaveBeenCalled();
    const message: string = confirm.mock.calls[0][0];
    expect(message).toContain('ít nhất 3 câu');
    // Hộp xác nhận lấy phần đến dấu "?" đầu tiên làm tiêu đề, nên câu hỏi (cũng có "?") phải nằm sau.
    expect(message.slice(0, message.indexOf('?') + 1)).toBe('Xóa câu hỏi 3?');
    expect(message).toContain('“Kiến Đen rất khỏe sau khi đẩy bánh?”');
    await click('Xóa câu hỏi 3');
    expect(saved()).toEqual([ITEMS[0], ITEMS[1]]);
  });

  it('gọi tên dạng câu giống nhãn trên danh sách', async () => {
    show();
    await click('Xóa câu hỏi 1');
    expect(confirm.mock.calls[0][0]).toContain('“Trả lời ngắn”');
    await click('Thêm câu hỏi');
    expect(host.text()).not.toContain('Tự luận ngắn');
  });

  it('còn đủ câu và đủ dạng thì xoá không cảnh báo thêm', async () => {
    show({ items: [...ITEMS, { ...ITEMS[2], id: 4, question: 'Câu khác?' }] });
    await click('Xóa câu hỏi 4');
    expect(confirm.mock.calls[0][0]).not.toContain('chưa duyệt được');
  });

  it('câu "Cần xem lại" lưu được ngay để xác nhận vẫn đúng', async () => {
    show({ items: [{ ...ITEMS[0], needsReview: true }, ITEMS[1], ITEMS[2]] });
    await click('Sửa câu hỏi 1');
    expect(canSave()).toBe(true);
    await submit();
    expect(saved()[0]).toMatchObject({ id: 1, reviewed: true });
    expect(saved()[1]).not.toHaveProperty('reviewed');
  });

  it('khoá mọi nút khi đang bận hoặc có đề xuất của AI, và giữ form khi lưu lỗi', async () => {
    show({ disabled: true });
    for (const label of ['Thêm câu hỏi', 'Sửa câu hỏi 1', 'Xóa câu hỏi 1']) expect(labelled(label)!.disabled).toBe(true);
    host.unmount();
    save.mockImplementationOnce(async () => {});
    show({ error: 'Máy chủ từ chối.' });
    await click('Sửa câu hỏi 1');
    expect(host.text()).not.toContain('Máy chủ từ chối.');
    type('Đáp án', 'Vì chú tự tin');
    await submit();
    expect(host.text()).toContain('Máy chủ từ chối.');
  });
});

describe('quizItemsToSave', () => {
  it('đổi dữ liệu cũ về dạng máy chủ nhận, không đụng câu đã đúng dạng', () => {
    expect(quizItemsToSave([
      { id: 1, type: 'true_false', question: 'A?', correctAnswer: 'Sai', choices: null },
      { id: 2, type: 'TrueFalse', question: 'B?', correctAnswer: 'False', choices: [] },
    ])).toEqual([
      { id: 1, type: 'TrueFalse', question: 'A?', correctAnswer: 'false', choices: null },
      { id: 2, type: 'TrueFalse', question: 'B?', correctAnswer: 'False', choices: [] },
    ]);
  });
});

describe('Sửa hoạt động khi nghe', () => {
  const option = (id: number, text: string, isMatch: boolean) => ({ id, sortOrder: id, text, isMatch, role: 0, feedback: null, correctOrder: null, blockId: null, sourceQuote: null, imageDescription: text });
  const ITEM = { id: 9, type: 'WhoSaidIt', targetAge: 6, anchorOffset: STORY.content.length, sourceQuote: 'Kiến Đen lắc đầu', matchFeedback: 'Giỏi lắm!',
    options: [option(1, 'Kiến Đen', true), option(2, 'Kiến Đỏ', false)] } as unknown as ListeningInteractionDto;
  const saveListening = vi.fn();
  let host: ReturnType<typeof createHost>;
  const submitButton = () => host.find((t, p) => t === 'button' && p.type === 'submit')!;
  const submit = async () => { host.find((t) => t === 'form')!.onSubmit!({ preventDefault() {} } as never); await host.settle(); };

  beforeEach(() => {
    vi.clearAllMocks();
    host = createHost(() => <ListeningEditor item={ITEM} story={STORY} versionId={7} locked={false} onClose={() => {}}
      review={{ busy: false, error: null, saveListening } as unknown as React.ComponentProps<typeof ListeningEditor>['review']} />);
  });
  afterEach(() => host.unmount());

  it('chọn câu khác trong truyện và đổi đáp án đúng rồi lưu', async () => {
    expect(submitButton().disabled).toBe(true);
    const text = host.find((_, p) => p.selectable === true) as unknown as { onSelect: (s: { text: string } | null) => void };
    text.onSelect({ text: 'Kiến Đỏ đứng ở phía sau' }); host.render();
    (host.find((_, p) => p['aria-label'] === 'Đáp án đúng: Kiến Đỏ') as unknown as { onChange: () => void }).onChange(); host.render();
    expect(host.text()).toContain('xem lại các ô Phản hồi và Giải thích');
    await submit();
    expect(saveListening).toHaveBeenCalledWith(9, { versionId: 7, sourceQuote: 'Kiến Đỏ đứng ở phía sau', options: [{ id: 1, isMatch: false }, { id: 2, isMatch: true }] }, expect.any(Function));
  });

  it('đoạn quá dài thì báo lý do và chưa cho lưu', async () => {
    const text = host.find((_, p) => p.selectable === true) as unknown as { onSelect: (s: { text: string } | null) => void };
    text.onSelect({ text: `${FIRST}\n\n${SECOND}` }); host.render();
    expect(host.text()).toContain('tối đa 12 từ');
    expect(submitButton().disabled).toBe(true);
    await submit();
    expect(saveListening).not.toHaveBeenCalled();
  });
});

describe('Thêm từ vựng từ nội dung truyện', () => {
  let host: ReturnType<typeof createHost>;
  const save = vi.fn<(items: VocabularyItemDto[], onSaved: () => void) => Promise<void>>(async (_, onSaved) => onSaved());
  const view = () => host.find((_, p) => typeof p.onSelect === 'function' && 'selectable' in p)! as unknown as { onSelect: (s: unknown) => void; selection: { text: string } | null };
  const pick = (text: string | null) => {
    const start = text === null ? 0 : STORY.content.indexOf(text);
    view().onSelect(text === null ? null : { start, endExclusive: start + text.length, text });
    host.render();
  };
  const field = (tag: string, at = 0) => host.find((t) => t === tag && at-- === 0) as unknown as { value: string; onChange: (e: unknown) => void };
  const fill = (tag: string, at: number, value: string) => { field(tag, at).onChange({ target: { value } }); host.render(); };
  const canSave = () => host.find((t, p) => t === 'button' && p.type === 'submit')!.disabled === false;

  const SUGGESTED = { dictionaryAvailable: true, dictionary: ['Miếng nhỏ vỡ ra.'], dictionaryUrl: 'https://vi.wiktionary.org/wiki/m', stories: [{ definition: 'Một chút bánh.', storyTitle: 'Gấu làm bánh' }] };
  const wait = async (ms = 500) => { await vi.advanceTimersByTimeAsync(ms); await host.settle(); };

  beforeEach(async () => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    suggest.mockResolvedValue({ success: true, data: SUGGESTED });
    host = createHost(() => <VocabularyPanel story={STORY} items={[]} busy={false} disabled={false} error={null} save={save} regenerate={() => {}} />);
    host.button('Thêm từ')!.onClick();
    await host.settle();
  });
  afterEach(() => { host.unmount(); vi.useRealTimers(); });

  it('truyện hiện ngay bên cạnh; bôi đen một từ thì điền sẵn từ và câu, chỉ còn nhập nghĩa', async () => {
    expect(host.text()).toContain(FIRST);
    expect(host.text()).toContain(SECOND);
    pick('mẩu bánh');
    expect(field('input').value).toBe('mẩu bánh');
    expect(field('textarea', 0).value).toBe(SECOND);
    expect(view().selection?.text).toBe(SECOND);
    fill('textarea', 1, 'Một miếng bánh nhỏ.');
    (host.find((t) => t === 'form')!.onSubmit as unknown as (e: unknown) => void)({ preventDefault() {} });
    await host.settle();
    expect(save.mock.calls[0][0]).toEqual([{ term: 'mẩu bánh', definition: 'Một miếng bánh nhỏ.', sourceQuote: SECOND }]);
  });

  it('chọn cả câu thì giữ từ đang nhập và đổi ngữ cảnh; bỏ chọn thì về câu gợi ý', () => {
    fill('input', 0, 'Kiến');
    fill('textarea', 1, 'Con vật nhỏ.');
    expect(field('textarea', 0).value).toBe(FIRST);
    pick(SECOND);
    expect(field('input').value).toBe('Kiến');
    expect(field('textarea', 0).value).toBe(SECOND);
    expect(canSave()).toBe(true);
    pick(null);
    expect(field('textarea', 0).value).toBe(FIRST);
  });

  it('chọn từ xong thì hiện nghĩa từ từ điển và từ truyện cũ; bấm một nghĩa là điền để sửa, chưa lưu', async () => {
    expect(suggest).not.toHaveBeenCalled();
    pick('mẩu bánh');
    await wait();
    expect(suggest).toHaveBeenCalledTimes(1);
    expect(suggest).toHaveBeenCalledWith(5, 'mẩu bánh', expect.anything());
    expect(host.text()).toContain('Gấu làm bánh');
    expect(host.find((t, p) => t === 'a' && p.href === SUGGESTED.dictionaryUrl)).toBeDefined();
    host.button('Miếng nhỏ vỡ ra.')!.onClick();
    host.render();
    expect(field('textarea', 1).value).toBe('Miếng nhỏ vỡ ra.');
    host.button('Một chút bánh.')!.onClick();
    host.render();
    fill('textarea', 1, 'Một chút bánh nhỏ.');
    expect(save).not.toHaveBeenCalled();
    expect(canSave()).toBe(true);
    await wait();
    expect(suggest).toHaveBeenCalledTimes(1);
  });

  it('chỉ tra khi ngừng gõ và từ có trong truyện', async () => {
    fill('input', 0, 'Ki');
    await wait(100);
    fill('input', 0, 'Kiến');
    await wait(100);
    fill('input', 0, 'Kiến Đen');
    await wait();
    fill('input', 0, 'cầu vồng');
    await wait();
    expect(suggest.mock.calls.map((c) => c[1])).toEqual(['Kiến Đen']);
  });

  it('từ điển bận, không có nghĩa nào hoặc lỗi mạng thì nói rõ và vẫn tự viết được', async () => {
    suggest.mockResolvedValue({ success: true, data: { ...SUGGESTED, dictionaryAvailable: false, dictionary: [], dictionaryUrl: null } });
    pick('mẩu bánh');
    await wait();
    expect(host.text()).toContain('Từ điển đang bận');
    expect(host.button('Một chút bánh.')).toBeDefined();
    suggest.mockResolvedValue({ success: true, data: { dictionaryAvailable: true, dictionary: [], dictionaryUrl: null, stories: [] } });
    pick('Kiến Đỏ');
    await wait();
    expect(host.text()).toContain('Chưa có nghĩa gợi ý cho từ này');
    suggest.mockResolvedValue({ success: false, status: 0, data: null, message: 'mất mạng' });
    pick('Kiến Đen');
    await wait();
    expect(host.text()).toContain('Chưa tải được gợi ý');
    fill('textarea', 1, 'Tên một bạn kiến.');
    expect(canSave()).toBe(true);
  });
});

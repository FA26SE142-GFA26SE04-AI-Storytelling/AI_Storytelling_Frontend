import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';
import type { OutlineVersionDto, RegenerationCounter, StoryElementsDto } from '@/app/types/aiStory';

vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  ...(await import('@/tests/unit/helpers/hookHost')).hooks,
}));
const api = vi.hoisted(() => ({
  editOutlineSection: vi.fn(), regenerateOutline: vi.fn(), editOutline: vi.fn(), getOutlineVersions: vi.fn(), getOutlineVersion: vi.fn(), updateStoryElements: vi.fn(),
}));
const confirm = vi.hoisted(() => vi.fn());
vi.mock('@/app/services/aiStoryCreationService', () => ({ aiStoryCreationService: api }));
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: confirm }));
vi.mock('@/app/features/story-workflow/approveSlot', () => ({ useRegisterApprove: () => false }));
vi.mock('@/app/features/story-workflow/useStoryAiBudget', async (original) => ({
  ...await original<typeof import('@/app/features/story-workflow/useStoryAiBudget')>(),
  useStoryAiBudget: () => ({ budget: null, failed: false, refresh: () => {} }), useRetryLock: () => null,
}));
import OutlinePanel from '@/app/features/studio/OutlinePanel';
import { charactersInText } from '@/app/features/story-workflow/aiStoryInputFlowUtils';

const VERSION: OutlineVersionDto = {
  id: 10, versionNo: 4, editType: 'Initial', title: 'Chiếc hộp', opening: 'Mở hiện tại', development: 'Giữa hiện tại', ending: 'Kết hiện tại', lesson: 'Biết chia sẻ',
  isCurrent: true, editorUserId: null, outlineApprovedByUserId: null, outlineApprovedAt: null, createdAt: '2026-12-29T00:00:00Z',
};
const OLD = { ...VERSION, id: 8, versionNo: 2, title: 'Bản cũ', opening: 'Mở cũ', development: 'Giữa cũ', ending: 'Kết cũ', lesson: null, isCurrent: false };
const PROPOSAL = { section: 'ending', text: 'Kết hiện tại thật vui', explanation: 'Đã làm kết vui hơn.', notes: ['Tên Mun chưa có trong ô Nhân vật.'], usage: { used: 1, limit: 5, remaining: 4 } };
const counter = (remaining: number, limit: number): RegenerationCounter => ({ used: limit - remaining, limit, remaining });

describe('Sửa dàn ý theo ý người dùng', () => {
  let host: ReturnType<typeof createHost>;
  const onChanged = vi.fn();
  const mount = (over: { rewrites?: number; edits?: number | null; elements?: Partial<StoryElementsDto>; reopened?: boolean; checked?: string[] | null } = {}) => {
    const elements = over.elements && { characters: [], setting: null, edited: false, needsOutlineRefresh: false, minimumCharacters: 0, ...over.elements };
    const edits = over.edits === undefined ? 5 : over.edits;
    const regeneration = counter(over.rewrites ?? 3, 3);
    const sectionEdit = edits === null ? undefined : counter(edits, 5);
    host = createHost(() => <OutlinePanel storyId={9} version={VERSION} regeneration={regeneration} sectionEdit={sectionEdit}
      storyElements={elements} checkedParts={over.checked} editable reopened={over.reopened} visible onReveal={() => {}} onApproved={() => {}} onChanged={onChanged} />);
  };
  const box = (label: string) => host.find((type, p) => type === 'textarea' && p['aria-label'] === label) as { value: string; disabled?: boolean; onChange: (e: unknown) => void };
  const type = (label: string, value: string) => { box(label).onChange({ target: { value } }); host.render(); };
  const click = async (name: string) => { host.button(name)!.onClick(); await host.settle(); };
  const askEnding = async (wish = 'Kết thúc vui hơn') => {
    await click('Nhờ AI sửa Kết thúc');
    type('Bạn muốn sửa Kết thúc thế nào?', wish);
    await click('AI sửa phần này (còn 5)');
  };

  beforeEach(() => {
    vi.clearAllMocks();
    api.editOutlineSection.mockResolvedValue({ success: true, message: '', data: PROPOSAL });
    api.regenerateOutline.mockResolvedValue({ success: true, message: '', data: null });
    api.editOutline.mockResolvedValue({ success: true, message: '', data: VERSION });
    api.updateStoryElements.mockResolvedValue({ success: true, message: '', data: null });
    api.getOutlineVersions.mockResolvedValue({ success: true, data: [OLD, VERSION] });
    api.getOutlineVersion.mockImplementation(async (_: number, no: number) => ({ success: true, data: no === 2 ? OLD : VERSION }));
    confirm.mockResolvedValue(true);
  });
  afterEach(() => host.unmount());

  it('gửi đúng phần, lời dặn và chữ đang hiện trên màn hình, kể cả chưa lưu', async () => {
    mount();
    type('Mở đầu', 'Mở vừa gõ');
    await askEnding('  Kết thúc vui hơn ');
    expect(api.editOutlineSection).toHaveBeenCalledWith(9, 4, expect.objectContaining({
      section: 'ending', instruction: 'Kết thúc vui hơn', title: 'Chiếc hộp', opening: 'Mở vừa gõ', development: 'Giữa hiện tại', ending: 'Kết hiện tại', lesson: 'Biết chia sẻ',
    }));
  });

  it('cho xem bản cũ và bản AI viết, chưa đổi gì cho tới khi bấm Dùng', async () => {
    mount();
    await askEnding();
    expect(host.text()).toContain('Đã làm kết vui hơn.');
    expect(host.text()).toContain('Tên Mun chưa có trong ô Nhân vật.');
    expect(host.text()).toContain('thật vui');
    expect(box('Kết thúc').value).toBe('Kết hiện tại');
    // Chưa chọn thì không duyệt hay lưu nhầm bản cũ, và không gõ đè lên phần đang so sánh.
    expect(box('Kết thúc').disabled).toBe(true);
    expect(host.button('Duyệt dàn ý và viết truyện')!.disabled).toBe(true);

    await click('Dùng bản này');
    expect(box('Kết thúc').value).toBe('Kết hiện tại thật vui');
    expect(box('Mở đầu').value).toBe('Mở hiện tại');
    expect(api.editOutline).not.toHaveBeenCalled();
    expect(host.button('Lưu chỉnh sửa')).toBeTruthy();
    expect(host.button('Duyệt dàn ý và viết truyện')!.disabled).toBe(false);
  });

  it('bấm Bỏ thì giữ nguyên chữ cũ; số lượt còn lại giảm theo máy chủ', async () => {
    mount();
    await askEnding();
    await click('Bỏ, giữ bản cũ');
    expect(box('Kết thúc').value).toBe('Kết hiện tại');
    expect(host.button('Lưu chỉnh sửa')).toBeUndefined();
    await click('Nhờ AI sửa Kết thúc');
    expect(host.button('AI sửa phần này (còn 4)')).toBeTruthy();
  });

  it('AI không làm được thì nói rõ lý do, giữ lời dặn để sửa lại và gửi mã mới', async () => {
    api.editOutlineSection.mockResolvedValue({ success: false, message: 'AI chưa làm đúng hết lời dặn. Chưa làm được: thêm mèo.', data: null });
    mount();
    await askEnding();
    expect(host.text()).toContain('Chưa làm được: thêm mèo.');
    expect(box('Bạn muốn sửa Kết thúc thế nào?').value).toBe('Kết thúc vui hơn');
    expect(box('Kết thúc').value).toBe('Kết hiện tại');
    const first = api.editOutlineSection.mock.calls[0][2].operationKey;
    // Gửi lại y nguyên: cùng mã, để lượt đã xong mà rớt mạng không bị tính hai lần.
    await click('AI sửa phần này (còn 5)');
    expect(api.editOutlineSection.mock.calls[1][2].operationKey).toBe(first);
    type('Bạn muốn sửa Kết thúc thế nào?', 'Thêm mèo Mun');
    await click('AI sửa phần này (còn 5)');
    expect(api.editOutlineSection.mock.calls[2][2].operationKey).not.toBe(first);
  });

  it('lời dặn trống thì chưa gửi được; hết lượt hoặc máy chủ cũ thì không mời nhờ AI', async () => {
    mount();
    await click('Nhờ AI sửa Kết thúc');
    expect(host.button('AI sửa phần này (còn 5)')!.disabled).toBe(true);
    host.unmount();
    mount({ edits: 0 });
    expect(host.button('Nhờ AI sửa Kết thúc')!.disabled).toBe(true);
    host.unmount();
    mount({ edits: null });
    expect(host.button('Nhờ AI sửa Kết thúc')).toBeUndefined();
  });

  it('hết lượt viết lại: chỉ ra cách sửa còn dùng được', () => {
    mount({ rewrites: 0 });
    expect(host.text()).toContain('Bạn vẫn sửa trực tiếp trong từng ô, không tốn lượt');
    expect(host.text()).toContain('còn 5 lần');
    host.unmount();
    mount({ rewrites: 0, edits: 0 });
    expect(host.text()).toContain('Bạn vẫn sửa trực tiếp trong từng ô, không tốn lượt');
    expect(host.text()).not.toContain('Nhờ AI sửa ở từng phần');
    host.unmount();
    mount({ rewrites: 1 });
    expect(host.text()).not.toContain('Bạn vẫn sửa trực tiếp');
  });

  it('gửi điều muốn đổi khi viết lại; để trống thì như trước', async () => {
    mount();
    await click('Viết lại (còn 3)');
    expect(api.regenerateOutline.mock.calls[0][2]).not.toHaveProperty('instruction');
    type('Bạn muốn đổi gì khi viết lại?', ' Bớt nhân vật ');
    await click('Viết lại (còn 3)');
    expect(api.regenerateOutline.mock.calls[1][2]).toMatchObject({ instruction: 'Bớt nhân vật' });
  });

  const keepBox = () => host.find((t, p) => t === 'input' && p.type === 'checkbox') as { checked: boolean; disabled?: boolean; onChange: (e: unknown) => void };
  const typeTitle = (value: string) => { (host.find((t, p) => t === 'input' && String(p.className).includes('display')) as { onChange: (e: unknown) => void }).onChange({ target: { value } }); host.render(); };

  it('mặc định giữ tên truyện khi viết lại; bỏ chọn thì AI đặt tên mới', async () => {
    mount();
    expect(host.text()).toContain('Giữ tên truyện “Chiếc hộp”');
    expect(keepBox().checked).toBe(true);
    await click('Viết lại (còn 3)');
    expect(api.regenerateOutline.mock.calls[0]).toEqual([9, 4, expect.objectContaining({ keepTitle: true })]);
    expect(api.editOutline).not.toHaveBeenCalled();
    keepBox().onChange({ target: { checked: false } });
    host.render();
    await click('Viết lại (còn 3)');
    expect(api.regenerateOutline.mock.calls[1][2]).toMatchObject({ keepTitle: false });
  });

  it('hết lượt viết lại: vẫn thấy ô giữ tên nhưng khoá, và nói rõ vì sao', () => {
    mount({ rewrites: 0 });
    expect(host.text()).toContain('Giữ tên truyện “Chiếc hộp”');
    expect(keepBox().disabled).toBe(true);
    expect(host.text()).toContain('Truyện đã hết lượt viết lại');
    expect(host.text()).not.toContain('Tình tiết mới sẽ hợp với tên này');
    host.unmount();
    mount({ rewrites: 1 });
    expect(keepBox().disabled).toBe(false);
    expect(host.text()).not.toContain('Truyện đã hết lượt viết lại');
    host.unmount();
    // Dàn ý đã duyệt chỉ sửa tay được, không viết lại nên không cần ô này.
    mount({ reopened: true });
    expect(host.text()).not.toContain('Giữ tên truyện');
  });

  it('cho biết dàn ý viết lại đã được soát những gì; đang sửa dở thì ẩn', () => {
    mount({ checked: ['request', 'topic', 'characters', 'lesson', 'title', 'something_new'] });
    for (const label of ['Đúng lời dặn', 'Đúng ý tưởng', 'Đúng nhân vật', 'Đúng bài học', 'Hợp tên truyện']) expect(host.text()).toContain(label);
    expect(host.text()).not.toContain('something_new');
    expect(host.text()).toContain('bạn vẫn nên đọc lại');
    typeTitle('Hộp bút mới');
    expect(host.text()).not.toContain('Đúng ý tưởng');
  });

  it('chỉ nêu phần đã soát; bản chưa soát thì không hiện gì', () => {
    mount({ checked: ['topic', 'lesson'] });
    expect(host.text()).toContain('Đúng ý tưởng');
    expect(host.text()).not.toContain('Đúng nhân vật');
    expect(host.text()).not.toContain('Hợp tên truyện');
    for (const checked of [null, undefined, [], ['something_new']]) {
      host.unmount();
      mount({ checked });
      expect(host.text()).not.toContain('AI đã soát');
    }
  });

  it('đặt ý tưởng, nhân vật, bài học đã nhập cạnh dàn ý kể cả khi AI chưa soát', () => {
    mount({ elements: { topic: 'Mít tìm hộp bút', lesson: 'Biết trả lại đồ', characters: ['Mít – cậu bé tò mò', 'Na'] } });
    expect(host.text()).toContain('Bám sát yêu cầu của bạn');
    expect(host.text()).toContain('AI chưa soát');
    expect(host.text()).toContain('Mít tìm hộp bút');
    expect(host.text()).toContain('Bạn đã nhập: Biết trả lại đồ');
    expect(host.text()).not.toContain('Đúng ý tưởng');
    // Tên nhân vật được dò ngay trong chữ đang hiện, không cần AI.
    expect(host.text()).toContain('Mít: chưa thấy tên');
    type('Mở đầu', 'Mít và Na ra sân.');
    expect(host.text()).not.toContain('chưa thấy tên');
  });

  it('bài học không đổi thì không nhắc lại; máy chủ cũ không trả ý tưởng thì vẫn chạy', () => {
    mount({ elements: { topic: 'Mít tìm hộp bút', lesson: 'Biết chia sẻ ' } });
    expect(host.text()).not.toContain('Bạn đã nhập');
    host.unmount();
    mount({ elements: { characters: ['Mít'] } });
    expect(host.text()).toContain('Mít: chưa thấy tên');
    expect(host.text()).not.toContain('Ý tưởng');
  });

  it('hai mục Nhân vật và Lịch sử dùng chung một vùng nội dung: mở mục này thì mục kia đóng, bấm lại thì đóng', async () => {
    mount({ elements: { characters: ['Mít'] } });
    const state = () => [host.button('Nhân vật và bối cảnh')!['aria-expanded'], host.button('Lịch sử dàn ý')!['aria-expanded']];
    const hidden = (id: string) => host.find((_, p) => p.id === id)!.hidden;
    expect(state()).toEqual([false, false]);
    await click('Nhân vật và bối cảnh');
    expect(state()).toEqual([true, false]);
    expect([hidden('outline-elements'), hidden('outline-history')]).toEqual([false, true]);
    await click('Lịch sử dàn ý');
    expect(state()).toEqual([false, true]);
    expect([hidden('outline-elements'), hidden('outline-history')]).toEqual([true, false]);
    await click('Lịch sử dàn ý');
    expect(state()).toEqual([false, false]);
  });

  it('chưa có nhân vật hoặc nhân vật vừa đổi thì mở sẵn mục Nhân vật, người dùng vẫn đóng được', async () => {
    mount({ elements: { characters: ['Mít'], needsOutlineRefresh: true } });
    expect(host.button('Nhân vật và bối cảnh')!['aria-expanded']).toBe(true);
    await click('Nhân vật và bối cảnh');
    expect(host.button('Nhân vật và bối cảnh')!['aria-expanded']).toBe(false);
  });

  it('dò tên nhân vật: không phân biệt hoa thường, không nhầm một phần của tên khác, bỏ qua câu mô tả dài', () => {
    expect(charactersInText(['Chồn Bông Xám - Chú chồn con', 'Na', 'Một chú mèo đen rất thông minh', 'An: bạn thân'], 'chồn bông xám gặp Nam, rồi AN tới.'))
      .toEqual([{ name: 'Chồn Bông Xám', found: true }, { name: 'Na', found: false }, { name: 'Một chú mèo đen rất thông minh', found: null }, { name: 'An', found: true }]);
  });

  it('tên hoặc bài học vừa sửa được lưu trước để AI viết theo đúng chữ mới', async () => {
    api.editOutline.mockResolvedValue({ success: true, message: '', data: { ...VERSION, id: 11, versionNo: 5, title: 'Hộp bút mới' } });
    mount();
    typeTitle('Hộp bút mới');
    expect(host.text()).toContain('Giữ tên truyện “Hộp bút mới”');
    await click('Viết lại (còn 3)');
    expect(api.editOutline).toHaveBeenCalledWith(9, 4, expect.objectContaining({ title: 'Hộp bút mới', lesson: 'Biết chia sẻ' }));
    expect(api.regenerateOutline.mock.calls[0][1]).toBe(5);
  });

  it('phần AI vừa sửa mà chưa lưu cũng được lưu trước khi viết lại', async () => {
    api.editOutline.mockResolvedValue({ success: true, message: '', data: { ...VERSION, id: 11, versionNo: 5 } });
    mount();
    await askEnding();
    await click('Dùng bản này');
    await click('Viết lại (còn 3)');
    expect(api.editOutline).toHaveBeenCalledWith(9, 4, expect.objectContaining({ opening: 'Mở hiện tại', ending: 'Kết hiện tại thật vui' }));
    expect(api.regenerateOutline.mock.calls[0][1]).toBe(5);
  });

  it('đổi bối cảnh rồi viết lại thì phần dàn ý chưa lưu cũng được lưu trước', async () => {
    api.editOutline.mockResolvedValue({ success: true, message: '', data: { ...VERSION, id: 11, versionNo: 5 } });
    mount({ elements: { characters: ['Mèo Mun'], setting: 'Khu vườn' } });
    type('Diễn biến', 'Giữa vừa gõ');
    (host.find((kind, p) => kind === 'input' && p.maxLength === 300) as { onChange: (e: unknown) => void }).onChange({ target: { value: 'Bờ sông' } });
    host.render();
    await click('Lưu và viết lại dàn ý');
    expect(api.editOutline).toHaveBeenCalledWith(9, 4, expect.objectContaining({ development: 'Giữa vừa gõ' }));
    expect(api.updateStoryElements).toHaveBeenCalledWith(9, expect.objectContaining({ versionNo: 5, setting: 'Bờ sông' }));
  });

  it('chưa lưu được tên vừa sửa thì không gọi AI viết lại', async () => {
    api.editOutline.mockResolvedValue({ success: false, message: 'Tên truyện không phù hợp.', data: null });
    mount();
    typeTitle('Tên lạ');
    await click('Viết lại (còn 3)');
    expect(host.text()).toContain('Tên truyện không phù hợp.');
    expect(api.regenerateOutline).not.toHaveBeenCalled();
  });

  it('đã lưu tên mới mà viết lại lỗi thì tải lại để không sửa trên bản cũ', async () => {
    api.editOutline.mockResolvedValue({ success: true, message: '', data: { ...VERSION, id: 11, versionNo: 5 } });
    api.regenerateOutline.mockResolvedValue({ success: false, message: 'AI đang bận.', data: null });
    mount();
    typeTitle('Hộp bút mới');
    await click('Viết lại (còn 3)');
    expect(host.text()).toContain('AI đang bận.');
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it('đã lưu tên mới mà viết lại bị từ chối: giữ câu lỗi, lời dặn và lựa chọn giữ tên trên bản mới', async () => {
    api.editOutline.mockResolvedValue({ success: true, message: '', data: { ...VERSION, id: 11, versionNo: 5, title: 'Tên mới', editType: 'HumanEdited' } });
    api.regenerateOutline.mockResolvedValue({ success: false, message: 'Truyện khác đang được tạo.', data: null });
    let current = VERSION;
    host = createHost(() => <OutlinePanel storyId={9} version={current} regeneration={counter(3, 3)} editable visible
      onReveal={() => {}} onApproved={() => {}} onChanged={() => { current = { ...VERSION, id: 11, versionNo: 5, title: 'Tên mới', editType: 'HumanEdited' }; }} />);
    host.input('Tiêu đề')!.onChange({ target: { value: 'Tên mới' } });
    host.render();
    type('Bạn muốn đổi gì khi viết lại?', 'Kết thúc vui hơn');
    await click('Viết lại (còn 3)');
    await host.settle();

    expect(host.text()).toContain('Dàn ý bản 5');
    expect(host.text()).toContain('Truyện khác đang được tạo.');
    expect(box('Bạn muốn đổi gì khi viết lại?').value).toBe('Kết thúc vui hơn');
  });

  it('AI viết xong bản mới thì xóa lời dặn cũ', () => {
    let current = VERSION;
    host = createHost(() => <OutlinePanel storyId={9} version={current} regeneration={counter(3, 3)} editable visible
      onReveal={() => {}} onApproved={() => {}} onChanged={() => {}} />);
    type('Bạn muốn đổi gì khi viết lại?', 'Kết thúc vui hơn');
    current = { ...VERSION, id: 11, versionNo: 5, editType: 'Regenerated' };
    host.render();
    expect(box('Bạn muốn đổi gì khi viết lại?').value).toBe('');
  });

  it('nhắc sửa ô Nhân vật và bối cảnh khi lời dặn viết lại đụng tới chúng', () => {
    mount({ elements: { characters: ['Mít'] } });
    expect(host.text()).toContain('nhớ sửa cả ô Nhân vật và bối cảnh');
    host.unmount();
    mount();
    expect(host.text()).not.toContain('nhớ sửa cả ô Nhân vật và bối cảnh');
  });

  it('dùng lại bản cũ: lưu thành bản mới, không gọi AI', async () => {
    mount();
    await click('Tải lịch sử dàn ý');
    await click('V4 · Chiếc hộp');
    expect(host.button('Dùng lại bản này')).toBeUndefined();
    await click('V2 · Bản cũ');
    await click('Dùng lại bản này');
    expect(confirm).not.toHaveBeenCalled();
    expect(api.editOutline).toHaveBeenCalledWith(9, 4, { title: 'Bản cũ', opening: 'Mở cũ', development: 'Giữa cũ', ending: 'Kết cũ', lesson: undefined });
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(api.regenerateOutline).not.toHaveBeenCalled();
    expect(api.editOutlineSection).not.toHaveBeenCalled();
  });

  it('dùng lại bản cũ: hỏi trước khi bỏ phần đang sửa dở hoặc khi nhân vật đã đổi', async () => {
    confirm.mockResolvedValue(false);
    mount();
    type('Mở đầu', 'Đang gõ dở');
    await click('Tải lịch sử dàn ý');
    await click('V2 · Bản cũ');
    await click('Dùng lại bản này');
    expect(confirm.mock.calls[0][0]).toContain('chưa lưu');
    expect(api.editOutline).not.toHaveBeenCalled();
    host.unmount();
    mount({ elements: { characters: ['Mít'], edited: true } });
    await click('Tải lịch sử dàn ý');
    await click('V2 · Bản cũ');
    await click('Dùng lại bản này');
    expect(confirm.mock.calls[1][0]).toContain('Nhân vật');
    expect(api.editOutline).not.toHaveBeenCalled();
  });
});

import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ListeningEditor, { listeningChanges, listeningEditProblem, pickListeningQuote } from '@/app/features/review/ListeningEditor';
import ListeningPanel from '@/app/features/review/ListeningPanel';
import ListeningItemDetails, { letterUnits } from '@/app/features/review/ListeningItemDetails';
import ProposalCard from '@/app/features/review/ProposalCard';
import VocabularyPanel from '@/app/features/review/VocabularyPanel';
import { listeningOptionRole, type AIProposalDto, type ListeningInteractionDto, type ListeningOptionDto, type ListeningReviewDto, type StoryReviewDto } from '@/app/types/aiStory';

const opt = (id: number, patch: Partial<ListeningOptionDto> = {}): ListeningOptionDto => ({
  id, sortOrder: id, text: `Thẻ ${id}`, feedback: null, isMatch: false, correctOrder: null, blockId: null, sourceQuote: null, imageDescription: null, ...patch,
});
const item = (id: number, type: string, patch: Partial<ListeningInteractionDto> = {}): ListeningInteractionDto => ({
  id, type, anchorBlockId: 'b1', anchorOffset: 0, kind: null, prompt: null, sourceQuote: null, characterName: null, hiddenWord: null, hint: null,
  revealBlockId: null, explanation: null, matchFeedback: null, noMatchFeedback: null, waitFeedback: null, isStale: false, options: [], ...patch,
});

const HEARD = 'Thỏ hỏi: “Ai đó?”\n\nRùa đáp: “Tớ tới đây!”\n\n';
const CONTENT = `${HEARD}Thỏ chạy về nhà.`;
const heard = HEARD.length;
const story = { storyId: 1, versionId: 1, title: 'Thỏ và Rùa', content: CONTENT, lesson: '' } as StoryReviewDto;
const who = item(1, 'WhoSaidIt', { targetAge: 6, anchorOffset: heard, sourceQuote: 'Tớ tới đây!', matchFeedback: 'Giỏi lắm',
  options: [opt(1, { text: 'Rùa', isMatch: true, role: 0 }), opt(2, { text: 'Thỏ', role: 0 })] });

describe('letterUnits (khớp VietnameseLetterUnits.Split)', () => {
  it('chữ ghép là một ô, "gi" chỉ ghép khi sau là nguyên âm', () => {
    expect(letterUnits('Nghé')).toEqual(['Ngh', 'é']);
    expect(letterUnits('Thỏ Bông')).toEqual(['Th', 'ỏ', ' ', 'B', 'ô', 'ng']);
    expect(letterUnits('Giang')).toEqual(['Gi', 'a', 'ng']);
    expect(letterUnits('gì')).toEqual(['g', 'ì']);
  });
});

describe('ListeningEditor', () => {
  it('ghi vai trò của từng mục thay cho "Mục 1, Mục 2"', () => {
    const follow = item(1, 'FollowAction', { targetAge: 7, prompt: 'Bé giúp Vy dán giấy nhé!', options: [
      opt(1, { isMatch: true, role: 1 }), opt(2, { role: 1 }), opt(3, { role: 2 }), opt(4, { role: 7 })] });
    const html = renderToStaticMarkup(<ListeningEditor item={follow} story={story} versionId={1} locked={false} onClose={() => {}}
      review={{ busy: false, error: null } as unknown as Parameters<typeof ListeningEditor>[0]['review']} />);
    for (const label of ['Yêu cầu cho bé', 'Đáp án đúng', 'Lựa chọn sai', 'Nơi cần đặt vào', 'Cảnh sau khi đặt đúng']) expect(html).toContain(label);
    expect(html).not.toContain('Mục 1');
  });

  it('đặt truyện cạnh biểu mẫu, nói rõ hoạt động hiện ra sau đoạn nào và cho đổi đáp án đúng', () => {
    const html = renderToStaticMarkup(<ListeningEditor item={who} story={story} versionId={1} locked={false} onClose={() => {}}
      review={{ busy: false, error: null } as unknown as Parameters<typeof ListeningEditor>[0]['review']} />);
    expect(html).toContain('Thỏ chạy về nhà.');
    expect(html).toContain('sau đoạn “Rùa đáp: “Tớ tới đây!””');
    expect(html.match(/type="radio"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Đáp án đúng: Rùa"');
  });

  it('hoạt động không dùng đoạn trích thì truyện chỉ để đọc, loại không đổi được đáp án thì nói lý do', () => {
    const html = renderToStaticMarkup(<ListeningEditor story={story} versionId={1} locked={false} onClose={() => {}}
      item={item(1, 'CharacterLetter', { targetAge: 6, anchorOffset: heard, characterName: 'Thỏ', options: [opt(1, { text: 'th', isMatch: true }), opt(2)] })}
      review={{ busy: false, error: null } as unknown as Parameters<typeof ListeningEditor>[0]['review']} />);
    expect(html).toContain('không dùng đoạn trích');
    expect(html).not.toContain('story-text selectable');
    expect(html).not.toContain('type="radio"');
    expect(html).toContain('chữ còn thiếu trong tên');
  });
});

describe('Bỏ và khôi phục hoạt động', () => {
  const review = (patch: Partial<ListeningReviewDto> = {}): ListeningReviewDto => {
    const items = [who, item(2, 'RolePlay', { targetAge: 6 })];
    return { storyId: 1, versionId: 1, required: true, reviewed: false, issues: [], items, ageSets: [{ targetAge: 6, items }],
      plan: ['WhoSaidIt', 'RolePlay'].map(type => ({ targetAge: 6, type, count: 1, zones: [] })), ...patch };
  };
  const panel = (listening: ListeningReviewDto, onSkip?: () => void) => renderToStaticMarkup(
    <ListeningPanel listening={listening} busy={false} canConfirm canRegenerate onConfirm={() => {}} onRegenerate={() => {}} onSkip={onSkip} />);

  it('mỗi loại có nút Bỏ khi được sửa; chỉ xem thì không có', () => {
    expect(panel(review(), () => {}).match(/aria-label="Bỏ hoạt động /g)).toHaveLength(2);
    expect(panel(review())).not.toContain('aria-label="Bỏ hoạt động ');
  });

  it('loại đã bỏ vẫn nằm đúng chỗ, chỉ còn nút Khôi phục và truyện vẫn xác nhận được', () => {
    const items = [item(2, 'RolePlay', { targetAge: 6 })];
    const html = panel(review({ items, ageSets: [{ targetAge: 6, items }], skipped: [{ targetAge: 6, type: 'WhoSaidIt', hasContent: true }] }), () => {});
    expect(html).toContain('Đã bỏ');
    expect(html).toContain('Bé không gặp hoạt động này');
    expect(html.match(/aria-label="Khôi phục hoạt động /g)).toHaveLength(1);
    expect(html.match(/Sinh lại/g)?.length).toBe(2); // nhãn và title của riêng loại còn lại
    expect(html).not.toContain('Chưa có tương tác loại này');
    expect(html.indexOf('Đã bỏ')).toBeLessThan(html.indexOf('Sinh lại'));
    expect(html).toMatch(/<button class="btn btn-ok">/);
    // Loại cuối cùng của tuổi không bỏ được.
    expect(html).toContain('Cần giữ ít nhất một hoạt động');
    expect(html).toMatch(/disabled="" aria-label="Bỏ hoạt động /);
  });

  it('loại chưa tạo được cũng bỏ được; đã bỏ thì nói trước khôi phục xong còn phải tạo', () => {
    const items = [item(2, 'RolePlay', { targetAge: 6 })];
    const missing = review({ items, ageSets: [{ targetAge: 6, items }], issues: [{ code: 'LISTENING_MISSING', type: 'WhoSaidIt' } as never] });
    expect(panel(missing, () => {})).toMatch(/type="button" class="btn btn-s" aria-label="Bỏ hoạt động /);
    expect(panel({ ...missing, issues: [], skipped: [{ targetAge: 6, type: 'WhoSaidIt', hasContent: false }] }, () => {})).toContain('cần tạo nội dung');
  });

  it('loại hệ thống tự bỏ thì nói rõ lý do, không để người dùng tưởng mình đã bỏ', () => {
    const items = [item(2, 'RolePlay', { targetAge: 6 })];
    const html = panel(review({ items, ageSets: [{ targetAge: 6, items }], skipped: [{ targetAge: 6, type: 'WhoSaidIt', hasContent: false, bySystem: true }] }), () => {});
    expect(html).toContain('AI đã thử vài lần nhưng chưa soạn được hoạt động này');
    expect(html).toContain('Tạm bỏ qua');
    expect(html).toContain('Khôi phục');
  });
});

describe('Đổi đáp án đúng', () => {
  it('chỉ gửi những lựa chọn đổi đúng sai', () => {
    expect(listeningChanges(who, 1, {}, { match: { 1: false, 2: true } }))
      .toEqual({ versionId: 1, options: [{ id: 1, isMatch: false }, { id: 2, isMatch: true }] });
    expect(listeningChanges(who, 1, {}, { match: { 1: true, 2: false } })).toBeNull();
  });

  it('câu mới thành ý chính thì gửi kèm lời giải thích vừa viết, dù trước đó chưa có', () => {
    const editor = item(1, 'StoryEditor', { options: [opt(1, { isMatch: true, feedback: 'Vì mở đầu' }), opt(2)] });
    expect(listeningChanges(editor, 1, { '2.feedback': 'Vì là kết quả' }, { match: { 2: true } }))
      .toEqual({ versionId: 1, options: [{ id: 2, isMatch: true, feedback: 'Vì là kết quả' }] });
    expect(listeningChanges(editor, 1, { '2.feedback': 'Vì là kết quả' })).toBeNull();
  });

  it('gửi cột mới của bảng so sánh và quan hệ mới của sơ đồ', () => {
    const table = item(1, 'CompareTable', { options: [opt(1, { role: 4 }), opt(2, { role: 4 }), opt(3, { role: 5, correctOrder: 1 })] });
    expect(listeningChanges(table, 1, {}, { order: { 3: 2 } })).toEqual({ versionId: 1, options: [{ id: 3, correctOrder: 2 }] });
    const relation = { from: 0, to: 1, accepted: [0], evidence: 'Thỏ giúp Rùa.', explanation: 'Vì Thỏ tốt bụng.' };
    const map = item(2, 'RelationshipMap', { relations: [relation] });
    expect(listeningChanges(map, 1, {}, { accepted: { 0: [0, 1] } })).toEqual({ versionId: 1, relations: [{ ...relation, accepted: [0, 1] }] });
    expect(listeningChanges(map, 1, {}, { accepted: { 0: [0] } })).toBeNull();
    // Đổi quan hệ đúng thì phải sửa được cả lời giải thích của cặp đó.
    expect(listeningChanges(map, 1, { 'relation.0': ' Vì Thỏ hiểu nhầm Rùa. ' })).toEqual({ versionId: 1, relations: [{ ...relation, explanation: 'Vì Thỏ hiểu nhầm Rùa.' }] });
    const cards = [opt(1, { role: 4 }), opt(2, { role: 4 }), opt(3, { role: 5, text: 'giúp đỡ' }), opt(4, { role: 5, text: 'Hiểu lầm' })];
    expect(listeningEditProblem({ ...map, options: cards }, CONTENT, {}, { accepted: { 0: [1] } })).toContain('“hiểu lầm”');
    expect(listeningEditProblem({ ...map, options: cards, relations: [{ ...relation, evidence: 'Thỏ tưởng Rùa giận.' }] }, CONTENT, {}, { accepted: { 0: [1] } })).toBeNull();
  });

  it('chặn số ý chính, số việc khả thi, cột trống và quan hệ trống trước khi gửi', () => {
    const editor = item(1, 'StoryEditor', { options: [1, 2, 3, 4, 5].map((id) => opt(id, { isMatch: id < 3 })) });
    expect(listeningEditProblem(editor, CONTENT, {}, { match: { 1: false } })).toContain('2–3 câu là ý chính');
    const plan = item(1, 'ProblemPlan', { acceptedOrders: [[1, 2, 3]], options: [1, 2, 3, 4, 5, 6].map((id) => opt(id, { role: 5, isMatch: id < 5 })) });
    expect(listeningEditProblem(plan, CONTENT, {}, { match: { 5: true, 6: true } })).toContain('4–5 việc khả thi');
    const table = item(1, 'CompareTable', { options: [opt(1, { text: 'Thỏ', role: 4 }), opt(2, { text: 'Rùa', role: 4 }),
      opt(3, { role: 5, correctOrder: 1, sourceQuote: 'Thỏ chạy' }), opt(4, { role: 5, correctOrder: 2, sourceQuote: 'Cả hai' }), opt(5, { role: 5, correctOrder: 3, sourceQuote: 'Rùa đáp' })] });
    expect(listeningEditProblem(table, CONTENT, {}, { order: { 4: 1 } })).toContain('Mỗi cột');
    expect(listeningEditProblem({ ...table, options: [...table.options, opt(6, { role: 5, correctOrder: 1, sourceQuote: 'Thỏ hỏi' })] }, CONTENT, {}, { order: { 6: 3 } })).toContain('“Rùa”');
    expect(listeningEditProblem(item(2, 'RelationshipMap', { relations: [{ from: 0, to: 1, accepted: [0], evidence: 'a', explanation: 'b' }],
      options: [opt(1, { role: 4 }), opt(2, { role: 4 }), opt(3, { role: 5 })] }), CONTENT, {}, { accepted: { 0: [] } })).toContain('ít nhất một thẻ');
  });
});

describe('Đổi đoạn trích', () => {
  const quote = (type: string, text: string, patch: Partial<ListeningInteractionDto> = {}, values = {}) =>
    listeningEditProblem(item(1, type, { anchorOffset: heard, sourceQuote: 'Rùa đáp', ...patch }), CONTENT, { sourceQuote: text, ...values });

  it('phải có trong truyện và nằm ở phần bé đã nghe', () => {
    expect(quote('WhatIf', 'Thỏ hỏi: “Ai đó?”')).toBeNull();
    expect(quote('WhatIf', 'thỏ  hỏi: "ai đó?"')).toBeNull(); // lệch khoảng trắng, hoa thường, kiểu ngoặc: máy chủ vẫn nhận
    expect(quote('WhatIf', 'Sói hỏi')).toContain('Không thấy đoạn trích này trong truyện');
    expect(quote('WhatIf', 'Thỏ chạy về nhà.')).toContain('bé chưa nghe tới');
  });

  it('giữ nguyên đoạn cũ thì không kiểm lại', () => {
    expect(listeningEditProblem(item(1, 'WhatIf', { anchorOffset: heard, sourceQuote: 'Câu cũ' }), CONTENT, { prompt: 'Nếu Thỏ sợ thì sao?' })).toBeNull();
  });

  it('nói rõ giới hạn của từng loại', () => {
    expect(quote('RolePlay', 'Thỏ hỏi: “Ai đó?”')).toContain('ngay trước khi hoạt động hiện ra');
    const two = 'Thỏ hỏi: “Ai đó?”\n\nRùa đáp: “Tớ tới đây!”';
    expect(quote('InferenceQuestion', 'Thỏ hỏi')).toContain('2–3 câu, hiện có 1 câu');
    expect(quote('InferenceQuestion', two, { options: [opt(1, { text: 'sợ hãi', role: 3 })] })).toContain('Manh mối “sợ hãi”');
    expect(quote('InferenceQuestion', two, { options: [opt(1, { text: 'Tớ tới đây', role: 0, isMatch: true })] })).toContain('chép nguyên văn');
    expect(quote('PictureSearch', 'Rùa đáp', { targetLabel: 'nón đỏ' })).toContain('“nón đỏ”');
    expect(quote('SentenceBuilder', 'Rùa đáp', { options: [opt(1, { text: 'Thỏ', correctOrder: 1 }), opt(2, { text: 'hỏi', correctOrder: 2 })] })).toContain('thẻ từ');
  });

  it('chọn đoạn mới thì tự chia câu cho Biên tập viên nhí và tự viết lại đoạn kể sai', () => {
    const editor = item(1, 'StoryEditor', { sourceQuote: 'Cũ.', options: [opt(8), opt(9)] });
    expect(pickListeningQuote(editor, {}, 'Thỏ ngủ. Rùa đi!')).toEqual({ sourceQuote: 'Thỏ ngủ. Rùa đi!', '8.text': 'Thỏ ngủ.', '9.text': 'Rùa đi!' });
    expect(pickListeningQuote(editor, {}, 'Thỏ ngủ.')).toEqual({ sourceQuote: 'Thỏ ngủ.' });
    const wrong = item(1, 'FindWrongDetail', { sourceQuote: 'Cũ', prompt: 'Sai cũ', hiddenWord: 'Gấu', options: [opt(1, { text: 'Rùa', isMatch: true })] });
    expect(pickListeningQuote(wrong, {}, 'Bạn Rùa đi chậm.')).toEqual({ sourceQuote: 'Bạn Rùa đi chậm.', prompt: 'Bạn Gấu đi chậm.' });
  });
});

describe('listeningOptionRole', () => {
  it('đổi số (GET review) và tên (đề xuất AI) về cùng một dạng', () => {
    expect(listeningOptionRole(3)).toBe('Clue');
    expect(listeningOptionRole(7)).toBe('Result');
    expect(listeningOptionRole('Node')).toBe('Node');
    expect(listeningOptionRole(undefined)).toBe('None');
  });
});

describe('ListeningItemDetails', () => {
  it('hiện tên khuyết chữ, manh mối, cặp nhân quả và bản đồ quan hệ, không hiện JSON', () => {
    const html = renderToStaticMarkup(<>
      <ListeningItemDetails item={item(1, 'CharacterLetter', { characterName: 'Thỏ', blankIndex: 0, options: [opt(1, { text: 'th', isMatch: true })] })} />
      <ListeningItemDetails item={item(2, 'InferenceQuestion', { prompt: 'Vì sao?', options: [opt(1, { text: 'Vì sợ', isMatch: true }), opt(2, { text: 'run rẩy', role: 3 })] })} />
      <ListeningItemDetails item={item(3, 'CauseEffect', { options: [opt(1, { text: 'Thỏ chạy', role: 1, correctOrder: 1 }), opt(2, { text: 'Sói tới', role: 2, correctOrder: 1 })] })} />
      <ListeningItemDetails item={item(4, 'RelationshipMap', {
        relations: [{ from: 0, to: 1, accepted: [0], evidence: 'Thỏ đưa cà rốt', explanation: 'Thỏ giúp Rùa' }],
        options: [opt(1, { text: 'Thỏ', role: 4 }), opt(2, { text: 'Rùa', role: 4 }), opt(3, { text: 'giúp đỡ', role: 5 })],
      })} />
      <ListeningItemDetails item={item(5, 'PictureSearch', { targetLabel: 'nón đỏ', hasValidHotspot: false })} />
    </>);
    expect(html).toContain('class="blank"');
    expect(html).toContain('Manh mối');
    expect(html).toContain('run rẩy');
    expect(html).toMatch(/Vì<\/small>Sói tới/);
    expect(html).toContain('giúp đỡ');
    expect(html).toContain('Chưa có vị trí vật trong tranh');
    expect(html).not.toContain('{&quot;');
  });
});

describe('ProposalCard (đề xuất sinh lại tương tác khi nghe)', () => {
  it('đọc bản nháp có role dạng tên và acceptedOrdersJson, hiện tên loại + tuổi', () => {
    const html = renderToStaticMarkup(<ProposalCard busy={false} onApply={vi.fn()} onDiscard={vi.fn()} proposal={{
      proposalId: 'p1', requestedByUserId: 1, storyId: 1, storyVersionId: 2, artifactType: 'listening:SentenceBuilder', operationType: 'regenerate',
      originalContent: {}, status: 'pending', createdAt: '', expiresAt: '',
      suggestedContent: { items: [{ targetAge: 7, type: 'SentenceBuilder', sourceQuote: 'Con thỏ chạy nhanh.', acceptedOrdersJson: '[[2,1]]',
        options: [{ text: 'Con thỏ', correctOrder: 1, role: 'None' }, { text: 'chạy nhanh', correctOrder: 2, role: 'None' }] }] },
    } as AIProposalDto} />);
    expect(html).toContain('Ghép từ thành câu');
    expect(html).toContain('Tuổi 7');
    expect(html).toContain('chạy nhanh Con thỏ');
  });
});

describe('ProposalCard (đề xuất sinh lại học liệu)', () => {
  const words = (n: number) => Array.from({ length: n }, (_, i) => ({ term: `từ ${i}`, definition: 'nghĩa' }));
  const render = (original: unknown, count: number) => renderToStaticMarkup(<ProposalCard busy={false} onApply={vi.fn()} onDiscard={vi.fn()} proposal={{
    proposalId: 'p2', requestedByUserId: 1, storyId: 1, storyVersionId: 2, artifactType: 'vocabulary', operationType: 'regenerate',
    originalContent: original, suggestedContent: { items: words(count) }, status: 'pending', createdAt: '', expiresAt: '',
  } as AIProposalDto} />);

  it('cảnh báo khi bản mới ít mục hơn bản hiện tại', () => {
    const html = render({ items: words(12) }, 8);
    expect(html).toContain('role="alert"');
    // Phải nằm cố định trong thẻ, không bị ToastHost chuyển thành thông báo tự tắt.
    expect(html).toContain('data-inline-notice');
    expect(html).toContain('Bản mới ít hơn 4 mục: 12 → 8.');
  });

  it('không cảnh báo khi đủ mục hoặc không có danh sách hiện tại', () => {
    expect(render({ items: words(12) }, 12)).toContain('12 mục hiện tại → 12 mục mới.');
    expect(render({ items: words(12) }, 12)).not.toContain('role="alert"');
    expect(render({}, 3)).not.toContain('Áp dụng sẽ thay');
  });
});

describe('ListeningPanel', () => {
  const base: ListeningReviewDto = {
    storyId: 1, versionId: 2, required: true, reviewed: false, items: [], issues: [],
    plan: [{ targetAge: 6, type: 'WhoSaidIt', count: 1, zones: [] }, { targetAge: 7, type: 'TrueFalse', count: 1, zones: [] }],
  };

  it('sends only changed text with the current version and original option IDs', () => {
    const original = item(12, 'Checkpoint', { prompt: 'Vì sao?', options: [opt(8), opt(5, { isMatch: true })] });
    expect(listeningChanges(original, 3, { prompt: ' Vì sao? ' })).toBeNull();
    expect(listeningChanges(original, 3, { prompt: 'Vì sao bạn cười?', '5.text': ' Vì vui ', '9.text': 'Lạ' }))
      .toEqual({ versionId: 3, prompt: 'Vì sao bạn cười?', options: [{ id: 5, text: 'Vì vui' }] });
  });

  it('only offers edits for current interactions when the reviewer can edit', () => {
    const render = (canEdit: boolean, isStale: boolean) => renderToStaticMarkup(
      <ListeningPanel listening={{ ...base, items: [item(1, 'WhoSaidIt', { isStale, targetAge: 6, sourceQuote: 'Xin chào' })],
        ageSets: [{ targetAge: 6, items: [item(1, 'WhoSaidIt', { isStale, targetAge: 6, sourceQuote: 'Xin chào' })] }] }}
        busy={false} canConfirm canRegenerate={canEdit} onConfirm={vi.fn()} onRegenerate={vi.fn()}
        onEdit={canEdit ? vi.fn() : undefined} />);
    expect(render(true, false)).toContain('Chỉnh sửa');
    expect(render(false, false)).not.toContain('Chỉnh sửa');
    expect(render(true, true)).not.toContain('Chỉnh sửa');
  });

  it('chia tab theo tuổi khi có ageSets, nút sinh lại kèm tuổi của loại bị lỗi', () => {
    const six = item(1, 'WhoSaidIt', { targetAge: 6, sourceQuote: 'Tớ đói quá!', options: [opt(1, { text: 'Gấu', isMatch: true })] });
    const seven = item(2, 'TrueFalse', { targetAge: 7 });
    const html = renderToStaticMarkup(<ListeningPanel
      listening={{ ...base, items: [six, seven], ageSets: [{ targetAge: 6, items: [six] }, { targetAge: 7, items: [seven] }],
        issues: [{ code: 'STALE', type: 'TrueFalse', itemIndex: 0, field: null }] }}
      busy={false} canConfirm canRegenerate onConfirm={vi.fn()} onRegenerate={vi.fn()} />);
    expect(html).toContain('Tuổi 6');
    expect(html).toContain('Tuổi 7');
    expect(html).toContain('Ai đã nói câu này');
    expect(html).toContain('Tuổi 7: Phân biệt đúng sai');
  });

  it('nói rõ vì sao một loại chưa đạt và sửa bằng cách nào', () => {
    const follow = item(1, 'FollowAction', { targetAge: 7, prompt: 'Bé hãy nghe nhé!' });
    const html = renderToStaticMarkup(<ListeningPanel
      listening={{ ...base, items: [follow], ageSets: [{ targetAge: 7, items: [follow] }], plan: [{ targetAge: 7, type: 'FollowAction', count: 1, zones: [] }],
        issues: [{ code: 'SCHEMA_INVALID', type: 'FollowAction', itemIndex: 0, field: 'question', message: 'câu yêu cầu cho bé phải bắt đầu bằng "Bé giúp"' }] }}
      busy={false} canConfirm canRegenerate onConfirm={vi.fn()} onRegenerate={vi.fn()} onEdit={vi.fn()} />);
    expect(html).toContain('Chưa đạt: câu yêu cầu cho bé phải bắt đầu bằng &quot;Bé giúp&quot;. Bấm “Chỉnh sửa” để sửa tay, hoặc sinh lại.');
    expect(html).toContain('Cần sửa');
    expect(html).not.toContain('Cần sinh lại');
  });

  it('backend cũ (không ageSets) vẫn hiện danh sách items, không có tab tuổi', () => {
    const html = renderToStaticMarkup(<ListeningPanel
      listening={{ ...base, plan: [{ type: 'FillBlank', count: 1, zones: [] }], items: [item(1, 'FillBlank', { hiddenWord: 'cháo' })] }}
      busy={false} canConfirm canRegenerate={false} onConfirm={vi.fn()} onRegenerate={vi.fn()} />);
    expect(html).not.toContain('Tuổi');
    expect(html).toContain('Điền từ còn thiếu');
    expect(html).toContain('cháo');
    expect(html).not.toContain('Sinh lại');
  });

  const counted = (remaining: number) => renderToStaticMarkup(<ListeningPanel
    listening={{ ...base, items: [item(2, 'TrueFalse', { targetAge: 7 })], ageSets: [{ targetAge: 7, items: [item(2, 'TrueFalse', { targetAge: 7 })] }],
      plan: [{ targetAge: 7, type: 'TrueFalse', count: 1, zones: [] }],
      regenerations: [{ type: 'TrueFalse', targetAge: 7, used: 3 - remaining, limit: 3, remaining }, { type: 'TrueFalse', targetAge: 8, used: 0, limit: 3, remaining: 3 }],
      issues: [{ code: 'STALE', type: 'TrueFalse', itemIndex: 0, field: null }] }}
    busy={false} canConfirm canRegenerate onConfirm={vi.fn()} onRegenerate={vi.fn()} onEdit={vi.fn()} />);

  it('nút sinh lại hiện số lần còn lại của đúng loại và tuổi', () => {
    const html = counted(2);
    expect(html).toContain('Sinh lại (còn 2)');
    expect(html).not.toContain('Đã hết lần sinh lại phần này.');
  });

  it('hết lần thì khóa nút, nói rõ lý do và chỉ sang "Tạo học liệu còn thiếu"; nút Chỉnh sửa vẫn dùng được', () => {
    const html = counted(0);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Sinh lại \(còn 0\)/);
    expect(html).toContain('Đã hết lần sinh lại phần này.');
    expect(html).toContain('Hãy bấm “Tạo học liệu còn thiếu” để tạo lại phần này.');
    expect(html.match(/<button/g)).toHaveLength(3); // Xác nhận, Sinh lại, Chỉnh sửa: khung cảnh báo không còn nút.
    expect(html).toMatch(/<button type="button" class="btn btn-s" aria-label="Chỉnh sửa/);
  });
});

describe('VocabularyPanel', () => {
  it('có nút bỏ câu ví dụ khi chỉ câu ví dụ sai', () => {
    const word = { id: 1, term: 'thỏ', definition: 'con vật', sourceQuote: 'Bạn thỏ chạy.', example: 'Bạn thỏ ngủ.', needsReview: true };
    const html = (patch: object) => renderToStaticMarkup(<VocabularyPanel items={[{ ...word, ...patch }]} story={{ content: 'Bạn thỏ chạy.' } as StoryReviewDto} busy={false} disabled={false} error={null}
      save={vi.fn()} regenerate={vi.fn()} />);
    expect(html({})).toContain('Bỏ câu ví dụ');
    expect(html({ example: null, needsReview: false })).not.toContain('Bỏ câu ví dụ');
    expect(html({ sourceQuote: 'Bạn thỏ bơi.' })).not.toContain('Bỏ câu ví dụ');
  });

  const render = (regeneration?: { used: number; limit: number; remaining: number }) => renderToStaticMarkup(
    <VocabularyPanel items={[{ term: 'thỏ', definition: 'con vật' }]} story={{ content: 'Bạn thỏ.' } as StoryReviewDto} busy={false} disabled={false} error={null}
      save={vi.fn()} regenerate={vi.fn()} regeneration={regeneration} />);

  it('hiện số lần còn lại; hết lần chỉ khóa nút sinh lại', () => {
    expect(render({ used: 1, limit: 3, remaining: 2 })).toContain('Sinh lại bằng AI (còn 2)');
    const html = render({ used: 3, limit: 3, remaining: 0 });
    expect(html).toContain('Đã hết lần sinh lại phần này.');
    expect(html.match(/disabled=""/g)).toHaveLength(1);
  });

  it('backend cũ không có bộ đếm thì như trước', () => {
    const html = render();
    expect(html).toContain('Sinh lại bằng AI</button>');
    expect(html).not.toContain('còn');
  });
});

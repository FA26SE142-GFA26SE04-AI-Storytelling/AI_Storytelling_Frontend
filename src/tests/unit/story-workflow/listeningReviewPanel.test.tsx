import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ListeningEditor, { listeningChanges } from '@/app/features/review/ListeningEditor';
import ListeningPanel from '@/app/features/review/ListeningPanel';
import ListeningItemDetails, { letterUnits } from '@/app/features/review/ListeningItemDetails';
import ProposalCard from '@/app/features/review/ProposalCard';
import VocabularyPanel from '@/app/features/review/VocabularyPanel';
import { listeningOptionRole, type AIProposalDto, type ListeningInteractionDto, type ListeningOptionDto, type ListeningReviewDto } from '@/app/types/aiStory';

const opt = (id: number, patch: Partial<ListeningOptionDto> = {}): ListeningOptionDto => ({
  id, sortOrder: id, text: `Thẻ ${id}`, feedback: null, isMatch: false, correctOrder: null, blockId: null, sourceQuote: null, imageDescription: null, ...patch,
});
const item = (id: number, type: string, patch: Partial<ListeningInteractionDto> = {}): ListeningInteractionDto => ({
  id, type, anchorBlockId: 'b1', anchorOffset: 0, kind: null, prompt: null, sourceQuote: null, characterName: null, hiddenWord: null, hint: null,
  revealBlockId: null, explanation: null, matchFeedback: null, noMatchFeedback: null, waitFeedback: null, isStale: false, options: [], ...patch,
});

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
    const html = renderToStaticMarkup(<ListeningEditor item={follow} versionId={1} locked={false} onClose={() => {}}
      review={{ busy: false, error: null } as unknown as Parameters<typeof ListeningEditor>[0]['review']} />);
    for (const label of ['Yêu cầu cho bé', 'Đáp án đúng', 'Lựa chọn sai', 'Nơi cần đặt vào', 'Cảnh sau khi đặt đúng']) expect(html).toContain(label);
    expect(html).not.toContain('Mục 1');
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
    const html = (patch: object) => renderToStaticMarkup(<VocabularyPanel items={[{ ...word, ...patch }]} content="Bạn thỏ chạy." busy={false} disabled={false} error={null}
      save={vi.fn()} regenerate={vi.fn()} />);
    expect(html({})).toContain('Bỏ câu ví dụ');
    expect(html({ example: null, needsReview: false })).not.toContain('Bỏ câu ví dụ');
    expect(html({ sourceQuote: 'Bạn thỏ bơi.' })).not.toContain('Bỏ câu ví dụ');
  });

  const render = (regeneration?: { used: number; limit: number; remaining: number }) => renderToStaticMarkup(
    <VocabularyPanel items={[{ term: 'thỏ', definition: 'con vật' }]} content="Bạn thỏ." busy={false} disabled={false} error={null}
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

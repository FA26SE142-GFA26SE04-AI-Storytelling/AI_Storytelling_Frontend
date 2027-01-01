import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';

vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  ...(await import('@/tests/unit/helpers/hookHost')).hooks,
  useMemo: (fn: () => unknown) => fn(),
}));
const api = vi.hoisted(() => ({ getStoryReview: vi.fn(), updateStoryReview: vi.fn(), partialEditStory: vi.fn(), getProposal: vi.fn(), applyProposal: vi.fn(), discardProposal: vi.fn() }));
const packages = vi.hoisted(() => ({ reopen: vi.fn() }));
const confirm = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());
vi.mock('@/app/services/aiStoryCreationService', () => ({ aiStoryCreationService: api }));
vi.mock('@/app/services/parentPackageService', () => ({ parentPackageService: packages }));
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: confirm }));
vi.mock('@/app/lib/toast', () => ({ showToast: toast }));
vi.mock('@/app/lib/motion', () => ({ usePop: () => null }));
vi.mock('@/app/features/kid/useNarrator', () => ({ useNarrator: () => ({}) }));
vi.mock('@/app/features/authoring/AssistancePanel', () => ({ default: () => null }));
import FamilyStoryTextEditor from '@/app/features/studio/FamilyStoryTextEditor';

const CONTENT = 'Cáo nhỏ đi chơi.\n\nCáo nhỏ về nhà.';
const review = { storyId: 7, versionId: 31, title: 'Cáo nhỏ', description: 'Kể về cáo', content: CONTENT, lesson: 'Chia sẻ', lessonMessage: 'Cáo biết chia sẻ.', readabilityAlgorithm: '', readabilityFkgl: null, readabilityFre: null };
const workspace = { storyId: 7, storyVersionId: 31, revisionToken: 'tok', title: 'Cáo nhỏ', content: CONTENT, isFinalized: false, listeningRequired: false, childProfileIds: [1, 2], suitability: [], grants: [] };
const grant = (childProfileId: number) => ({ confirmationId: childProfileId, childProfileId }) as never;
const ok = (data: unknown) => ({ success: true, status: 200, message: '', data });
const refused = { success: false, status: 409, message: 'Bản truyện chung đã chốt. Mở lại bản truyện rồi sửa.', data: null };

describe('Sửa bản truyện chung của nhóm bé', () => {
  let host: ReturnType<typeof createHost>;
  const onChanged = vi.fn(async () => {});
  const show = (over: object = {}) => { host = createHost(() => <FamilyStoryTextEditor workspace={{ ...workspace, ...over }} onChanged={onChanged}><p>Bản đang đọc</p></FamilyStoryTextEditor>); };
  const click = async (name: string) => { host.button(name)!.onClick(); await host.settle(); await host.settle(); };
  const pickFirstParagraph = async () => {
    vi.stubGlobal('window', { getSelection: () => null, addEventListener: () => {} });
    const paragraph = { closest: () => ({ dataset: { i: '0' } }) };
    (host.find((_, p) => String(p.className).startsWith('story-text'))!.onMouseUp as (e: unknown) => void)({ target: paragraph });
    await host.settle();
  };
  beforeEach(() => {
    vi.clearAllMocks();
    api.getStoryReview.mockResolvedValue(ok(review));
    api.updateStoryReview.mockResolvedValue(ok(review));
    api.applyProposal.mockResolvedValue(ok({ success: true }));
    api.discardProposal.mockResolvedValue(ok({ success: true }));
    packages.reopen.mockResolvedValue(ok({}));
  });
  afterEach(() => { host.unmount(); vi.unstubAllGlobals(); });

  it('phụ huynh tự sửa, lưu đúng bản đang mở rồi kiểm tra lại từng bé', async () => {
    show();
    expect(host.text()).toContain('Bản đang đọc');
    await click('Tự sửa truyện');
    expect(host.text()).not.toContain('Bản đang đọc');
    expect(host.button('Lưu bản sửa')?.disabled).toBe(true);
    const content = host.find((type, p) => type === 'textarea' && p.value === CONTENT) as { onChange: (e: unknown) => void };
    content.onChange({ target: { value: 'Cáo nhỏ ngủ.' } });
    host.render();
    await click('Lưu bản sửa');
    expect(api.updateStoryReview).toHaveBeenCalledWith(7, expect.objectContaining({ versionId: 31, title: 'Cáo nhỏ', content: 'Cáo nhỏ ngủ.', lesson: 'Chia sẻ', lessonMessage: 'Cáo biết chia sẻ.' }));
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(host.button('Lưu bản sửa')).toBeUndefined();
    expect(host.text()).toContain('Bản đang đọc');
  });

  it('lưu lỗi thì giữ bản đang sửa và báo câu của máy chủ', async () => {
    api.updateStoryReview.mockResolvedValue(refused);
    show();
    await click('Tự sửa truyện');
    (host.find((type, p) => type === 'textarea' && p.value === CONTENT) as { onChange: (e: unknown) => void }).onChange({ target: { value: 'Cáo nhỏ ngủ.' } });
    host.render();
    await click('Lưu bản sửa');
    expect(toast).toHaveBeenCalledWith(refused.message, 'err');
    expect(onChanged).not.toHaveBeenCalled();
    expect(host.find((type, p) => type === 'textarea' && p.value === 'Cáo nhỏ ngủ.')).toBeDefined();
  });

  it('AI viết lại một đoạn: áp dụng đề xuất qua applyProposal rồi tải lại kiểm tra từng bé', async () => {
    api.partialEditStory.mockResolvedValue(ok({ proposalId: 'p1' }));
    api.getProposal.mockResolvedValue(ok({ proposalId: 'p1', storyVersionId: 31, artifactType: 'story', originalContent: { selectedText: 'Cáo nhỏ đi chơi.' }, suggestedContent: { content: 'Cáo đi chơi.' } }));
    show();
    await click('Nhờ AI sửa một đoạn');
    await pickFirstParagraph();
    (host.find((type, p) => type === 'button' && p.role === 'radio') as { onClick: () => void }).onClick();
    host.render();
    await click('Nhờ AI sửa');
    expect(api.partialEditStory).toHaveBeenCalledWith(7, expect.objectContaining({ versionId: 31, selection: { start: 0, endExclusive: 16, text: 'Cáo nhỏ đi chơi.' } }));
    expect(api.applyProposal).not.toHaveBeenCalled();
    await click('Đồng ý');
    expect(api.applyProposal).toHaveBeenCalledWith(7, 'p1');
    expect(api.updateStoryReview).not.toHaveBeenCalled();
    expect(api.discardProposal).not.toHaveBeenCalled();
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it('áp dụng đề xuất thất bại thì giữ nguyên đề xuất và báo lỗi máy chủ', async () => {
    api.partialEditStory.mockResolvedValue(ok({ proposalId: 'p1' }));
    api.getProposal.mockResolvedValue(ok({ proposalId: 'p1', storyVersionId: 31, artifactType: 'story', originalContent: { selectedText: 'Cáo nhỏ đi chơi.' }, suggestedContent: { content: 'Cáo đi chơi.' } }));
    api.applyProposal.mockResolvedValue(refused);
    show();
    await click('Nhờ AI sửa một đoạn');
    await pickFirstParagraph();
    (host.find((type, p) => type === 'button' && p.role === 'radio') as { onClick: () => void }).onClick();
    host.render();
    await click('Nhờ AI sửa');
    await click('Đồng ý');
    expect(toast).toHaveBeenCalledWith(refused.message, 'err');
    expect(onChanged).not.toHaveBeenCalled();
    expect(host.button('Đồng ý')).toBeDefined();
  });

  it('bỏ đề xuất của AI thì bản truyện giữ nguyên', async () => {
    api.partialEditStory.mockResolvedValue(ok({ proposalId: 'p1' }));
    api.getProposal.mockResolvedValue(ok({ proposalId: 'p1', storyVersionId: 31, artifactType: 'story', originalContent: {}, suggestedContent: { content: 'X' } }));
    show();
    await click('Nhờ AI sửa một đoạn');
    await pickFirstParagraph();
    (host.find((type, p) => type === 'button' && p.role === 'radio') as { onClick: () => void }).onClick();
    host.render();
    await click('Nhờ AI sửa');
    await click('Bỏ đề xuất');
    expect(api.discardProposal).toHaveBeenCalledWith(7, 'p1');
    expect(api.updateStoryReview).not.toHaveBeenCalled();
    expect(host.button('Đồng ý')).toBeUndefined();
  });

  it('đã chốt mà chưa giao: hỏi trước rồi mới mở lại', async () => {
    show({ isFinalized: true });
    expect(host.button('Tự sửa truyện')).toBeUndefined();
    confirm.mockResolvedValue(false);
    await click('Mở lại để sửa');
    expect(packages.reopen).not.toHaveBeenCalled();
    confirm.mockResolvedValue(true);
    await click('Mở lại để sửa');
    expect(packages.reopen).toHaveBeenCalledWith(7, expect.objectContaining({ revisionToken: 'tok', baseVersionId: 31, operationId: expect.any(String) }));
    expect(onChanged).toHaveBeenCalledTimes(1);
  });

  it('đang giao cho bé: chỉ hướng dẫn thu hồi', () => {
    show({ isFinalized: true, grants: [grant(1), grant(2)] });
    expect(host.button('Mở lại để sửa')).toBeUndefined();
    expect(host.text()).toContain('Truyện đang được giao cho 2 bé');
    expect(host.text()).toContain('thu hồi');
  });
});

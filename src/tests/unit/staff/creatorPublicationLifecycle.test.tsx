import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import FindingImageFixCard from '@/app/features/staff/FindingImageFix';
import { FindingResponseSummary } from '@/app/features/staff/FindingVerdictsSection';
import type { CreatorPublicationStatus } from '@/app/types/backendContracts';
import type { ApiResponse } from '@/app/types/auth';

const host = vi.hoisted(() => {
  const slots: { value?: unknown; deps?: unknown[]; cleanup?: () => void }[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  return {
    status: vi.fn(), revision: vi.fn(), findings: vi.fn(), respondFinding: vi.fn(), versions: vi.fn(), toast: vi.fn(), decision: vi.fn(), cover: null as string | null, genre: '', categories: [] as unknown[],
    reviewItem: { item: null as unknown, message: '', claimBlocked: false, busy: false, act: async (fn: () => unknown) => { await fn(); return true; }, patch: () => {}, refresh: () => {} },
    begin() { cursor = 0; effects = []; },
    commit() { effects.forEach(effect => effect()); },
    reset() { slots.forEach(s => s.cleanup?.()); slots.length = 0; },
    useState<T>(initial: T | (() => T)) {
      const index = cursor++;
      slots[index] ??= { value: typeof initial === 'function' ? (initial as () => T)() : initial };
      return [slots[index].value as T, (next: T | ((old: T) => T)) => {
        slots[index].value = typeof next === 'function' ? (next as (old: T) => T)(slots[index].value as T) : next;
      }] as const;
    },
    useRef<T>(initial: T) { const index = cursor++; slots[index] ??= { value: { current: initial } }; return slots[index].value as { current: T }; },
    useCallback<T>(fn: T, deps: unknown[]) {
      const index = cursor++;
      const previous = slots[index];
      if (!previous?.deps || deps.some((v, i) => !Object.is(v, previous.deps![i]))) slots[index] = { value: fn, deps };
      return slots[index].value as T;
    },
    useEffect(effect: () => void | (() => void), deps: unknown[]) {
      const index = cursor++;
      const previous = slots[index];
      if (!previous?.deps || deps.some((v, i) => !Object.is(v, previous.deps![i]))) effects.push(() => {
        previous?.cleanup?.(); slots[index] = { deps, cleanup: effect() || undefined };
      });
    },
  };
});
vi.mock('react', async importActual => ({ ...await importActual<typeof import('react')>(),
  useState: host.useState, useEffect: host.useEffect, useLayoutEffect: host.useEffect, useRef: host.useRef, useCallback: host.useCallback, useContext: () => null }));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 7 } }) }));
vi.mock('@/app/lib/motion', () => ({ usePop: () => null, useRiseIn: () => null }));
vi.mock('@/app/lib/toast', () => ({ showToast: host.toast }));
vi.mock('@/app/services/moderationService', () => ({ moderationService: { reportStoryDecision: host.decision } }));
vi.mock('@/app/features/staff/useReviewItem', () => ({ useReviewItem: () => host.reviewItem }));
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: async () => true }));
vi.mock('@/app/services/creatorPublicationService', () => ({ creatorPublicationService: { status: host.status, revision: host.revision, findings: host.findings, respondFinding: host.respondFinding } }));
vi.mock('@/app/services/creatorService', () => ({ creatorService: { get: async () => ({ ok: true, data: { coverImageUrl: host.cover, genre: host.genre } }), versions: host.versions } }));
vi.mock('@/app/services/staffService', () => ({ staffService: { categories: async () => ({ success: true, data: host.categories }) } }));
vi.mock('@/app/features/created/CoverPickerDialog', () => ({ default: () => null, CoverPickerPanel: () => null, prefetchCoverPictures: () => {} }));
vi.mock('@/app/services/storyHistoryService', () => ({ storyHistoryService: { list: async () => ({ success: true, data: [] }), compare: async () => ({ success: false }) } }));
vi.mock('@/app/features/staff/CreatorSafetyPanel', () => ({ default: () => null }));
import CreatorPublication from '@/app/features/staff/CreatorPublication';
import CreatorPublicationLabels from '@/app/features/staff/CreatorPublicationLabels';
import CreatorFindingsPanel, { RevisionBaseDialog } from '@/app/features/staff/CreatorFindingsPanel';
import ContentReportReviewPanel from '@/app/features/staff/ContentReportReviewPanel';
import ReportedContentSection from '@/app/features/staff/ReportedContentSection';
import ModerationStoryOutcomeFields from '@/app/features/staff/ModerationStoryOutcomeFields';
import Select from '@/app/components/Select';
import { newPartDraft, type ChangePartDraft } from '@/app/features/staff/changeRequestOptions';
import type { ContentReportDetailDto, ModerationFindingDto } from '@/app/types/backendContracts';

function deferred<T>() { let resolve!: (v: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; }
function nodes(node: ReactNode): ReactElement<{ children?: ReactNode; onClick?: () => Promise<void> }>[] {
  if (Array.isArray(node)) return node.flatMap(nodes);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const el = node as ReactElement<{ children?: ReactNode; onClick?: () => Promise<void> }>;
  return [el, ...nodes(el.props.children)];
}
function text(node: ReactNode): string {
  if (Array.isArray(node)) return node.map(text).join('');
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  return node && typeof node === 'object' && 'props' in node ? text((node as ReactElement<{ children?: ReactNode }>).props.children) : '';
}
type RevisionDialogProps = { defaultVersionId: number; onConfirm: (versionId: number) => void };
/** Mở hộp thoại chọn bản gốc từ nút tạo bản chỉnh sửa rồi trả props của hộp thoại ở lần vẽ kế tiếp. */
const openRevisionDialog = (render: () => ReactNode, button: ReactElement<{ onClick?: () => unknown }>) => {
  button.props.onClick!();
  return nodes(render()).find(el => el.type === RevisionBaseDialog)?.props as unknown as RevisionDialogProps | undefined;
};
const flush = async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); };
const data = (over: Partial<CreatorPublicationStatus> = {}) => ({ storyId: 44, versionId: 101, reviewStatus: 'Approved',
  isPublished: false, openItemId: null, openItemType: null, openItemStatus: null, ...over } as CreatorPublicationStatus);
const ok = (value: CreatorPublicationStatus) => ({ success: true, data: value, message: '' } as ApiResponse<CreatorPublicationStatus>);
afterEach(() => { host.reset(); host.cover = null; host.genre = ''; host.categories = []; vi.clearAllMocks(); });

describe('Creator publication requests and revisions', () => {
  it('chọn sẵn nhãn theo thể loại ở bước 1, chọn thêm được tới 3, chưa có nhãn thì chưa gửi được', async () => {
    host.cover = '/cover.png';
    host.categories = ['Phiêu lưu', 'Gia đình', 'Tình bạn', 'Lịch sử'].map((displayName, i) => ({ id: i + 1, code: `C${i}`, displayName, group: 'Genre', isActive: true }));
    host.status.mockResolvedValue(ok(data({ reviewStatus: 'None', allowedActions: { canEditCover: true, canSubmitReview: true } })));
    const props = { storyId: 44, versionId: 101, storyStatus: 'Ready', onRevision: vi.fn() };
    const render = () => { host.begin(); const tree = CreatorPublication(props); host.commit(); return tree; };
    const open = async (genre: string) => { host.reset(); host.genre = genre; render(); await flush(); render(); await flush(); };
    const panel = () => nodes(render()).find(el => el.type === CreatorPublicationLabels)!.props as unknown as { selectedIds: number[]; needsPick: boolean; onToggle: (id: number) => void };
    const sendTitle = () => (nodes(render()).find(el => el.type === 'button' && text(el).includes('Gửi bản hiện tại'))!.props as { title?: string }).title;

    await open('Phiêu lưu');
    expect(panel().selectedIds).toEqual([1]);
    expect(panel().needsPick).toBe(false);
    expect(sendTitle()).toBeUndefined();
    for (const id of [2, 3, 4]) panel().onToggle(id);
    expect(panel().selectedIds).toEqual([1, 2, 3]);

    // Một thể loại tự nhập chiếm một trong ba chỗ.
    await open('Trinh thám, Phiêu lưu');
    for (const id of [2, 3]) panel().onToggle(id);
    expect(panel().selectedIds).toEqual([1, 2]);

    await open('Trinh thám – Khám phá');
    expect(panel().selectedIds).toEqual([]);
    expect(sendTitle()).toBe('Chọn ít nhất một thể loại có sẵn trước khi gửi');
    panel().onToggle(4);
    expect(panel().selectedIds).toEqual([4]);
    // Vừa chọn nhãn đầu tiên thì danh mục không tự đóng lại.
    expect(panel().needsPick).toBe(true);
    expect(sendTitle()).toBeUndefined();
  });
  it('đã có nhãn từ bước 1 thì thu gọn, bấm Chọn thêm hoặc đổi mới mở danh mục, bấm Xong thì gọn lại', () => {
    const onToggle = vi.fn();
    const categories = [
      { id: 3, code: 'ADVENTURE', displayName: 'Phiêu lưu', group: 'Genre' as const, isActive: true },
      { id: 7, code: 'VIOLENCE', displayName: 'Bạo lực', group: 'SafetyWarning' as const, isActive: true },
    ];
    const render = () => { host.begin(); return CreatorPublicationLabels({ categories, selectedIds: [3], genre: 'Phiêu lưu', needsPick: false, disabled: false, onToggle }); };
    const click = (label: string) => void nodes(render()).find(el => el.type === 'button' && text(el) === label)!.props.onClick!();
    const tabs = () => nodes(render()).filter(el => (el.props as { role?: string }).role === 'tab').length;
    expect(tabs()).toBe(0);
    click('Chọn thêm hoặc đổi');
    expect(text(render())).not.toContain('Bạo lực');
    click('Cảnh báo an toàn');
    expect(text(render())).toContain('Phiêu lưu');
    click('Bạo lực');
    expect(onToggle).toHaveBeenCalledWith(7);
    click('Xong');
    expect(tabs()).toBe(0);
  });
  it('lets a ready revision choose a cover before the backend allows submitting', async () => {
    host.status.mockResolvedValue(ok(data({
      reviewStatus: 'None',
      allowedActions: { canEditCover: true, canSubmitReview: false },
    })));
    const props = { storyId: 44, versionId: 101, storyStatus: 'Ready', onRevision: vi.fn() };
    const render = () => { host.begin(); const tree = CreatorPublication(props); host.commit(); return tree; };
    render(); await flush();
    const tree = render();
    expect(text(tree)).toContain('Chọn ảnh bìa');
    expect(text(tree)).toContain('Cần chọn ảnh bìa từ tranh trong truyện trước khi gửi duyệt');
    expect(nodes(tree).some(el => el.type === 'button' && text(el).includes('Gửi bản hiện tại cho kiểm duyệt viên'))).toBe(false);
  });
  it.each([
    { name: 'closed review', cover: '/cover.png', withdrawn: false, canSubmit: false, hint: true },
    { name: 'closed review without a cover', cover: null, withdrawn: false, canSubmit: false, hint: false },
    { name: 'withdrawn review', cover: '/cover.png', withdrawn: true, canSubmit: true, hint: false },
    { name: 'never submitted', cover: '/cover.png', withdrawn: false, canSubmit: true, hint: false },
  ])('explains that a new revision is needed only after a closed review ($name)', async ({ cover, withdrawn, canSubmit, hint }) => {
    host.cover = cover;
    host.status.mockResolvedValue(ok(data({
      reviewStatus: 'None', canResubmitWithdrawn: withdrawn,
      allowedActions: { canEditCover: true, canSubmitReview: canSubmit, canCreateRevision: true },
    })));
    const props = { storyId: 44, versionId: 101, storyStatus: 'Ready', onRevision: vi.fn() };
    const render = () => { host.begin(); const tree = CreatorPublication(props); host.commit(); return tree; };
    render(); await flush();
    const tree = render();
    const buttons = nodes(tree).filter(el => el.type === 'button').map(text);
    expect(text(tree).includes('Yêu cầu duyệt trước của bản này đã đóng')).toBe(hint);
    expect(text(tree).includes('Cần tạo bản chỉnh sửa')).toBe(hint);
    expect(buttons.some(label => /Gửi (bản|lại phiên bản) hiện tại/.test(label))).toBe(canSubmit);
    expect(buttons.some(label => label.includes('Tạo bản chỉnh sửa'))).toBe(true);
  });
  it.each([
    { name: 'without a cover', cover: null, canEditCover: true, label: 'Chọn ảnh bìa', shown: true },
    { name: 'with a cover', cover: '/cover.png', canEditCover: true, label: 'Đổi ảnh bìa', shown: true },
    { name: 'when the backend forbids it', cover: null, canEditCover: false, label: 'Chọn ảnh bìa', shown: false },
  ])('lets a withdrawn story pick a cover before resubmitting ($name)', async ({ cover, canEditCover, label, shown }) => {
    host.cover = cover;
    host.status.mockResolvedValue(ok(data({
      reviewStatus: 'None', canResubmitWithdrawn: true,
      allowedActions: { canEditCover, canSubmitReview: true, canCreateRevision: true },
    })));
    const props = { storyId: 44, versionId: 101, storyStatus: 'Ready', onRevision: vi.fn() };
    const render = () => { host.begin(); const tree = CreatorPublication(props); host.commit(); return tree; };
    render(); await flush();
    const button = nodes(render()).find(el => el.type === 'button' && text(el).includes(label));
    expect(!!button).toBe(shown);
    if (button) expect((button.props as { disabled?: boolean }).disabled).toBe(false);
  });
  it('does not call the review closed while a newly picked cover is still being applied', async () => {
    const status = (canSubmitReview: boolean) => ok(data({ reviewStatus: 'None', allowedActions: { canEditCover: true, canSubmitReview, canCreateRevision: true } }));
    host.status.mockResolvedValueOnce(status(false));
    const props = { storyId: 44, versionId: 101, storyStatus: 'Ready', onRevision: vi.fn() };
    const render = () => { host.begin(); const tree = CreatorPublication(props); host.commit(); return tree; };
    render(); await flush();
    nodes(render()).find(el => el.type === 'button' && text(el).includes('Chọn ảnh bìa'))!.props.onClick!();
    const picker = nodes(render()).find(el => 'onSaved' in el.props)!.props as unknown as { onSaved: (url: string) => void };
    const refreshed = deferred<ApiResponse<CreatorPublicationStatus>>();
    host.status.mockReturnValueOnce(refreshed.promise);
    host.cover = '/cover.png';
    picker.onSaved('/cover.png');
    render(); await flush();
    expect(text(render())).not.toContain('Yêu cầu duyệt trước của bản này đã đóng');
    refreshed.resolve(status(true)); await flush();
    const tree = render();
    expect(text(tree)).not.toContain('Yêu cầu duyệt trước của bản này đã đóng');
    expect(nodes(tree).some(el => el.type === 'button' && text(el).includes('Gửi bản hiện tại'))).toBe(true);
  });
  it.each([false, true])('shows idea reuse in publication only when removed and locked (%s)', async locked => {
    host.status.mockResolvedValue(ok(data({
      isPublished: !locked,
      isLocked: locked,
      moderationOutcome: locked ? 'RemoveAndLock' : 'None',
      allowedActions: { hasSavedInput: true, canReuseIdea: true },
    })));
    const props = { storyId: 44, versionId: 101, storyStatus: 'Ready', storySource: 'Ai', onRevision: vi.fn(), onReuseIdea: vi.fn() };
    const render = () => { host.begin(); const tree = CreatorPublication(props); host.commit(); return tree; };
    render(); await flush();
    expect(text(render()).includes('Dùng lại ý tưởng')).toBe(locked);
  });

  it('offers a direct revision for a public minor finding and warns before removal', async () => {
    host.status.mockResolvedValue(ok(data({
      isPublished: true, reviewStatus: 'ChangesRequested', moderationOutcome: 'RequestEditAndResubmit',
      revisionDueAt: '2026-12-30T00:00:00Z', allowedActions: { canCreateRevision: true },
    })));
    const props = { storyId: 44, versionId: 101, storyStatus: 'Ready', onRevision: vi.fn() };
    const render = () => { host.begin(); const tree = CreatorPublication(props); host.commit(); return tree; };
    render(); await flush();
    const tree = render();
    expect(text(tree)).not.toContain('Yêu cầu gỡ để chỉnh sửa');
    const button = nodes(tree).find(el => el.type === 'button' && text(el).includes('Bắt đầu sửa'))!;
    expect(openRevisionDialog(render, button)).toMatchObject({ defaultVersionId: 101, unpublish: true });
    expect(host.revision).not.toHaveBeenCalled();
  });

  it('explains a removed approved version and creates a revision only after the user selects the action', async () => {
    host.status.mockResolvedValue(ok(data()));
    host.revision.mockResolvedValue({ success: true, message: 'Đã tạo' });
    const onPublicationChange = vi.fn(), onRevision = vi.fn(), onLockChange = vi.fn();
    const props = { storyId: 44, versionId: 101, storyStatus: 'Ready', onPublicationChange, onRevision, onLockChange };
    const render = () => { host.begin(); const tree = CreatorPublication(props); host.commit(); return tree; };
    render(); await flush();
    const tree = render();
    expect(text(tree)).toContain('Đã duyệt, hiện chưa công khai');
    expect(text(tree)).not.toContain('Gửi bản hiện tại cho Moderator');
    expect(host.revision).not.toHaveBeenCalled();
    const button = nodes(tree).find(el => el.type === 'button' && text(el).includes('Tạo bản chỉnh sửa để gửi lại'))!;
    const dialog = openRevisionDialog(render, button)!;
    expect(dialog.defaultVersionId).toBe(101);
    expect(host.revision).not.toHaveBeenCalled();
    dialog.onConfirm(101); await flush();
    expect(host.revision).toHaveBeenCalledExactlyOnceWith(44, 101);
    expect(onRevision).toHaveBeenCalledOnce();
    expect(onPublicationChange).toHaveBeenLastCalledWith(null);
  });

  it('ignores a late response after changing story and exposes the new claim state', async () => {
    const old = deferred<ApiResponse<CreatorPublicationStatus>>();
    const next = deferred<ApiResponse<CreatorPublicationStatus>>();
    host.status.mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
    const changed = vi.fn(), onRevision = vi.fn(), onLockChange = vi.fn();
    const render = (storyId: number, versionId: number) => { host.begin(); const tree = CreatorPublication({ storyId, versionId, storyStatus: 'Ready', onRevision, onLockChange, onPublicationChange: changed }); host.commit(); return tree; };
    render(44, 101); render(45, 102);
    const current = data({ storyId: 45, versionId: 102, reviewStatus: 'Pending', openItemId: 30, openItemType: 'PublicStoryReview', openItemStatus: 'Claimed' });
    next.resolve(ok(current)); await flush();
    old.resolve(ok(data())); await flush();
    expect(text(render(45, 102))).toContain('Kiểm duyệt viên đang xử lý');
    expect(changed).toHaveBeenLastCalledWith(current);
    expect(text(render(45, 102))).not.toContain('Tạo bản chỉnh sửa để gửi lại');
  });

  it('does not publish a mismatched version response to its parent', async () => {
    host.status.mockResolvedValue(ok(data({ versionId: 99 })));
    const changed = vi.fn();
    host.begin(); CreatorPublication({ storyId: 44, versionId: 101, onRevision: vi.fn(), onPublicationChange: changed }); host.commit();
    await flush();
    expect(changed.mock.calls.every(([value]) => value === null)).toBe(true);
  });

  it('locks actions, hides revision/submit, and exposes Xem lý do gỡ on RemoveAndLock', async () => {
    const lockedData = data({
      reviewStatus: 'Rejected',
      isArchived: true,
      isLocked: true,
      moderationOutcome: 'RemoveAndLock',
      violatedParts: ['cover', 'content'],
      targetVersionId: 101,
      targetVersionNo: 5,
      latestDecisionReason: 'Vi phạm an toàn nghiêm trọng',
      allowedActions: { canCreateRevision: false, canViewRemovalReason: true, canEditContent: false, canSubmitReview: false },
    });
    host.status.mockResolvedValue(ok(lockedData));
    const onLockChange = vi.fn();
    const render = () => {
      host.begin();
      const tree = CreatorPublication({ storyId: 44, versionId: 101, storyStatus: 'Ready', onRevision: vi.fn(), onLockChange });
      host.commit();
      return tree;
    };
    render(); await flush();
    const tree = render();
    const out = text(tree);
    expect(onLockChange).toHaveBeenLastCalledWith(true);
    expect(out).toContain('Đã gỡ & khóa');
    expect(out).toContain('Xem lý do gỡ');
    expect(out).toContain('Ảnh bìa');
    expect(out).toContain('Nội dung & học liệu');
    expect(out).not.toContain('Tạo bản chỉnh sửa');
    expect(out).not.toContain('Gửi bản hiện tại');
  });

  it('uses the current version when creating a revision after a moderation decision', async () => {
    host.status.mockResolvedValue(ok(data({
      reviewStatus: 'ChangesRequested',
      moderationOutcome: 'RequestEditAndResubmit',
      violatedParts: ['audio'],
      targetVersionId: 98,
      targetVersionNo: 4,
      latestDecisionReason: 'Giọng đọc bị rè',
      allowedActions: { canCreateRevision: true },
    })));
    host.revision.mockResolvedValue({ success: true, message: 'Đã tạo' });
    const render = () => {
      host.begin();
      const tree = CreatorPublication({ storyId: 44, versionId: 101, storyStatus: 'Ready', onRevision: vi.fn() });
      host.commit();
      return tree;
    };
    render(); await flush();
    const tree = render();
    expect(text(tree)).toContain('Hướng dẫn chỉnh sửa từ kiểm duyệt viên');
    expect(text(tree)).toContain('Giọng đọc');
    expect(text(tree)).toContain('Giọng đọc bị rè');
    const btn = nodes(tree).find(el => el.type === 'button' && text(el).includes('Tạo bản chỉnh sửa'))!;
    const dialog = openRevisionDialog(render, btn)!;
    expect(dialog.defaultVersionId).toBe(101);
    // Người dùng chọn một phiên bản cũ hơn làm bản gốc.
    dialog.onConfirm(98); await flush();
    expect(host.revision).toHaveBeenCalledExactlyOnceWith(44, 98);
  });

  it('hides prior edit guidance on the new editable revision', async () => {
    host.status.mockResolvedValue(ok(data({
      versionId: 102,
      reviewStatus: 'None',
      moderationOutcome: 'RequestEditAndResubmit',
      violatedParts: ['audio'],
      targetVersionId: 98,
      targetVersionNo: 4,
      latestDecisionReason: 'Giọng đọc bị rè',
      allowedActions: { canCreateRevision: false, canEditContent: true },
    })));
    const onLockChange = vi.fn();
    const render = () => {
      host.begin();
      const tree = CreatorPublication({ storyId: 44, versionId: 102, storyStatus: 'Draft', onRevision: vi.fn(), onLockChange });
      host.commit();
      return tree;
    };
    render(); await flush();
    const tree = render();
    expect(onLockChange).toHaveBeenLastCalledWith(false);
    expect(text(tree)).toContain('Chưa gửi duyệt');
    expect(text(tree)).not.toContain('Kiểm duyệt viên yêu cầu sửa');
    expect(text(tree)).not.toContain('Hướng dẫn chỉnh sửa từ kiểm duyệt viên');
    expect(text(tree)).not.toContain('Giọng đọc bị rè');
    expect(text(tree)).not.toContain('Tạo bản chỉnh sửa');
  });
});

type AnyEl = ReactElement<Record<string, unknown>>;
/** Như `nodes` nhưng đi vào mọi prop là phần tử (vd. `right`, `partsSlot`), không chỉ `children`. */
function deepNodes(node: unknown): AnyEl[] {
  if (Array.isArray(node)) return node.flatMap(deepNodes);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const el = node as AnyEl;
  return [el, ...Object.values(el.props).flatMap(deepNodes)];
}
const buttonLabeled = (tree: unknown, label: string) =>
  deepNodes(tree).find(el => el.type === 'button' && text(el.props.children as ReactNode).includes(label)) as ReactElement<{ onClick: () => unknown; disabled?: boolean }> | undefined;

const finding = (over: Partial<ModerationFindingDto> = {}): ModerationFindingDto => ({
  storyVersionId: 10,
  id: 1, partType: 'cover', partId: null, sceneIndex: null, quote: null, snapshot: { coverImageUrl: null }, note: 'Bìa bị mờ',
  creatorResponse: null, creatorResponseText: null, respondedAt: null, verdict: null, verdictAt: null, previousFindingId: null, ...over,
});

describe('Creator findings panel', () => {
  const mount = (props: { locked?: boolean; hasDraft?: boolean; contentStep?: boolean } = {}) => {
    const render = () => { host.begin(); const tree = CreatorFindingsPanel({ storyId: 44, ...props }); host.commit(); return tree; };
    return render;
  };

  it('sends the chosen response and note to the findings endpoint and shows the saved answer', async () => {
    host.findings.mockResolvedValue({ success: true, data: [finding()] });
    host.respondFinding.mockResolvedValue({ success: true, data: finding({ creatorResponse: 'Explained', creatorResponseText: 'Giữ ảnh bìa' }) });
    const render = mount();
    render(); await flush();
    expect(host.findings).toHaveBeenCalledWith(44, expect.anything());
    expect(buttonLabeled(render(), 'Lưu phản hồi')).toBeUndefined();
    (deepNodes(render()).find(el => el.type === 'button' && text(el.props.children as ReactNode) === 'Giải trình')!.props.onClick as () => void)();
    const textarea = deepNodes(render()).find(el => el.type === 'textarea')!;
    (textarea.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: '  Giữ ảnh bìa  ' } });
    const save = buttonLabeled(render(), 'Lưu phản hồi')!;
    expect(save.props.disabled).toBe(false);
    await save.props.onClick(); await flush();
    expect(host.respondFinding).toHaveBeenCalledExactlyOnceWith(44, 1, { response: 'Explained', text: 'Giữ ảnh bìa' });
    expect(host.toast).toHaveBeenCalledWith('Đã lưu phản hồi.', 'ok');
    expect(text(render())).toContain('Đã xác nhận 1/1 mục.');
  });

  it('áp dụng gợi ý xong thì chọn "Đã sửa" và kéo tới nút lưu của đúng mục đó', async () => {
    host.findings.mockResolvedValue({ success: true, data: [finding({ partType: 'quiz' })] });
    const render = mount({ hasDraft: true, contentStep: true });
    render(); await flush();
    const nodes = deepNodes(render());
    const scrollIntoView = vi.fn();
    const querySelector = vi.fn(() => ({ scrollIntoView }));
    const list = nodes.find(el => el.props.className === 'st-findings')!;
    (list.props.ref as { current: unknown }).current = { querySelector };
    (nodes.find(el => typeof el.props.onApplied === 'function')!.props.onApplied as () => void)();
    const tree = render();
    expect(querySelector).toHaveBeenLastCalledWith('[data-respond="1"]');
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(buttonLabeled(tree, 'Lưu phản hồi')!.props.disabled).toBe(false);
    render();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });

  const choice = (tree: unknown, label: string) => deepNodes(tree).find(el => el.props.role === 'radio' && text(el.props.children as ReactNode) === label)!;
  const click = (el: AnyEl) => (el.props.onClick as () => void)();
  const picture = (over: Partial<ModerationFindingDto> = {}) => finding({ partType: 'scene_image', sceneIndex: 17, note: 'Tạo lại ảnh', ...over });

  /** Thứ tự tiêu đề nhóm và mục trong hộp, vd. ['# Làm ngay 0/1 xong', 1, '# Để bước 7 …', 2]. */
  const layout = (tree: unknown) => deepNodes(tree).flatMap(el =>
    typeof el.props['data-respond'] === 'number' ? [el.props['data-respond'] as number]
      : el.props.className === 'st-findings-group' ? [`# ${text(el.props.children as ReactNode)}`] : []);
  const cards = (tree: unknown) => deepNodes(tree).filter(el => el.type === FindingImageFixCard);

  it('ở bước 6, mục chữ vào nhóm Làm ngay, tranh và giọng đọc vào nhóm Để bước 7', async () => {
    host.findings.mockResolvedValue({ success: true, data: [
      picture({ id: 1 }), finding({ id: 2, partType: 'quiz', creatorResponse: 'Fixed' }), picture({ id: 3, partType: 'scene_audio' }), finding({ id: 4, partType: 'quiz' }),
    ] });
    const render = mount({ contentStep: true });
    render(); await flush();
    expect(layout(render())).toEqual(['# Làm ngay1/2 xong', 2, 4, '# Để bước 7, bây giờ chưa cần làm gì2 mục', 1, 3]);
  });

  it('mục để bước 7 không có nút mờ, chỉ có lời hướng dẫn và nút Giải trình', async () => {
    host.findings.mockResolvedValue({ success: true, data: [picture()] });
    const render = mount({ contentStep: true });
    render(); await flush();
    const tree = render();
    expect(layout(tree)).toEqual(['# Để bước 7, bây giờ chưa cần làm gì1 mục', 1]);
    expect(cards(tree)).toHaveLength(0);
    expect(deepNodes(tree).filter(el => el.type === 'button').map(el => [text(el.props.children as ReactNode), el.props.disabled])).toEqual([['Giải trình', false]]);
    expect(text(tree)).toContain('Hệ thống tự vẽ lại cảnh này theo ghi chú');
    expect(text(tree)).toContain('Muốn giữ tranh cũ?');
    click(choice(tree, 'Giải trình'));
    expect(text(render())).not.toContain('Hệ thống tự vẽ lại');
    expect(text(render())).toContain('là giữ tranh cũ');
  });

  it('khi máy chủ báo chưa có tranh thì mục chuyển nhóm, có tranh rồi thì trở lại; thẻ theo dõi tranh vẫn giữ', async () => {
    host.findings.mockResolvedValue({ success: true, data: [picture()] });
    const render = mount();
    render(); await flush();
    expect(layout(render())).toEqual([1]);
    const block = (reason: string | null) => (cards(render())[0].props.onBlocked as (r: string | null) => void)(reason);
    block('AI_FIX_MEDIA_NOT_READY');
    expect(layout(render())[0]).toContain('Để bước 7');
    block('AI_FIX_REVISION_REQUIRED');
    expect(text(render())).toContain('Tạo bản chỉnh sửa');
    block(null);
    expect(layout(render())).toEqual([1]);
    expect(choice(render(), 'Đã sửa').props.disabled).toBe(false);
  });

  it('mục tranh đã lưu "Đã sửa" mà quay về bước 6 thì vẫn thấy phản hồi đã lưu', async () => {
    host.findings.mockResolvedValue({ success: true, data: [picture({ creatorResponse: 'Fixed' })] });
    const render = mount({ contentStep: true });
    render(); await flush();
    expect(deepNodes(render()).some(el => el.type === FindingResponseSummary)).toBe(true);
  });

  it('không có mục phải chờ, hoặc chỉ xem, thì không chia nhóm', async () => {
    host.findings.mockResolvedValue({ success: true, data: [finding()] });
    const plain = mount({ contentStep: true });
    plain(); await flush();
    expect(layout(plain())).toEqual([1]);
    expect(choice(plain(), 'Đã sửa').props.disabled).toBe(false);
  });

  it('truyện đã gửi duyệt lại thì không chia nhóm', async () => {
    host.findings.mockResolvedValue({ success: true, data: [picture()] });
    const locked = mount({ contentStep: true, locked: true });
    locked(); await flush();
    expect(layout(locked())).toEqual([]);
  });

  it('bỏ chọn được bằng nút "Bỏ chọn" hoặc bấm lại, và giữ lời đã gõ', async () => {
    host.findings.mockResolvedValue({ success: true, data: [picture()] });
    const render = mount({ contentStep: true });
    render(); await flush();
    click(choice(render(), 'Giải trình'));
    (deepNodes(render()).find(el => el.type === 'textarea')!.props.onChange as (e: { target: { value: string } }) => void)({ target: { value: 'Giữ tranh' } });
    buttonLabeled(render(), 'Bỏ chọn')!.props.onClick();
    const cleared = render();
    expect(choice(cleared, 'Giải trình').props['aria-checked']).toBe(false);
    expect(buttonLabeled(cleared, 'Lưu phản hồi')).toBeUndefined();
    expect(buttonLabeled(cleared, 'Bỏ chọn')).toBeUndefined();
    click(choice(render(), 'Giải trình'));
    expect(deepNodes(render()).find(el => el.type === 'textarea')!.props.value).toBe('Giữ tranh');
    click(choice(render(), 'Giải trình'));
    expect(choice(render(), 'Giải trình').props['aria-checked']).toBe(false);
    expect(host.respondFinding).not.toHaveBeenCalled();
  });

  it('phản hồi đã lưu thì bấm lại không mất; đổi sang lựa chọn khác rồi bỏ chọn thì về phản hồi đã lưu', async () => {
    host.findings.mockResolvedValue({ success: true, data: [finding({ creatorResponse: 'Explained', creatorResponseText: 'Giữ bìa' })] });
    const render = mount();
    render(); await flush();
    click(choice(render(), 'Giải trình'));
    expect(choice(render(), 'Giải trình').props['aria-checked']).toBe(true);
    expect(buttonLabeled(render(), 'Bỏ chọn')).toBeUndefined();
    click(choice(render(), 'Đã sửa'));
    buttonLabeled(render(), 'Bỏ chọn')!.props.onClick();
    expect(choice(render(), 'Giải trình').props['aria-checked']).toBe(true);
    expect(buttonLabeled(render(), 'Lưu phản hồi')).toBeUndefined();
  });

  it('blocks saving an explanation without text', async () => {
    host.findings.mockResolvedValue({ success: true, data: [finding()] });
    const render = mount();
    render(); await flush();
    (deepNodes(render()).find(el => el.type === 'button' && text(el.props.children as ReactNode) === 'Giải trình')!.props.onClick as () => void)();
    expect(buttonLabeled(render(), 'Lưu phản hồi')!.props.disabled).toBe(true);
  });

  it('switches to read-only when the backend answers 409 after a resubmission', async () => {
    host.findings.mockResolvedValue({ success: true, data: [finding()] });
    host.respondFinding.mockResolvedValue({ success: false, status: 409, message: 'Mục lỗi không còn sửa được.' });
    const render = mount();
    render(); await flush();
    (deepNodes(render()).find(el => el.type === 'button' && text(el.props.children as ReactNode) === 'Đã sửa')!.props.onClick as () => void)();
    await buttonLabeled(render(), 'Lưu phản hồi')!.props.onClick(); await flush();
    const tree = render();
    expect(host.toast).toHaveBeenCalledWith('Mục lỗi không còn sửa được.', 'err');
    expect(text(tree)).toContain('Truyện đã được gửi duyệt lại nên phản hồi không sửa được nữa.');
    expect(text(tree)).not.toContain('Đủ mọi mục mới gửi duyệt lại');
    expect(buttonLabeled(tree, 'Lưu phản hồi')).toBeUndefined();
    expect(deepNodes(tree).some(el => el.props.role === 'radiogroup')).toBe(false);
  });

  it('renders read-only from the start while a resubmission is pending', async () => {
    host.findings.mockResolvedValue({ success: true, data: [finding({ creatorResponse: 'Fixed' })] });
    const render = mount({ locked: true });
    render(); await flush();
    const tree = render();
    expect(text(tree)).toContain('Đã xác nhận 1/1 mục.');
    expect(text(tree)).toContain('Truyện đã được gửi duyệt lại nên phản hồi không sửa được nữa.');
    expect(text(tree)).not.toContain('Đủ mọi mục mới gửi duyệt lại');
    expect(deepNodes(tree).some(el => el.props.role === 'radiogroup')).toBe(false);
  });
});

describe('RevisionBaseDialog', () => {
  it('passes the version picked in the list to onConfirm', async () => {
    host.versions.mockResolvedValue({ ok: true, data: [
      { versionId: 98, versionNo: 2, createdAt: '2026-12-01T00:00:00Z' },
      { versionId: 101, versionNo: 3, createdAt: '2026-12-10T00:00:00Z' },
    ] });
    const onConfirm = vi.fn();
    const render = () => { host.begin(); const tree = RevisionBaseDialog({ storyId: 44, defaultVersionId: 101, onClose: vi.fn(), onConfirm }); host.commit(); return tree; };
    render(); await flush();
    const select = deepNodes(render()).find(el => el.type === Select)!;
    expect(select.props.value).toBe('101');
    expect((select.props.options as { value: string }[]).map(o => o.value)).toEqual(['101', '98']);
    (select.props.onChange as (value: string) => void)('98');
    buttonLabeled(render(), 'Tạo bản chỉnh sửa')!.props.onClick();
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith(98);
  });

  it('confirms the default version when the list cannot be loaded', async () => {
    host.versions.mockResolvedValue({ ok: false, message: 'Lỗi mạng' });
    const onConfirm = vi.fn();
    const render = () => { host.begin(); const tree = RevisionBaseDialog({ storyId: 44, defaultVersionId: 101, onClose: vi.fn(), onConfirm }); host.commit(); return tree; };
    render(); await flush();
    expect(text(render())).toContain('Lỗi mạng');
    buttonLabeled(render(), 'Tạo bản chỉnh sửa')!.props.onClick();
    expect(onConfirm).toHaveBeenCalledExactlyOnceWith(101);
  });
});

describe('ContentReportReviewPanel request-edit payload', () => {
  it('sends parts and no violatedParts when asking the creator to edit and resubmit', async () => {
    host.reviewItem.item = {
      kind: 'ContentReport',
      data: {
        itemId: 28, reportId: 8, reason: 'Other', description: null, attachmentUrl: null, isReviewItem: false, requestedByUserId: null, requestedByName: null,
        itemStatus: 'Claimed', createdAt: '2026-12-20T00:00:00Z', story: { title: 'Mái nhà', scope: 'Public' }, version: { versionId: 101, versionNo: 3 },
        scenes: [{ sceneId: 31, sceneIndex: 0, text: 'Cảnh một', imageUrls: [], audioUrls: [] }], vocabulary: [], quizzes: [], listening: [],
      } as unknown as ContentReportDetailDto,
    };
    host.decision.mockResolvedValue({ success: true, data: { keptPublic: true, revisionDueAt: '2026-12-30T12:00:00Z' }, message: '' });
    const onDecision = vi.fn();
    const render = () => { host.begin(); const tree = ContentReportReviewPanel({ id: 28, onDecision }); host.commit(); return tree; };
    render();
    const fields = () => deepNodes(render()).find(el => el.type === ModerationStoryOutcomeFields)!.props as {
      onOutcomeChange: (o: string) => void; onReasonChange: (r: string) => void;
    };
    fields().onOutcomeChange('RequestEditAndResubmit');
    fields().onReasonChange('Cần sửa lời thoại');
    (deepNodes(render()).find(el => el.type === ReportedContentSection)!.props.onMarksChange as (rows: ChangePartDraft[]) => void)([
      { ...newPartDraft('scene_text', '31'), note: 'Tránh chi tiết đáng sợ', severity: 'Safety', safetyReasons: ['psychological_impact'] },
      { ...newPartDraft('metadata'), note: 'Tên truyện chưa phù hợp' },
    ]);
    await buttonLabeled(render(), 'Yêu cầu sửa & gửi lại')!.props.onClick(); await flush();
    expect(host.decision).toHaveBeenCalledOnce();
    const [id, body] = host.decision.mock.calls[0] as [number, Record<string, unknown>];
    expect(id).toBe(28);
    expect(body).toMatchObject({
      outcome: 'RequestEditAndResubmit', reason: 'Cần sửa lời thoại', targetVersionId: 101,
      parts: [
        { partType: 'scene_text', partId: 31, note: 'Tránh chi tiết đáng sợ', severity: 'Safety', safetyReasons: ['psychological_impact'] },
        { partType: 'metadata', partId: null, note: 'Tên truyện chưa phù hợp' },
      ],
    });
    expect(body).not.toHaveProperty('violatedParts');
    expect(onDecision).toHaveBeenCalledWith('ChangesRequested', { keptPublic: true, revisionDueAt: '2026-12-30T12:00:00Z' });
  });

  it('đánh dấu lỗi ngay ở cảnh thì chuyển sang Yêu cầu chỉnh sửa, phần Quyết định chỉ tóm tắt', () => {
    host.reviewItem.item = {
      kind: 'ContentReport',
      data: {
        itemId: 28, reportId: 8, reason: 'WrongAgeBand', description: null, attachmentUrl: null, isReviewItem: false, requestedByUserId: null, requestedByName: null,
        itemStatus: 'Claimed', createdAt: '2026-12-20T00:00:00Z', story: { title: 'Mái nhà', scope: 'Public' }, version: { versionId: 101, versionNo: 3 },
        scenes: [{ sceneId: 31, sceneIndex: 0, text: 'Cảnh một', imageUrls: [], audioUrls: [] }], vocabulary: [], quizzes: [], listening: [],
      } as unknown as ContentReportDetailDto,
    };
    const render = () => { host.begin(); const tree = ContentReportReviewPanel({ id: 28, onDecision: vi.fn() }); host.commit(); return tree; };
    render();
    type Section = { marks: ChangePartDraft[]; onMarksChange: (next: ChangePartDraft[]) => void };
    const section = () => deepNodes(render()).find(el => el.type === ReportedContentSection)!.props as unknown as Section;
    const fields = () => deepNodes(render()).find(el => el.type === ModerationStoryOutcomeFields)!.props as { outcome: string; onOutcomeChange: (o: string) => void };
    expect(fields().outcome).toBe('RemoveAndLock');
    expect(buttonLabeled(render(), 'Bỏ tất cả đánh dấu')).toBeUndefined();

    const mark = newPartDraft('scene_text', '31');
    section().onMarksChange([...section().marks, mark]);
    expect(fields().outcome).toBe('RequestEditAndResubmit');
    expect(section().marks).toEqual([mark]);
    const parts = () => renderToStaticMarkup(<>{(deepNodes(render()).find(el => el.type === ModerationStoryOutcomeFields)!.props as { partsSlot: ReactNode }).partsSlot}</>);
    expect(parts()).toContain('Cảnh 1 (chữ) · thiếu ghi chú');
    expect(parts()).not.toContain('<textarea');
    // An toàn mà chưa chọn lý do thì chưa gửi được.
    section().onMarksChange([{ ...mark, note: 'Đáng sợ', severity: 'Safety', safetyReasons: [] }]);
    expect(parts()).toContain('Cảnh 1 (chữ) · An toàn · thiếu lý do an toàn');
    expect(buttonLabeled(render(), 'Bỏ qua báo cáo')!.props.disabled).toBe(true);

    // Đã tự chọn Gỡ & khóa thì sửa ghi chú không đổi lại hướng xử lý.
    fields().onOutcomeChange('RemoveAndLock');
    section().onMarksChange([{ ...mark, note: 'Câu quá dài' }]);
    expect(fields().outcome).toBe('RemoveAndLock');

    (buttonLabeled(render(), 'Bỏ tất cả đánh dấu')!.props.onClick as () => void)();
    expect(section().marks).toEqual([]);
    fields().onOutcomeChange('RequestEditAndResubmit');
    expect(parts()).toContain('Chưa đánh dấu vị trí nào');
    expect(buttonLabeled(render(), 'Bỏ tất cả đánh dấu')).toBeUndefined();
  });
});

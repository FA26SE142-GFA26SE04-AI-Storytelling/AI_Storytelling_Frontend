import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';
import type { LeaveGuard } from '@/app/lib/leaveGuard';

type Fields = { form: { title: string; content: string }; onChange: (patch: { title?: string; content?: string }) => void };
const env = vi.hoisted(() => ({ guard: null as null | (() => Promise<boolean> | boolean), confirm: vi.fn(), fields: null as unknown, edit: null as null | ((step: string) => void), kid: 14, kids: [14, 15] }));
const api = vi.hoisted(() => ({ mine: vi.fn(), get: vi.fn(), versions: vi.fn(), workflow: vi.fn(), create: vi.fn() }));
const trash = vi.hoisted(() => ({ move: vi.fn() }));

vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  ...(await import('@/tests/unit/helpers/hookHost')).hooks,
  useMemo: (fn: () => unknown) => fn(),
  useContext: () => (guard: LeaveGuard | null) => { env.guard = guard; },
}));
const user = { id: 7 };
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user }) }));
vi.mock('@/app/context/WorkspaceDataContext', () => ({ useWorkspaceData: () => ({ children: env.kids.map((id) => ({ id, nickname: `Bé ${id}`, status: 'Active' })), childrenLoading: false }) }));
vi.mock('@/app/lib/chooseChild', () => ({ chooseChild: async () => ({ id: env.kid, nickname: `Bé ${env.kid}`, status: 'Active' }) }));
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: env.confirm }));
vi.mock('@/app/lib/toast', () => ({ showToast: vi.fn() }));
vi.mock('@/app/lib/motion', () => ({ useRiseIn: () => ({ current: null }) }));
vi.mock('@/app/services/parentAuthoringService', () => ({ parentAuthoringService: api }));
vi.mock('@/app/services/storyTrashService', async (original) => ({ ...await original<object>(), storyTrashService: trash }));
vi.mock('@/app/services/parentPackageService', () => ({ parentPackageService: { list: async () => ({ success: true, data: [] }) } }));
vi.mock('@/app/features/children/useMyRole', () => ({ useMyRole: () => ({ can: () => true }) }));
vi.mock('@/app/components/Dialog', () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/app/components/InfoTip', () => ({ default: () => null }));
vi.mock('@/app/features/review/StoryHistory', () => ({ default: () => null }));
vi.mock('@/app/features/authoring/StoryFields', () => ({ default: (props: unknown) => { env.fields = props; return null; } }));
vi.mock('@/app/features/authoring/AuthoringGuides', () => ({ default: () => null }));
vi.mock('@/app/features/authoring/StoryOutlineTemplates', () => ({ default: () => null }));
vi.mock('@/app/features/authoring/ParentSetupPanel', () => ({ default: () => null }));
vi.mock('@/app/features/authoring/WriteToolTabs', () => ({ default: () => null, ToolPanel: () => null }));
vi.mock('@/app/features/authoring/ParentOutlineAiTab', () => ({ default: () => null, addAssistanceRef: vi.fn() }));
vi.mock('@/app/features/authoring/ParentManualMedia', () => ({ default: () => null }));
vi.mock('@/app/features/authoring/ReadabilityHints', () => ({ default: () => null, SentenceEndHint: () => null }));
vi.mock('@/app/features/authoring/FamilyPackages', async (original) => ({ ...await original<object>(), default: () => null }));
vi.mock('@/app/features/story-workflow/StepRail', async (original) => ({
  ...await original<object>(), StepRail: () => null, StepReview: ({ children, onEdit }: { children: ReactNode; onEdit: (step: string) => void }) => { env.edit = onEdit; return children; },
}));

import AuthoringWorkspace from '@/app/features/authoring/AuthoringWorkspace';
import { writeManualStory } from '@/app/features/story-workflow/storyStudioSession';

const ok = <T,>(data: T) => ({ success: true, status: 200, message: '', data });
const offline = { success: false, status: 0, message: 'Không thực hiện được thao tác.', data: null };
const RETRY = 'Hãy kiểm tra mạng rồi bấm Thử lại.';
type Row = { id: number; child: number | null; version?: number | null };
let rows: Row[] = [];
const story = (r: Row) => ({ storyId: r.id, title: 'Truyện của gia đình', selectedVersionId: r.version ?? null, revisionToken: 'r', status: 'Draft', isPublished: false });
const draftOf = (r: Row) => ({ story: story(r), childProfileId: r.child, purpose: 'free', isLocked: false });
const fields = () => env.fields as Fields | null;

let host: ReturnType<typeof createHost>;
const go = vi.fn();
const settle = async () => { for (let i = 0; i < 8; i++) await host.settle(); };
const open = async (resumeStoryId?: number) => { env.fields = null; host = createHost(() => <AuthoringWorkspace go={go} resumeStoryId={resumeStoryId ?? null} />); await settle(); };
/** Truyện đã lưu mở ở bước sau: quay về bước soạn rồi đọc nội dung. */
const manuscript = async () => { env.fields = null; env.edit?.('write'); await settle(); return fields()?.form.content; };
const events = new Map<string, (e: { preventDefault: () => void }) => void>();
const store = new Map<string, string>();

beforeEach(() => {
  env.guard = null; env.edit = null; env.kid = 14; env.kids = [14, 15]; env.confirm.mockReset(); go.mockReset(); events.clear(); store.clear();
  api.mine.mockReset().mockImplementation(async () => ok({ items: rows.map(story), totalCount: rows.length }));
  api.get.mockReset().mockImplementation(async (id: number) => ok(draftOf(rows.find((r) => r.id === id)!)));
  api.versions.mockReset().mockImplementation(async (id: number) => ok([{ versionId: id * 10, versionNo: 1, title: 'Thỏ con', content: `Nội dung ${id}`, sourceDeclaration: '', rightsDeclaration: '' }]));
  api.workflow.mockReset().mockResolvedValue(ok([]));
  trash.move.mockReset().mockResolvedValue(ok(null));
  api.create.mockReset().mockImplementation(async (body: { childProfileId: number | null }) => {
    const row = { id: 900 + rows.length, child: body.childProfileId }; rows = [row, ...rows]; return ok(draftOf(row));
  });
  vi.stubGlobal('window', { addEventListener: (n: string, f: never) => events.set(n, f), removeEventListener: (n: string) => events.delete(n) });
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) });
});
afterEach(() => { host?.unmount(); vi.unstubAllGlobals(); });
const opened = () => api.workflow.mock.calls.at(-1)?.[0];

describe('Tự viết của phụ huynh: không tạo nháp thừa', () => {
  it('dùng lại bản trống của đúng bé, dù bản trống đầu danh sách thuộc bé khác', async () => {
    rows = [{ id: 3, child: 15 }, { id: 2, child: null }, { id: 1, child: 14 }];
    await open();
    expect(api.create).not.toHaveBeenCalled();
    expect(opened()).toBe(1);
  });

  it('bản không gắn bé thì không dùng cho bé đã chọn, tạo đúng một bản cho bé', async () => {
    rows = [{ id: 2, child: null }];
    await open();
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(api.create.mock.calls[0][0].childProfileId).toBe(14);
  });

  it('truyện gia đình (chưa có bé) dùng lại bản không gắn bé', async () => {
    env.kids = []; rows = [{ id: 3, child: 15 }, { id: 2, child: null }];
    await open();
    expect(api.create).not.toHaveBeenCalled();
    expect(opened()).toBe(2);
  });

  it('không mở được bản trống cũ: báo lỗi, thử lại thì mở đúng bản đó, không tạo nháp mới', async () => {
    rows = [{ id: 1, child: 14 }];
    api.get.mockResolvedValueOnce(offline);
    await open();
    expect(api.create).not.toHaveBeenCalled();
    expect(host.text()).toContain('Chưa mở được bản nháp');
    expect(host.text()).toContain(RETRY);
    host.button('Thử lại mở bản nháp')!.onClick();
    await settle();
    expect(api.create).not.toHaveBeenCalled();
    expect(opened()).toBe(1);
  });

  it('tìm thấy bản trống nhưng lần mở sau đó lỗi: thử lại cũng không tạo nháp mới', async () => {
    rows = [{ id: 1, child: 14 }];
    api.get.mockResolvedValueOnce(ok(draftOf(rows[0]))).mockResolvedValueOnce(offline);
    await open();
    host.button('Thử lại mở bản nháp')!.onClick();
    await settle();
    expect(api.create).not.toHaveBeenCalled();
    expect(opened()).toBe(1);
  });

  it('truyện đang soạn dở trong phiên này tải lỗi: vẫn mở lại truyện đó', async () => {
    rows = [{ id: 5, child: 14, version: 50 }];
    writeManualStory(7, 14, 5);
    api.get.mockResolvedValueOnce(offline).mockResolvedValueOnce(offline);
    await open();
    expect(api.create).not.toHaveBeenCalled();
    host.button('Thử lại mở bản nháp')!.onClick();
    await settle();
    expect(await manuscript()).toBe('Nội dung 5');
  });
});

describe('Tự viết của phụ huynh: tải nội dung lỗi', () => {
  it.each(['versions', 'workflow'] as const)('%s lỗi: không mở ô soạn trống, thử lại thì đủ nội dung', async (part) => {
    rows = [{ id: 5, child: 14, version: 50 }];
    api[part].mockResolvedValueOnce(offline);
    await open(5);
    expect(fields()).toBeNull();
    expect(host.text()).toContain(RETRY);
    host.button('Thử lại mở bản nháp')!.onClick();
    await settle();
    expect(await manuscript()).toBe('Nội dung 5');
  });
});

describe('Tự viết của phụ huynh: chữ chưa lưu', () => {
  const asksOnUnload = () => { const preventDefault = vi.fn(); events.get('beforeunload')?.({ preventDefault }); return preventDefault.mock.calls.length > 0; };

  it('chỉ hỏi khi đã gõ', async () => {
    rows = [{ id: 1, child: 14 }];
    await open();
    expect(env.guard).toBeNull();
    fields()!.onChange({ content: 'Ngày xưa' });
    host.render();
    expect(asksOnUnload()).toBe(true);
    env.confirm.mockResolvedValueOnce(false);
    expect(await env.guard!()).toBe(false);
  });

  it('mở bản nháp mới từ truyện đã lưu: tên mặc định không tính là chữ chưa lưu', async () => {
    rows = [{ id: 5, child: 14, version: 50 }];
    await open(5);
    host.button('Bản nháp mới')!.onClick();
    await settle();
    expect(api.create).toHaveBeenCalledTimes(1);
    expect(env.guard).toBeNull();
  });

  it('đổi bé khi còn chữ: hỏi trước, chọn ở lại thì giữ chữ', async () => {
    rows = [{ id: 1, child: 14 }];
    await open();
    fields()!.onChange({ content: 'Ngày xưa' });
    host.render();
    env.kid = 15; env.confirm.mockResolvedValueOnce(false);
    host.button('Đổi bé, đang soạn cho Bé 14')!.onClick();
    await settle();
    expect(env.confirm).toHaveBeenCalledTimes(1);
    expect(fields()?.form.content).toBe('Ngày xưa');
  });

  it('bỏ truyện: đã đồng ý bỏ thì rời trang, không còn câu hỏi về chữ chưa lưu', async () => {
    rows = [{ id: 1, child: 14 }];
    await open();
    fields()!.onChange({ content: 'Ngày xưa' });
    host.render();
    env.confirm.mockResolvedValueOnce(true);
    let guardAtLeave: unknown = 'chưa rời';
    go.mockImplementation(() => { guardAtLeave = env.guard; });
    host.button('Bỏ truyện')!.onClick();
    await settle();
    expect(go).toHaveBeenCalledWith('created');
    expect(guardAtLeave).toBeNull();
  });

  it('bỏ truyện khi còn truyện dở khác: mở truyện đó', async () => {
    rows = [{ id: 5, child: 14, version: 50 }, { id: 6, child: 14, version: 60 }];
    await open(5);
    env.confirm.mockResolvedValueOnce(true);
    host.button('Bỏ truyện')!.onClick();
    await settle();
    expect(await manuscript()).toBe('Nội dung 6');
  });

  it('bỏ truyện đã chốt gói cho bé: hỏi thêm một lần rồi mới bỏ', async () => {
    rows = [{ id: 1, child: 14 }];
    await open();
    trash.move.mockResolvedValueOnce({ success: false, status: 409, message: 'Hãy xác nhận', errors: ['STORY_USED_BY_CHILD'], data: null });
    env.confirm.mockResolvedValueOnce(true).mockResolvedValueOnce(true);
    host.button('Bỏ truyện')!.onClick();
    await settle();
    expect(env.confirm).toHaveBeenCalledTimes(2);
    expect(trash.move.mock.calls.at(-1)).toEqual(['parent', 1, true]);
    expect(go).toHaveBeenCalledWith('created');
  });

  it('bỏ truyện đã chốt gói nhưng không đồng ý ở lần hỏi thêm: ở lại truyện', async () => {
    rows = [{ id: 1, child: 14 }];
    await open();
    trash.move.mockResolvedValueOnce({ success: false, status: 409, message: 'Hãy xác nhận', errors: ['STORY_USED_BY_CHILD'], data: null });
    env.confirm.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    host.button('Bỏ truyện')!.onClick();
    await settle();
    expect(trash.move).toHaveBeenCalledTimes(1);
    expect(go).not.toHaveBeenCalled();
  });
});

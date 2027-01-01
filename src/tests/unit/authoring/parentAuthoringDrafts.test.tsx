import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';
import type { LeaveGuard } from '@/app/lib/leaveGuard';

type Fields = { form: { title: string; content: string }; onChange: (patch: { title?: string; content?: string }) => void };
const env = vi.hoisted(() => ({ guard: null as null | (() => Promise<boolean> | boolean), confirm: vi.fn(), fields: null as unknown, packages: null as null | { onBack?: () => void; onList: (list: unknown[]) => void; view: string }, packageList: [] as unknown[], edit: null as null | ((step: string) => void), kid: 14, kids: [14, 15] }));
const api = vi.hoisted(() => ({ mine: vi.fn(), get: vi.fn(), versions: vi.fn(), workflow: vi.fn(), create: vi.fn(), check: vi.fn(), confirmContent: vi.fn() }));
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
vi.mock('@/app/services/parentPackageService', () => ({ parentPackageService: { list: async () => ({ success: true, data: env.packageList }) } }));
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
vi.mock('@/app/features/authoring/FamilyPackages', async (original) => ({ ...await original<object>(), default: (props: never) => { env.packages = props; return null; } }));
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
  env.guard = null; env.edit = null; env.packages = null; env.packageList = []; api.check.mockReset(); api.confirmContent.mockReset(); env.kid = 14; env.kids = [14, 15]; env.confirm.mockReset(); go.mockReset(); events.clear(); store.clear();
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

describe('Tự viết của phụ huynh: kiểm tra an toàn khi giao một bé', () => {
  const warning = { source: 'GrayZone', code: 'GRAY_ZONE_WARNING', reason: 'Có chi tiết hơi đáng sợ', evidence: ['Thỏ con lạc trong rừng tối.'], occurredAtUtc: '2026-12-28T00:00:00Z' };
  const checkOf = (extra: object = {}) => ({ checkId: 70, storyVersionId: 50, contextFingerprint: 'f', canPrepare: true, errors: [], warnings: [], coverage: 'Đã kiểm tra.', grayZoneStatus: 'Passed', assessmentWarnings: [], requiresParentAcknowledgement: false, ...extra });
  const operation = (result: object) => ({ id: 70, storyVersionId: 50, kind: 'Check', createdAt: '', revokedAt: null, sourceIsCurrent: true, result });
  const openConfirm = async (check: object) => {
    rows = [{ id: 5, child: 14, version: 50 }];
    api.workflow.mockResolvedValue(ok([operation(check)]));
    api.confirmContent.mockResolvedValue(ok({ confirmationId: 71, storyVersionId: 50, checkId: 70, checklist: null }));
    await open(5);
    env.packages!.onBack!();
    await settle();
  };
  const boxes = () => host.nodes().filter((n) => n.type === 'input' && n.props.type === 'checkbox').map((n) => n.props as { onChange: (e: { target: { checked: boolean } }) => void });
  const tick = async (from: number, to?: number) => {
    const count = boxes().slice(from, to).length;
    for (let i = 0; i < count; i++) { boxes()[from + i].onChange({ target: { checked: true } }); host.render(); }
    await settle();
  };
  const next = () => host.button('Xác nhận và tiếp tục')!;

  it('nguy hiểm thấp: hiện lý do và câu trong truyện, phải tích đã đọc cảnh báo mới đi tiếp', async () => {
    await openConfirm(checkOf({ grayZoneStatus: 'Warning', assessmentWarnings: [warning], requiresParentAcknowledgement: true }));
    expect(host.text()).toContain('Có chi tiết hơi đáng sợ');
    expect(host.text()).toContain('Thỏ con lạc trong rừng tối.');
    expect(host.text()).not.toContain('không có lỗi');
    expect(boxes()).toHaveLength(5);
    await tick(1);
    expect(next().disabled).toBe(true);
    await tick(0, 1);
    expect(next().disabled).toBe(false);
    next().onClick();
    await settle();
    expect(api.confirmContent.mock.calls[0][1]).toMatchObject({ checkId: 70, acknowledgeAssessmentWarnings: true });
  });

  it('AI không kiểm tra được: báo rõ, cho kiểm tra lại hoặc tự xác nhận để đi tiếp', async () => {
    await openConfirm(checkOf({ grayZoneStatus: 'Unavailable', requiresParentAcknowledgement: true, assessmentWarnings: [{ ...warning, code: 'GRAY_ZONE_SERVICE_FAILED', reason: '', evidence: [] }] }));
    expect(host.text()).toContain('Không kiểm tra được');
    expect(host.text()).not.toContain('GRAY_ZONE_SERVICE_FAILED');
    expect(host.button('Kiểm tra lại')).toBeDefined();
    await tick(0);
    expect(next().disabled).toBe(false);
  });

  it('truyện an toàn: không đòi tích thêm', async () => {
    await openConfirm(checkOf());
    expect(host.text()).toContain('không có lỗi');
    expect(boxes()).toHaveLength(4);
    await tick(0);
    next().onClick();
    await settle();
    expect(api.confirmContent.mock.calls[0][1].acknowledgeAssessmentWarnings).toBe(false);
  });

  it('nguy hiểm cao: không cho đi tiếp, chỉ ra câu cần sửa và không bảo chờ kiểm duyệt viên', async () => {
    await openConfirm(checkOf({ canPrepare: false, errors: ['SAFETY_MODERATION_REQUIRED'], grayZoneStatus: 'Blocked', assessmentWarnings: [{ ...warning, code: 'MODERATION_HARD_BLOCK', reason: 'Có cảnh bạo lực' }] }));
    expect(host.text()).toContain('Có cảnh bạo lực');
    expect(host.text()).toContain('Thỏ con lạc trong rừng tối.');
    expect(host.text()).not.toContain('kiểm duyệt viên');
    expect(boxes()).toHaveLength(0);
    expect(next().disabled).toBe(true);
  });

  it('vừa kiểm tra xong thì ở lại màn hình để đọc cảnh báo, không tự nhảy sang cách nhiều bé', async () => {
    const result = checkOf({ grayZoneStatus: 'Warning', assessmentWarnings: [warning], requiresParentAcknowledgement: true });
    api.check.mockImplementation(async () => { api.workflow.mockResolvedValue(ok([operation(result)])); return ok(result); });
    rows = [{ id: 5, child: 14, version: 50 }];
    await open(5);
    env.packages!.onBack!();
    await settle();
    expect(api.check).toHaveBeenCalledTimes(1);
    expect(host.text()).toContain('Có chi tiết hơi đáng sợ');
    expect(next()).toBeDefined();
  });

  it('bản kiểm tra cũ chưa có trường cảnh báo vẫn dùng được', async () => {
    await openConfirm({ checkId: 70, storyVersionId: 50, contextFingerprint: 'f', canPrepare: true, errors: [], warnings: [], coverage: 'x' });
    await tick(0);
    expect(next().disabled).toBe(false);
  });
});

describe('Tự viết của phụ huynh: chuyển bước ở luồng nhiều bé', () => {
  const pack = (extra: object = {}) => ({ packageId: 1, storyId: 5, storyVersionId: 50, childProfileId: 14, revision: 1, packageToken: 't', status: 'Review', confirmedAt: null, lastErrorCode: null,
    components: { vocabulary: false, quiz: false, listening: false, images: false, narration: false }, componentStatus: { check: 'Completed' }, vocabularyCount: 0, quizCount: 0, listeningCount: 0,
    check: { passed: true, backendPassed: true, errors: [], safetyScore: 90, safetyStatus: 'Warning', grayZoneStatus: 'Passed', requiresParentAcknowledgement: true,
      warnings: [{ source: 'ContentSafety', code: 'CONTENT_SAFETY_LOW_RISK', reason: 'x', evidence: [], occurredAtUtc: '' }] }, ...extra });
  const openMedia = async (list: unknown[]) => {
    rows = [{ id: 5, child: 14, version: 50 }];
    env.packageList = list;
    await open(5);
    env.edit!('pk-media');
    await settle();
    expect(env.packages!.view).toBe('media');
  };

  it('gói có cảnh báo mức thấp: từ bước tranh và giọng đọc bấm sang bước chốt và giao', async () => {
    await openMedia([pack()]);
    const button = host.button('Bước tiếp theo')!;
    expect(button.disabled).toBe(false);
    button.onClick();
    await settle();
    expect(env.packages!.view).toBe('send');
    expect(host.button('Bước tiếp theo')).toBeUndefined();
  });

  it('một bé bị chặn, bé kia chỉ có cảnh báo: vẫn đi được từ bước học liệu tới bước chốt', async () => {
    const blocked = pack({ packageId: 2, childProfileId: 15, status: 'Blocked', check: { ...pack().check, passed: false, errors: ['CONTENT_SAFETY_NOT_PASSED'], safetyStatus: 'Blocked' } });
    rows = [{ id: 5, child: 14, version: 50 }];
    env.packageList = [pack(), blocked];
    await open(5);
    expect(env.packages!.view).toBe('make');
    for (const view of ['media', 'send']) {
      const button = host.button('Bước tiếp theo')!;
      expect(button.disabled).toBe(false);
      button.onClick();
      await settle();
      expect(env.packages!.view).toBe(view);
    }
  });

  it('gói bị chặn: chưa cho sang bước chốt', async () => {
    await openMedia([pack({ status: 'Blocked', check: { ...pack().check, passed: false, errors: ['CONTENT_SAFETY_NOT_PASSED'], safetyStatus: 'Blocked' } })]);
    expect(host.button('Bước tiếp theo')!.disabled).toBe(true);
  });
});

import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHost } from '@/tests/unit/helpers/hookHost';
import type { SaveVersionInput } from '@/app/types/creator';
import type { LeaveGuard } from '@/app/features/staff/leaveGuard';

const env = vi.hoisted(() => ({
  guard: null as null | (() => Promise<boolean> | boolean),
  confirm: vi.fn(),
  fields: null as null | { form: SaveVersionInput; onChange: (patch: Partial<SaveVersionInput>) => void },
}));
const api = vi.hoisted(() => ({ get: vi.fn(), version: vi.fn(), versions: vi.fn(), learningPackage: vi.fn() }));

vi.mock('react', async (original) => ({
  ...await original<typeof import('react')>(),
  ...(await import('@/tests/unit/helpers/hookHost')).hooks,
  // Context duy nhất cần ở đây là chỗ đăng ký câu hỏi trước khi rời trang.
  useContext: () => (guard: LeaveGuard | null) => { env.guard = guard; },
}));
vi.mock('@/app/lib/confirm', () => ({ confirmDialog: env.confirm }));
vi.mock('@/app/lib/motion', () => ({ useRiseIn: () => ({ current: null }) }));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('@/app/services/creatorService', () => ({ creatorService: api, newOperationId: () => 'op' }));
vi.mock('@/app/services/paymentService', () => ({ notifyCreatorQuotaChanged: vi.fn() }));
vi.mock('@/app/services/childProfileService', () => ({ childProfileService: { getContentCategoriesCached: async () => [] } }));
vi.mock('@/app/components/Dialog', () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock('@/app/features/studio/BriefForm', () => ({ GenrePicker: () => null }));
vi.mock('@/app/features/staff/CreatorGeneration', () => ({ default: () => null }));
vi.mock('@/app/features/story-workflow/StepRail', async (original) => ({
  ...await original<typeof import('@/app/features/story-workflow/StepRail')>(),
  StepRail: () => null, StepReview: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@/app/features/review/StoryHistory', () => ({ default: () => null }));
vi.mock('@/app/features/authoring/AssistancePanel', () => ({ default: () => null }));
vi.mock('@/app/features/authoring/StoryFields', () => ({ default: (props: NonNullable<typeof env.fields>) => { env.fields = props; return null; } }));
vi.mock('@/app/features/staff/CreatorImport', () => ({ default: () => null }));
vi.mock('@/app/features/staff/CreatorContentCheck', () => ({ default: () => null, CreatorManualConfirmSection: () => null }));
vi.mock('@/app/features/staff/CreatorManualMedia', () => ({ default: () => null }));
vi.mock('@/app/features/staff/CreatorPublication', () => ({ default: () => null }));

import CreatorEditor from '@/app/features/staff/CreatorEditor';
import CreatorManualLearningPanel from '@/app/features/staff/CreatorManualLearningPanel';
import { CreatorCreateManual } from '@/app/features/staff/CreatorStories';
import { remountsView } from '@/app/features/staff/leaveGuard';

const ok = <T,>(data: T) => ({ ok: true, status: 200, message: '', data });
const offline = { ok: false, status: 0, message: 'Không kết nối được máy chủ. Nội dung đang sửa vẫn còn; bấm thử lại.', data: null };
const draft = { storyId: 94, title: 'Đàn kiến', status: 'Draft', ageBand: '9-10', age: 9, readingLevel: 3, outputMode: 'learning', selectedVersionId: 112, lastVersionNo: 1, revisionToken: 'r', createdAt: '2026-12-05T11:28:00Z' };
const version = { versionId: 112, versionNo: 1, title: 'Đàn kiến', content: 'Con suối chắn đường về tổ.', sourceDeclaration: 'Tự viết', rightsDeclaration: 'Có', origin: 'Write', createdAt: '2026-12-05T11:28:00Z' };

let host: ReturnType<typeof createHost>;
const events = new Map<string, (e: { preventDefault: () => void }) => void>();
/** Trình duyệt có hỏi trước khi tải lại / đóng tab không. */
const asksOnUnload = () => { const preventDefault = vi.fn(); events.get('beforeunload')?.({ preventDefault }); return preventDefault.mock.calls.length > 0; };

beforeEach(() => {
  env.guard = null; env.fields = null; env.confirm.mockReset(); events.clear();
  api.get.mockReset().mockResolvedValue(ok(draft));
  api.version.mockReset().mockResolvedValue(ok(version));
  api.versions.mockReset().mockResolvedValue(ok([version]));
  api.learningPackage.mockReset().mockResolvedValue(offline);
  vi.stubGlobal('window', {
    addEventListener: (name: string, fn: (e: { preventDefault: () => void }) => void) => events.set(name, fn),
    removeEventListener: (name: string) => events.delete(name),
  });
});
afterEach(() => { host?.unmount(); vi.unstubAllGlobals(); });

describe('Trình soạn Tự viết: tải lỗi', () => {
  const open = async () => { host = createHost(() => <CreatorEditor storyId={94} onBack={() => {}} />); await host.settle(); await host.settle(); };

  it('không tải được nội dung: không mở ô soạn trống, thử lại thì đủ nội dung', async () => {
    api.version.mockResolvedValueOnce(offline);
    await open();
    expect(env.fields).toBeNull();
    expect(host.text()).toContain('Không kết nối được máy chủ. Hãy kiểm tra mạng rồi bấm Thử lại.');
    expect(host.text()).not.toContain('Nội dung đang sửa vẫn còn');

    host.button('Thử lại')!.onClick();
    await host.settle(); await host.settle();
    expect(env.fields?.form.content).toBe(version.content);
  });

  it('không mở được truyện: có nút Thử lại', async () => {
    api.get.mockResolvedValueOnce({ ok: false, status: 500, message: 'Không mở được truyện.', data: null });
    await open();
    expect(host.text()).toContain('Không mở được truyện.');
    host.button('Thử lại')!.onClick();
    await host.settle(); await host.settle();
    expect(env.fields?.form.content).toBe(version.content);
  });

  it('không tải được lịch sử: không ghi là chưa có phiên bản nào', async () => {
    api.versions.mockResolvedValueOnce(offline);
    await open();
    expect(host.text()).not.toContain('Chưa có phiên bản nào');
    host.button('Thử lại')!.onClick();
    await host.settle();
    expect(host.text()).toContain('Bản hiện tại');
  });

  it('không tải được gói học liệu: có nút Thử lại', async () => {
    const noop = () => {};
    host = createHost(() => <CreatorManualLearningPanel draft={draft as never} disabled={false} missing={[]} safetyPassed onReadyChange={noop} onWorkingChange={noop} onConfirmed={noop} />);
    await host.settle();
    expect(host.text()).toContain('Hãy kiểm tra mạng rồi bấm Thử lại.');
    host.button('Thử lại')!.onClick();
    await host.settle();
    expect(api.learningPackage).toHaveBeenCalledTimes(2);
  });
});

describe('Tự viết: hỏi trước khi bỏ chữ chưa lưu', () => {
  it('trình soạn chỉ hỏi khi có thay đổi chưa lưu', async () => {
    host = createHost(() => <CreatorEditor storyId={94} onBack={() => {}} />);
    await host.settle(); await host.settle();
    expect(env.guard).toBeNull();
    expect(asksOnUnload()).toBe(false);

    env.fields!.onChange({ content: 'Viết thêm' });
    host.render();
    expect(asksOnUnload()).toBe(true);
    env.confirm.mockResolvedValueOnce(false);
    expect(await env.guard!()).toBe(false);
    expect(asksOnUnload()).toBe(true);
    // Đã đồng ý bỏ thì trình duyệt không hỏi thêm lần nữa.
    env.confirm.mockResolvedValueOnce(true);
    expect(await env.guard!()).toBe(true);
    expect(asksOnUnload()).toBe(false);

    env.fields!.onChange({ content: version.content });
    host.render();
    expect(env.guard).toBeNull();
  });

  it('form tạo nháp hỏi khi đã nhập tên', async () => {
    let titleInput: { onChange: (e: { target: { value: string } }) => void } | undefined;
    const pick = (node: ReactNode): void => {
      if (Array.isArray(node)) return node.forEach(pick);
      if (!node || typeof node !== 'object' || !('props' in node)) return;
      const el = node as { type: unknown; props: Record<string, unknown> & { children?: ReactNode } };
      if (el.type === 'input' && el.props.autoFocus) titleInput = el.props as unknown as typeof titleInput;
      pick(el.props.children);
    };
    const Probe = () => { const tree = CreatorCreateManual({ go: () => {}, target: null }); pick(tree); return tree; };
    host = createHost(() => <Probe />);
    await host.settle();
    expect(env.guard).toBeNull();
    titleInput!.onChange({ target: { value: 'Rùa con' } });
    host.render();
    env.confirm.mockResolvedValueOnce(false);
    expect(await env.guard!()).toBe(false);
  });

  it('mở truyện khác ở cùng trang cũng là rời phần đang soạn', () => {
    const now = { pageId: 'create-manual', target: 94, reuseFrom: null };
    expect(remountsView(now, 'create-manual', null)).toBe(true);
    expect(remountsView(now, 'library', 94)).toBe(true);
    expect(remountsView(now, 'create-manual', 94)).toBe(false);
    expect(remountsView({ ...now, target: null, reuseFrom: 5 }, 'create-manual', null)).toBe(true);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { createHost } from '@/tests/unit/helpers/hookHost';
import type { ModerationFindingDto } from '@/app/types/backendContracts';

const api = vi.hoisted(() => ({ findings: vi.fn(), options: vi.fn(), regenerate: vi.fn(), pack: vi.fn(), list: vi.fn(), compare: vi.fn() }));
vi.mock('react', async (original) => {
  const { hooks } = await import('@/tests/unit/helpers/hookHost');
  return { ...await original<typeof import('react')>(), ...hooks, useLayoutEffect: hooks.useEffect };
});
vi.mock('react-dom', async (original) => ({ ...await original<typeof import('react-dom')>(), createPortal: (node: ReactNode) => node }));
vi.mock('@/app/lib/toast', () => ({ showToast: vi.fn() }));
vi.mock('@/app/services/creatorPublicationService', () => ({ creatorPublicationService: { findings: api.findings, findingImageOptions: api.options, regenerateFindingImage: api.regenerate } }));
vi.mock('@/app/services/aiStoryCreationService', () => ({ aiStoryCreationService: { getMediaPackage: api.pack } }));
vi.mock('@/app/services/storyHistoryService', () => ({ storyHistoryService: { list: api.list, compare: api.compare } }));
vi.mock('@/app/features/staff/FindingAiFix', () => ({ default: () => null, hasAiFixDraft: () => true, supportsAiFix: () => false }));
vi.mock('@/app/features/staff/VersionComparison', () => ({ default: () => <p>Nội dung so sánh</p>, comparisonTitle: () => 'Bản 2 so với bản 1' }));
import { CreatorFindingsDialog } from '@/app/features/staff/CreatorFindingsPanel';

const COMPARE = 'Xem thay đổi so với bản bị yêu cầu sửa';
const BACK = 'Quay lại các mục cần sửa';
const PICK = 'Tạo lại ảnh theo ghi chú';
const CLOSE_PICK = 'Đóng phần chọn ảnh';
const finding = (over: Partial<ModerationFindingDto>): ModerationFindingDto => ({
  storyVersionId: 10, id: 1, partType: 'cover', partId: null, sceneIndex: null, quote: null, snapshot: null, note: 'Sửa', creatorResponse: null,
  creatorResponseText: null, respondedAt: null, verdict: null, verdictAt: null, previousFindingId: null, ...over,
});

let keys: ((e: unknown) => void)[] = [];
let host: ReturnType<typeof createHost>;
const onClose = vi.fn();
const dialogs = () => host.nodes().filter(n => n.props.role === 'dialog');
const list = () => host.nodes().find(n => n.props.className === 'st-findings-page')!;
const press = async (name: string) => { host.button(name)!.onClick(); await host.settle(); };
const escape = async () => {
  dialogs().forEach(d => { (d.props.ref as { current: unknown }).current ??= {}; }); // host không gắn ref như trình duyệt
  const e = { key: 'Escape', defaultPrevented: false, preventDefault() { e.defaultPrevented = true; } };
  keys.forEach(fn => fn(e)); await host.settle();
};
const open = async () => { host = createHost(() => <CreatorFindingsDialog storyId={44} onClose={onClose} />); await host.settle(); await host.settle(); };

beforeEach(() => {
  keys = [];
  onClose.mockReset();
  vi.stubGlobal('document', {
    body: {}, querySelector: () => null, querySelectorAll: () => dialogs().map(d => (d.props.ref as { current: unknown }).current),
    addEventListener: (_: string, fn: (e: unknown) => void) => { keys.push(fn); },
    removeEventListener: (_: string, fn: (e: unknown) => void) => { keys = keys.filter(k => k !== fn); },
  });
  api.findings.mockResolvedValue({ success: true, data: [finding({})] });
  api.list.mockResolvedValue({ success: true, data: [{ id: 11, isCurrent: true }, { id: 10, isCurrent: false }] });
  api.compare.mockResolvedValue({ success: true, data: {} });
});
afterEach(() => { host.unmount(); vi.unstubAllGlobals(); });

describe('So sánh ngay trong hộp Các mục cần sửa', () => {
  it('đổi nội dung trong cùng một hộp rồi quay lại, lời đã gõ vẫn còn', async () => {
    await open();
    await press('Giải trình');
    (host.nodes().find(n => n.type === 'textarea')!.props.onChange as (e: unknown) => void)({ target: { value: 'Giữ bìa' } });
    host.render();
    await press(COMPARE);
    expect(dialogs()).toHaveLength(1);
    expect(dialogs()[0].props['aria-label']).toBe('Bản 2 so với bản 1');
    expect(host.text()).toContain('Nội dung so sánh');
    expect(list().props.hidden).toBe(true);
    expect(host.nodes().some(n => String(n.props.className).includes('vh-dlg'))).toBe(true);
    await press(BACK);
    expect(host.text()).not.toContain('Nội dung so sánh');
    expect(dialogs()[0].props['aria-label']).toBe('Các mục cần sửa');
    expect(list().props.hidden).toBe(false);
    expect(host.nodes().find(n => n.type === 'textarea')!.props.value).toBe('Giữ bìa');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Escape hoặc bấm nền khi đang so sánh thì quay lại; nút X thì đóng hẳn', async () => {
    await open();
    await press(COMPARE);
    await escape();
    expect(host.button(BACK)).toBeUndefined();
    expect(onClose).not.toHaveBeenCalled();
    await press(COMPARE);
    (dialogs()[0].props.onClick as (e: unknown) => void)({ target: 1, currentTarget: 1 });
    await host.settle();
    expect(host.button(BACK)).toBeUndefined();
    expect(onClose).not.toHaveBeenCalled();
    await press(COMPARE);
    await press('Đóng');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('Escape ở danh sách vẫn đóng hộp', async () => {
    await open();
    await escape();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('so sánh lỗi thì báo lỗi trong hộp và cho tải lại', async () => {
    api.compare.mockResolvedValueOnce({ success: false, message: 'Mất mạng' });
    await open();
    await press(COMPARE);
    expect(host.text()).toContain('Mất mạng');
    await press('Tải lại');
    expect(host.text()).toContain('Nội dung so sánh');
  });

  it('quay lại khi đang tải thì kết quả về muộn không mở lại phần so sánh', async () => {
    let done!: (v: unknown) => void;
    api.compare.mockReturnValueOnce(new Promise(resolve => { done = resolve; }));
    await open();
    await press(COMPARE);
    await press(BACK);
    done({ success: true, data: {} });
    await host.settle();
    expect(host.text()).not.toContain('Nội dung so sánh');
  });
});

describe('Chọn ảnh tạo lại ngay trong mục', () => {
  const eligible = { eligible: true, blockedReason: null, attemptsUsed: 0, attemptsMax: 2, storyVersionId: 11, packageRevision: 3, confirmed: false,
    items: [{ beatId: 8, beatOrder: 0, visualFocus: 'Cánh đồng', assetId: 21 }] };
  beforeEach(() => {
    api.findings.mockResolvedValue({ success: true, data: [finding({ partType: 'scene_image', sceneIndex: 0 })] });
    api.options.mockResolvedValue({ success: true, data: eligible });
    api.pack.mockResolvedValue({ success: true, data: { storyVersionId: 11, packageRevision: 3, isConfirmed: false, scenes: [
      { sceneId: 1, sceneIndex: 0, illustrations: [{ beatId: 8, assetId: 21, status: 'Ready', url: '/a.png', visualFocus: 'Cánh đồng' }] }] } });
    api.regenerate.mockReset().mockResolvedValue({ success: true, data: null });
  });
  const region = () => host.nodes().find(n => n.props.className === 'st-image-pick');

  it('mở và đóng phần chọn ảnh mà không mở hộp thứ hai', async () => {
    await open();
    await press(PICK);
    expect(dialogs()).toHaveLength(1);
    expect(region()).toBeDefined();
    expect(host.button('Tạo lại ảnh đã chọn')!.disabled).toBe(false);
    await press(CLOSE_PICK);
    expect(region()).toBeUndefined();
    expect(host.button(PICK)!.disabled).toBe(false);
    expect(api.regenerate).not.toHaveBeenCalled();
  });

  it('gửi xong thì phần chọn ảnh tự đóng, hộp vẫn mở', async () => {
    await open();
    await press(PICK);
    await press('Tạo lại ảnh đã chọn');
    expect(api.regenerate).toHaveBeenCalledTimes(1);
    expect(region()).toBeUndefined();
    expect(dialogs()).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Escape trong phần chọn ảnh chỉ đóng phần đó', async () => {
    await open();
    await press(PICK);
    const preventDefault = vi.fn();
    (region()!.props.onKeyDown as (e: unknown) => void)({ key: 'Escape', preventDefault });
    host.render();
    expect(preventDefault).toHaveBeenCalled();
    expect(region()).toBeUndefined();
  });
});

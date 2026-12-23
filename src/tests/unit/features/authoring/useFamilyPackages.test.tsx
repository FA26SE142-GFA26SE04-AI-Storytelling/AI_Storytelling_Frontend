import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ParentPackage } from '@/app/services/parentPackageService';

const api = vi.hoisted(() => ({ list: vi.fn(), preview: vi.fn() }));
const toast = vi.hoisted(() => vi.fn());
vi.mock('@/app/services/parentPackageService', () => ({ parentPackageService: api }));
vi.mock('@/app/lib/toast', () => ({ showToast: toast }));

import { packageContentKey, usePackageList, usePackagePreview } from '@/app/features/authoring/useFamilyPackages';

class TestNode extends EventTarget {
  children: TestNode[] = [];
  constructor(public nodeType: number, public nodeName: string) { super(); }
  get tagName() { return this.nodeName; }
  get ownerDocument() { return testDocument; }
  get namespaceURI() { return 'http://www.w3.org/1999/xhtml'; }
  appendChild(child: TestNode) { this.children.push(child); }
  removeChild(child: TestNode) { this.children.splice(this.children.indexOf(child), 1); }
}
const testDocument = Object.assign(new EventTarget(), {
  visibilityState: 'visible',
  createElement: (tag: string) => new TestNode(1, tag.toUpperCase()),
  createTextNode: () => new TestNode(3, '#text'),
});

const makePkg = (over: Partial<ParentPackage> = {}): ParentPackage => ({
  packageId: 7, storyId: 10, storyVersionId: 5, childProfileId: 1, revision: 1, packageToken: 't1', status: 'Generating',
  components: { vocabulary: true, quiz: false, listening: false, images: true, narration: false }, check: null,
  lastErrorCode: null, confirmedAt: null, componentStatus: { check: 'Completed', media: 'Processing' },
  vocabularyCount: 0, quizCount: 0, listeningCount: 0, mediaRevision: 'a', ...over,
});
const ok = (data: unknown) => ({ success: true, status: 200, message: '', data });
const failed = (status: number) => ({ success: false, status, message: `Lỗi ${status}`, data: null });
const deferred = () => {
  let resolve!: (value: unknown) => void;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};
const tick = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const settle = () => tick(0);
const show = (visibilityState: 'visible' | 'hidden') => act(async () => {
  testDocument.visibilityState = visibilityState;
  testDocument.dispatchEvent(new Event('visibilitychange'));
});

let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', testDocument);
  vi.stubGlobal('HTMLIFrameElement', class {});
  testDocument.visibilityState = 'visible';
  toast.mockReset();
  api.list.mockReset().mockResolvedValue(ok([makePkg()]));
  api.preview.mockReset().mockImplementation(() => Promise.resolve(ok({ title: 'Bản xem trước' })));
  root = createRoot(new TestNode(1, 'DIV') as unknown as Element);
});
afterEach(async () => {
  await act(async () => { root.unmount(); });
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('usePackageList', () => {
  let hook: ReturnType<typeof usePackageList>;
  function Harness({ storyId }: { storyId: number }) {
    const current = usePackageList(storyId);
    const { reload } = current;
    useEffect(() => { hook = current; });
    useEffect(() => { void reload(); }, [reload]);
    return null;
  }
  const mount = (storyId = 10) => act(async () => { root.render(<Harness storyId={storyId} />); });

  it('chờ 3 giây sau khi lượt trước xong và không gửi chồng', async () => {
    await mount();
    expect(api.list).toHaveBeenCalledTimes(1);
    const slow = deferred();
    api.list.mockReturnValueOnce(slow.promise);
    await tick(2_999);
    expect(api.list).toHaveBeenCalledTimes(1);
    await tick(1);
    expect(api.list).toHaveBeenCalledTimes(2);
    await tick(20_000);
    expect(api.list).toHaveBeenCalledTimes(2);
    await act(async () => { slow.resolve(ok([makePkg()])); });
    await tick(2_999);
    expect(api.list).toHaveBeenCalledTimes(2);
    await tick(1);
    expect(api.list).toHaveBeenCalledTimes(3);
  });

  it('dừng khi không còn gói đang chạy', async () => {
    api.list.mockResolvedValue(ok([makePkg({ status: 'Review', componentStatus: { media: 'Completed' } })]));
    await mount();
    await tick(60_000);
    expect(api.list).toHaveBeenCalledTimes(1);
  });

  it('dừng khi rời màn', async () => {
    await mount();
    await act(async () => { root.render(null); });
    await tick(60_000);
    expect(api.list).toHaveBeenCalledTimes(1);
  });

  it('tab ẩn thì không hỏi, hiện lại thì hỏi ngay một lần', async () => {
    await mount();
    await show('hidden');
    await tick(60_000);
    expect(api.list).toHaveBeenCalledTimes(1);
    await show('visible');
    expect(api.list).toHaveBeenCalledTimes(2);
    await tick(3_000);
    expect(api.list).toHaveBeenCalledTimes(3);
  });

  it('ẩn rồi hiện khi đang tải thì không gửi thêm', async () => {
    await mount();
    const slow = deferred();
    api.list.mockReturnValueOnce(slow.promise);
    await tick(3_000);
    await show('hidden');
    await show('visible');
    expect(api.list).toHaveBeenCalledTimes(2);
    await act(async () => { slow.resolve(ok([makePkg()])); });
    await tick(3_000);
    expect(api.list).toHaveBeenCalledTimes(3);
  });

  it('mở màn khi tab ẩn vẫn tải lần đầu nhưng không lặp', async () => {
    testDocument.visibilityState = 'hidden';
    await mount();
    await tick(60_000);
    expect(api.list).toHaveBeenCalledTimes(1);
    expect(hook.list).toHaveLength(1);
  });

  it('lỗi tạm thời giữ danh sách, thử lại sau 3 rồi 6 giây, không bật toast', async () => {
    await mount();
    api.list.mockResolvedValueOnce(failed(503)).mockResolvedValueOnce(failed(503));
    await tick(3_000);
    expect(hook).toMatchObject({ retrying: true, list: [{ packageId: 7 }] });
    await tick(3_000);
    expect(api.list).toHaveBeenCalledTimes(3);
    await tick(5_999);
    expect(api.list).toHaveBeenCalledTimes(3);
    await tick(1);
    expect(api.list).toHaveBeenCalledTimes(4);
    expect(hook.retrying).toBe(false);
    await tick(3_000);
    expect(api.list).toHaveBeenCalledTimes(5);
    expect(toast).not.toHaveBeenCalled();
  });

  it('lỗi liên tục thì giãn nhịp, tối đa 30 giây', async () => {
    await mount();
    api.list.mockResolvedValue(failed(0));
    await tick(3_000);
    let calls = 2;
    for (const wait of [3_000, 6_000, 12_000, 24_000, 30_000, 30_000]) {
      await tick(wait - 1);
      expect(api.list).toHaveBeenCalledTimes(calls);
      await tick(1);
      expect(api.list).toHaveBeenCalledTimes(++calls);
    }
  });

  it.each([401, 403, 404])('lỗi %i dừng vòng, tải lại được thì chạy tiếp', async (status) => {
    await mount();
    api.list.mockResolvedValueOnce(failed(status));
    await tick(3_000);
    await tick(60_000);
    await show('hidden');
    await show('visible');
    expect(api.list).toHaveBeenCalledTimes(2);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(hook.retrying).toBe(false);
    await act(async () => { await hook.reload(); });
    await tick(3_000);
    expect(api.list).toHaveBeenCalledTimes(4);
  });

  it('tải lần đầu lỗi thì báo và coi như chưa có gói', async () => {
    api.list.mockResolvedValue(failed(500));
    await mount();
    expect(toast).toHaveBeenCalledWith('Lỗi 500', 'err');
    expect(hook.list).toEqual([]);
  });

  it('bỏ kết quả của lượt cũ đến sau', async () => {
    await mount();
    const old = deferred();
    api.list.mockReturnValueOnce(old.promise).mockResolvedValueOnce(ok([makePkg({ packageToken: 'mới' })]));
    await tick(3_000);
    await act(async () => { await hook.reload(); });
    await act(async () => { old.resolve(ok([makePkg({ packageToken: 'cũ' })])); });
    expect(hook.list?.[0].packageToken).toBe('mới');
  });

  it('không gửi lượt định kỳ khi người dùng đang tải lại', async () => {
    await mount();
    await tick(2_000);
    const slow = deferred();
    api.list.mockReturnValueOnce(slow.promise);
    await act(async () => { void hook.reload(); });
    await tick(10_000);
    expect(api.list).toHaveBeenCalledTimes(2);
    await act(async () => { slow.resolve(ok([makePkg()])); });
    await tick(3_000);
    expect(api.list).toHaveBeenCalledTimes(3);
  });

  it('đổi truyện thì bỏ kết quả của truyện cũ', async () => {
    const old = deferred();
    api.list.mockReturnValueOnce(old.promise).mockResolvedValue(ok([makePkg({ packageId: 20, storyId: 11 })]));
    await mount(10);
    await mount(11);
    await act(async () => { old.resolve(ok([makePkg()])); });
    expect(hook.list).toMatchObject([{ packageId: 20 }]);
  });
});

describe('packageContentKey', () => {
  it('bằng nhau khi cùng nội dung, kể cả khác thứ tự khoá', () => {
    expect(packageContentKey(makePkg({ componentStatus: { media: 'Processing', check: 'Completed' } }))).toBe(packageContentKey(makePkg()));
  });
  it.each<Partial<ParentPackage>>([
    { packageId: 8 }, { packageToken: 't2' }, { status: 'Review' }, { componentStatus: { check: 'Completed', media: 'Failed' } },
    { vocabularyCount: 1 }, { quizCount: 1 }, { listeningCount: 1 }, { mediaRevision: 'b' },
  ])('khác khi đổi %o', (change) => {
    expect(packageContentKey(makePkg(change))).not.toBe(packageContentKey(makePkg()));
  });
});

describe('usePackagePreview', () => {
  let hook: ReturnType<typeof usePackagePreview>;
  function Harness({ pkg }: { pkg: ParentPackage }) {
    const current = usePackagePreview(10, pkg);
    useEffect(() => { hook = current; });
    return null;
  }
  const give = (over: Partial<ParentPackage> = {}) => act(async () => { root.render(<Harness pkg={makePkg(over)} />); });

  it('khoá không đổi thì chỉ tải một lần', async () => {
    for (let i = 0; i < 10; i++) { await give(); await tick(3_000); }
    expect(api.preview).toHaveBeenCalledTimes(1);
    expect(hook).toMatchObject({ data: { title: 'Bản xem trước' }, error: '' });
  });

  it('khoá đổi sau hơn 5 giây thì tải ngay', async () => {
    await give();
    await tick(6_000);
    await give({ mediaRevision: 'b' });
    expect(api.preview).toHaveBeenCalledTimes(2);
  });

  it('đổi ba lần trong 5 giây chỉ tải thêm một lần', async () => {
    await give();
    for (const mediaRevision of ['b', 'c', 'd']) { await tick(1_000); await give({ mediaRevision }); }
    await tick(1_999);
    expect(api.preview).toHaveBeenCalledTimes(1);
    await tick(1);
    expect(api.preview).toHaveBeenCalledTimes(2);
    await tick(60_000);
    expect(api.preview).toHaveBeenCalledTimes(2);
  });

  it('khoá đổi khi đang tải thì tải thêm một lần sau khi xong', async () => {
    const slow = deferred();
    api.preview.mockReturnValueOnce(slow.promise);
    await give();
    await give({ status: 'Review' });
    await tick(20_000);
    expect(api.preview).toHaveBeenCalledTimes(1);
    await act(async () => { slow.resolve(ok({ title: 'cũ' })); });
    await settle();
    expect(api.preview).toHaveBeenCalledTimes(2);
    await tick(60_000);
    expect(api.preview).toHaveBeenCalledTimes(2);
    expect(hook.data?.title).toBe('Bản xem trước');
  });

  it('lỗi thì giữ dữ liệu cũ và tự thử lại sau 5 giây', async () => {
    await give();
    await tick(6_000);
    api.preview.mockResolvedValueOnce(failed(503));
    await give({ status: 'Review' });
    expect(hook).toMatchObject({ data: { title: 'Bản xem trước' }, error: 'Lỗi 503' });
    await tick(4_999);
    expect(api.preview).toHaveBeenCalledTimes(2);
    await tick(1);
    expect(api.preview).toHaveBeenCalledTimes(3);
    expect(hook.error).toBe('');
  });

  it('dừng sau 3 lần thử lại, danh sách mới hoặc khoá mới thì thử tiếp', async () => {
    api.preview.mockResolvedValue(failed(503));
    await give();
    await tick(60_000);
    expect(api.preview).toHaveBeenCalledTimes(4);
    await give();
    await tick(60_000);
    expect(api.preview).toHaveBeenCalledTimes(5);
    await give({ mediaRevision: 'b' });
    await tick(60_000);
    expect(api.preview).toHaveBeenCalledTimes(9);
  });

  it('tab ẩn thì chờ hiện lại mới thử lại', async () => {
    api.preview.mockResolvedValueOnce(failed(503));
    await give();
    await show('hidden');
    await tick(60_000);
    expect(api.preview).toHaveBeenCalledTimes(1);
    await show('visible');
    expect(api.preview).toHaveBeenCalledTimes(2);
  });

  it('làm mới bỏ qua giới hạn 5 giây và không chạy chồng', async () => {
    await give();
    const slow = deferred();
    api.preview.mockReturnValueOnce(slow.promise);
    await act(async () => { void hook.refresh(); });
    expect(api.preview).toHaveBeenCalledTimes(2);
    await act(async () => { void hook.refresh(); });
    expect(api.preview).toHaveBeenCalledTimes(2);
    await act(async () => { slow.resolve(ok({ title: 'giữa' })); });
    expect(api.preview).toHaveBeenCalledTimes(3);
  });

  it('rời màn thì dừng', async () => {
    api.preview.mockResolvedValue(failed(503));
    await give();
    await act(async () => { root.render(null); });
    await tick(60_000);
    expect(api.preview).toHaveBeenCalledTimes(1);
  });
});

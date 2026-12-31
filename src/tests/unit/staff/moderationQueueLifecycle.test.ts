import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiResponse } from '@/app/types/auth';
import type { QueueItem, QueueItemDetail } from '@/app/types/staff';

// Node-only hook host: run the actual hook's state/effect lifecycle without a DOM dependency.
const host = vi.hoisted(() => {
  type Slot = { value?: unknown; deps?: readonly unknown[]; cleanup?: () => void };
  const slots: Slot[] = [];
  let cursor = 0;
  let effects: (() => void)[] = [];
  const sameDeps = (a: readonly unknown[] | undefined, b: readonly unknown[]) =>
    !!a && a.length === b.length && b.every((value, index) => Object.is(value, a[index]));
  return {
    queue: vi.fn(),
    claim: vi.fn(),
    /** ?itemId= trên URL giả. */
    linkedId: null as number | null,
    begin() { cursor = 0; effects = []; },
    commit() { effects.forEach(effect => effect()); },
    reset() {
      slots.forEach(slot => slot.cleanup?.());
      slots.length = 0;
      effects = [];
    },
    useState<T>(initial: T) {
      const index = cursor++;
      slots[index] ??= { value: initial };
      return [slots[index].value as T, (next: T | ((current: T) => T)) => {
        slots[index].value = typeof next === 'function'
          ? (next as (current: T) => T)(slots[index].value as T)
          : next;
      }] as const;
    },
    useRef<T>(initial: T) {
      const index = cursor++;
      slots[index] ??= { value: { current: initial } };
      return slots[index].value as { current: T };
    },
    useCallback<T>(callback: T, deps: readonly unknown[]) {
      const index = cursor++;
      if (!sameDeps(slots[index]?.deps, deps)) slots[index] = { value: callback, deps };
      return slots[index].value as T;
    },
    useEffect(effect: () => void | (() => void), deps: readonly unknown[]) {
      const index = cursor++;
      if (!sameDeps(slots[index]?.deps, deps)) effects.push(() => {
        slots[index]?.cleanup?.();
        slots[index] = { deps, cleanup: effect() || undefined };
      });
    },
  };
});

vi.mock('react', () => ({
  useState: host.useState,
  useRef: host.useRef,
  useCallback: host.useCallback,
  useEffect: host.useEffect,
}));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 5 } }) }));
// Host React giả không có context của Next: itemId lấy từ host.linkedId, ghi URL bỏ qua.
vi.mock('@/app/lib/urlQuery', () => ({ useUrlQuery: () => [new URLSearchParams(), () => {}], queryId: () => host.linkedId }));
vi.mock('@/app/services/staffService', () => ({ staffService: { queue: host.queue, claim: host.claim } }));

import {
  buildModerationQueueQuery,
  mergeOpenQueueItems,
  useModerationSectionQueue,
} from '@/app/features/staff/useModerationSectionQueue';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

function renderHook() {
  host.begin();
  // eslint-disable-next-line react-hooks/rules-of-hooks -- the isolated host runs this hook's lifecycle in Node
  const value = useModerationSectionQueue({ itemType: 'PublicStoryReview' });
  host.commit();
  return value;
}

function start() {
  host.queue.mockResolvedValue({
    success: true,
    data: { items: [], totalCount: 0, totalPages: 0, hasNextPage: false },
  });
  renderHook();
  return renderHook();
}

const claimSuccess = { success: true, message: 'OK' } as ApiResponse<QueueItemDetail>;

afterEach(() => {
  host.reset();
  host.linkedId = null;
  vi.clearAllMocks();
});

describe('moderation queue lifecycle', () => {
  it.each(['status', 'priority', 'page', 'reload'] as const)(
    'releases claim state after changing %s while the old claim is pending',
    async change => {
      let q = start();
      const request = deferred<ApiResponse<QueueItemDetail>>();
      host.claim.mockReturnValueOnce(request.promise);
      const pending = q.claimItem(101);
      q = renderHook();
      expect(q.claiming).toBe(true);
      if (change === 'status') q.setStatus('Approved');
      if (change === 'priority') q.setPriority('High');
      if (change === 'page') q.setPageIndex(2);
      if (change === 'reload') q.reload();
      renderHook();
      request.resolve(claimSuccess);
      expect(await pending).toBe(false);
      q = renderHook();
      expect(q.claiming).toBe(false);
      expect(q.actionNote).toBeNull();
      expect(q.status).toBe(change === 'status' ? 'Approved' : 'Pending');
    },
  );

  it('ignores an old completion without unlocking a newer claim', async () => {
    let q = start();
    const old = deferred<ApiResponse<QueueItemDetail>>();
    const newer = deferred<ApiResponse<QueueItemDetail>>();
    host.claim.mockReturnValueOnce(old.promise).mockReturnValueOnce(newer.promise);
    const oldPending = q.claimItem(101);
    q = renderHook();
    q.setPriority('High');
    renderHook();
    q = renderHook();
    const newerPending = q.claimItem(102);
    q = renderHook();
    expect(host.claim).toHaveBeenCalledTimes(2);
    expect(q.claiming).toBe(true);
    old.resolve(claimSuccess);
    expect(await oldPending).toBe(false);
    q = renderHook();
    expect(q.claiming).toBe(true);
    expect(q.status).toBe('Pending');
    newer.resolve(claimSuccess);
    expect(await newerPending).toBe(true);
    q = renderHook();
    expect(q.claiming).toBe(false);
    expect(q.status).toBe('Claimed');
  });

  it('blocks duplicate claims before the next render', async () => {
    const q = start();
    const request = deferred<ApiResponse<QueueItemDetail>>();
    host.claim.mockReturnValue(request.promise);
    const first = q.claimItem(101);
    const duplicate = q.claimItem(101);
    expect(host.claim).toHaveBeenCalledTimes(1);
    request.resolve(claimSuccess);
    expect(await duplicate).toBe(false);
    expect(await first).toBe(true);
  });

  it('clears the overdue filter when leaving working sections and does not restore it implicitly', () => {
    let q = start();
    q.setOnlyOverdue(true);
    renderHook();
    q = renderHook();
    expect(host.queue.mock.calls.at(-1)?.[0]).toMatchObject({ status: 'Pending', onlyOverdue: true });
    q.setStatus('Claimed');
    renderHook();
    q = renderHook();
    expect(q.onlyOverdue).toBe(true);
    q.setStatus('Approved');
    renderHook();
    q = renderHook();
    expect(q.onlyOverdue).toBe(false);
    expect(host.queue.mock.calls.at(-1)?.[0]).not.toHaveProperty('onlyOverdue');
    q.setStatus('Pending');
    renderHook();
    q = renderHook();
    expect(q.onlyOverdue).toBe(false);
    expect(host.queue.mock.calls.at(-1)?.[0]).not.toHaveProperty('onlyOverdue');
  });

  it.each(['Approved', 'Rejected', 'ChangesRequested', 'Escalated', 'Closed'] as const)(
    'never sends a hidden overdue filter for %s', status => {
      expect(buildModerationQueueQuery({
        itemType: 'PublicStoryReview', status, priority: '', onlyOverdue: true, pageIndex: 1, pageSize: 10,
      })).not.toHaveProperty('onlyOverdue');
    },
  );

  it('merges Claimed (mine first) + Pending + Claimed (others) in Open mode', () => {
    const base = {
      itemType: 'PublicStoryReview',
      priority: 'Medium',
      storyId: 1,
      storyTitle: 'Test',
      storyVersionId: 1,
      contentReportId: null,
      readingRoadmapId: null,
      createdByUserId: 10,
      createdByName: 'Author',
      isResubmission: false,
      slaDueAt: null,
      isOverdue: false,
      claimedAt: null,
      claimExpiresAt: null,
      createdAt: '2026-11-10T00:00:00Z',
    };
    const merged = mergeOpenQueueItems(
      [
        { ...base, id: 1, status: 'Claimed', claimedByUserId: 9, claimedByName: 'Other' },
        { ...base, id: 2, status: 'Claimed', claimedByUserId: 5, claimedByName: 'Me' },
      ],
      [{ ...base, id: 3, status: 'Pending', claimedByUserId: null, claimedByName: null }],
      5,
    );
    expect(merged.map(i => i.id)).toEqual([2, 3, 1]);
  });

  it('đưa truyện đang dành riêng cho người khác xuống sau truyện mình nhận được', () => {
    const reservedUntil = new Date(Date.now() + 3_600_000).toISOString();
    const pending = (id: number, reservedForUserId: number | null, until = reservedUntil) =>
      ({ id, status: 'Pending', claimedByUserId: null, reservedForUserId, reservedForName: 'Lan', reservedUntil: until }) as QueueItem;
    const claimed = { id: 9, status: 'Claimed', claimedByUserId: 7 } as QueueItem;
    const expired = new Date(Date.now() - 1000).toISOString();
    const merged = mergeOpenQueueItems([claimed], [pending(1, 5), pending(2, 6), pending(3, null), pending(4, 6, expired)], 5);
    expect(merged.map(i => i.id)).toEqual([1, 3, 4, 2, 9]);
  });

  it('keeps only the Claimed copy when an item moves between the two requests', () => {
    const item = (id: number, status: 'Claimed' | 'Pending') => ({ id, status, claimedByUserId: status === 'Claimed' ? 9 : null }) as QueueItem;
    const merged = mergeOpenQueueItems([item(1, 'Claimed')], [item(1, 'Pending'), item(2, 'Pending')], 5);
    expect(merged.map(i => [i.id, i.status])).toEqual([[2, 'Pending'], [1, 'Claimed']]);
  });

  describe('Open mode loads every page', () => {
    type Query = { status: string; pageIndex: number; pageSize: number; priority?: string };
    const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
    const render = () => { renderHook(); return renderHook(); };
    const calls = (status: string) => host.queue.mock.calls.map(call => call[0] as Query).filter(q => q.status === status);
    /** Backend giả: trả đúng trang theo pageIndex/pageSize. */
    const serve = (counts: { Claimed: number; Pending: number }, failPage?: number) => {
      host.queue.mockImplementation(async (q: Query) => {
        const total = counts[q.status as 'Claimed' | 'Pending'] ?? 0;
        if (failPage && q.status === 'Pending' && q.pageIndex === failPage) return { success: false, message: 'Lỗi trang' };
        const from = (q.pageIndex - 1) * q.pageSize;
        const size = Math.max(0, Math.min(q.pageSize, total - from));
        return {
          success: true,
          data: {
            items: Array.from({ length: size }, (_, i) => ({ id: (q.status === 'Claimed' ? 10_000 : 0) + from + i + 1, status: q.status, claimedByUserId: q.status === 'Claimed' ? 9 : null })),
            totalCount: total, totalPages: Math.ceil(total / q.pageSize), hasNextPage: from + size < total,
          },
        };
      });
    };
    const open = async () => {
      const q = render();
      q.setStatus('Open');
      host.queue.mockClear();
      render();
      await flush();
      return render();
    };

    it('makes every counted item reachable', async () => {
      serve({ Claimed: 5, Pending: 80 });
      let q = await open();
      expect(q).toMatchObject({ totalCount: 85, totalPages: 9, hasNextPage: true });
      expect(q.items).toHaveLength(10);
      q.setPageIndex(9);
      render();
      await flush();
      q = render();
      expect(q.items.map(i => i.id)).toEqual([10_001, 10_002, 10_003, 10_004, 10_005]);
      expect(q.hasNextPage).toBe(false);
    });

    it('requests 100 items per page and keeps the filters on every page', async () => {
      serve({ Claimed: 0, Pending: 230 });
      const q = await open();
      expect(q.totalCount).toBe(230);
      expect(calls('Pending').map(c => [c.pageIndex, c.pageSize])).toEqual([[1, 100], [2, 100], [3, 100]]);
      host.queue.mockClear();
      q.setPriority('High');
      render();
      await flush();
      expect(calls('Pending')).toHaveLength(3);
      expect(calls('Pending').every(c => c.priority === 'High')).toBe(true);
    });

    it('reports an error instead of a partial list when a later page fails', async () => {
      serve({ Claimed: 0, Pending: 230 }, 2);
      const q = await open();
      expect(q.error).toBe('Lỗi trang');
      expect(q.items).toEqual([]);
      expect(q.loading).toBe(false);
    });

    it('stops loading more pages of an outdated run', async () => {
      serve({ Claimed: 0, Pending: 0 });
      const q = render();
      const first = deferred<unknown>();
      q.setStatus('Open');
      host.queue.mockClear();
      host.queue.mockImplementation((query: Query) => query.status === 'Pending' && !query.priority
        ? first.promise
        : Promise.resolve({ success: true, data: { items: [], totalCount: 0, totalPages: 0, hasNextPage: false } }));
      const opened = render();
      opened.setPriority('High');
      render();
      first.resolve({ success: true, data: { items: [{ id: 1, status: 'Pending' }], totalCount: 200, totalPages: 2, hasNextPage: true } });
      await flush();
      expect(render().items).toEqual([]);
      expect(calls('Pending').filter(c => !c.priority).map(c => c.pageIndex)).toEqual([1]);
    });

    it('opens the linked item on its page when the URL changes after mount', async () => {
      serve({ Claimed: 0, Pending: 25 });
      let q = await open();
      expect(q.selectedId).toBeNull();
      host.linkedId = 14;
      // Hook này mặc định lọc Pending; link đưa về bộ lọc mặc định nên giữ Open bằng initialStatus.
      const renderOpen = () => {
        host.begin();
        // eslint-disable-next-line react-hooks/rules-of-hooks -- the isolated host runs this hook's lifecycle in Node
        const value = useModerationSectionQueue({ itemType: 'PublicStoryReview', initialStatus: 'Open' });
        host.commit();
        return value;
      };
      for (let i = 0; i < 4; i++) { renderOpen(); await flush(); }
      q = renderOpen();
      expect(q).toMatchObject({ pageIndex: 2, selectedId: 14, loading: false, actionNote: null });
      expect(q.items.map(i => i.id)).toContain(14);

      // Hồ sơ đã xử lý xong: không chọn gì, báo cho người dùng.
      host.linkedId = 999;
      for (let i = 0; i < 4; i++) { renderOpen(); await flush(); }
      q = renderOpen();
      expect(q.selectedId).toBeNull();
      expect(q.actionNote?.text).toContain('không còn trong danh sách chờ xử lý');
      expect(q.items).toHaveLength(10);
    });

    it('falls back to the last existing page after the list shrinks', async () => {
      serve({ Claimed: 0, Pending: 11 });
      let q = await open();
      q.setPageIndex(2);
      render();
      await flush();
      q = render();
      expect(q.items).toHaveLength(1);
      serve({ Claimed: 0, Pending: 10 });
      q.reload();
      render();
      await flush();
      q = render();
      expect(q.pageIndex).toBe(1);
      expect(q.items).toHaveLength(10);
      expect(q.loading).toBe(false);
    });
  });

  it('includes onlyMyEventSubmissions in queue queries for PublicStoryReview in both Open and single-status modes', () => {
    expect(buildModerationQueueQuery({
      itemType: 'PublicStoryReview', status: 'Pending', priority: '', onlyOverdue: false, onlyMyEventSubmissions: true, pageIndex: 1, pageSize: 10,
    })).toMatchObject({ itemType: 'PublicStoryReview', status: 'Pending', onlyMyEventSubmissions: true });

    expect(buildModerationQueueQuery({
      itemType: 'ContentReport', status: 'Pending', priority: '', onlyOverdue: false, onlyMyEventSubmissions: true, pageIndex: 1, pageSize: 10,
    })).not.toHaveProperty('onlyMyEventSubmissions');

    let q = start();
    q.setOnlyMyEventSubmissions(true);
    renderHook();
    q = renderHook();
    expect(q.onlyMyEventSubmissions).toBe(true);
    expect(host.queue.mock.calls.at(-1)?.[0]).toMatchObject({ status: 'Pending', onlyMyEventSubmissions: true });

    q.setStatus('Open');
    renderHook();
    q = renderHook();
    const lastTwo = host.queue.mock.calls.slice(-2).map(call => call[0]);
    expect(lastTwo[0]).toMatchObject({ status: 'Claimed', onlyMyEventSubmissions: true });
    expect(lastTwo[1]).toMatchObject({ status: 'Pending', onlyMyEventSubmissions: true });
  });

  it('reloads queue when claiming fails with 403 due to revoked event assignment', async () => {
    const q = start();
    const callsBefore = host.queue.mock.calls.length;
    host.claim.mockResolvedValueOnce({ success: false, status: 403, message: 'Chưa được phân công ở tất cả các sự kiện.' });
    const ok = await q.claimItem(505);
    expect(ok).toBe(false);
    renderHook();
    const after = renderHook();
    expect(after.actionNote).toEqual({ ok: false, text: 'Chưa được phân công ở tất cả các sự kiện.' });
    expect(host.queue.mock.calls.length).toBeGreaterThan(callsBefore);
  });
});

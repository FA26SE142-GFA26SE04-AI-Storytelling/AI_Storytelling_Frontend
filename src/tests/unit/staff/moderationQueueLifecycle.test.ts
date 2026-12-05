import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ApiResponse } from '@/app/types/auth';
import type { QueueItemDetail } from '@/app/types/staff';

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
// Host React giả không có context của Next: URL trống, ghi URL bỏ qua.
vi.mock('@/app/lib/urlQuery', () => ({ useUrlQuery: () => [new URLSearchParams(), () => {}], queryId: () => null }));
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

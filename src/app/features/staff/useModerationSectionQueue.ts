'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/app/context/AuthContext';
import { useRealtimeActivity } from '@/app/hooks/useRealtimeActivity';
import { staffService } from '@/app/services/staffService';
import type { QueueItem, QueueItemStatus, QueueItemType, QueueQuery } from '@/app/types/staff';
import type { ModerationQueueStatusFilter } from './moderationConfig';
import { queueReservation } from './moderationQueueDisplay';
import { queryId, useUrlQuery } from '@/app/lib/urlQuery';

export type QueuePriorityFilter = '' | 'High' | 'Medium' | 'Low';

export function buildModerationQueueQuery(opts: {
  itemType: QueueItemType;
  status: QueueItemStatus;
  priority: QueuePriorityFilter;
  onlyOverdue: boolean;
  onlyMyEventSubmissions?: boolean;
  pageIndex: number;
  pageSize: number;
}): QueueQuery {
  return {
    itemType: opts.itemType,
    status: opts.status,
    ...(opts.priority ? { priority: opts.priority } : {}),
    ...(opts.onlyOverdue && (opts.status === 'Pending' || opts.status === 'Claimed')
      ? { onlyOverdue: true } : {}),
    ...(opts.onlyMyEventSubmissions && opts.itemType === 'PublicStoryReview'
      ? { onlyMyEventSubmissions: true } : {}),
    pageIndex: opts.pageIndex,
    pageSize: opts.pageSize,
  };
}

/** Chỉ chọn lại card vừa nhận nếu có mặt trong trang 1 kết quả Claimed từ backend; không quét nhiều trang. */
export function resolvePostClaimSelection(items: readonly Pick<QueueItem, 'id'>[], targetId: number | null): number | null {
  if (targetId == null) return null;
  return items.some(item => item.id === targetId) ? targetId : null;
}

/** Mỗi trang tối đa 100 hồ sơ (giới hạn của backend). */
const OPEN_FETCH_SIZE = 100;
const OPEN_MAX_PAGES = 50;

/** Tải lần lượt mọi trang của một trạng thái; một trang lỗi thì coi như cả lượt lỗi. `isCurrent` sai thì ngừng tải tiếp. */
async function loadAllQueuePages(
  fetchPage: (pageIndex: number) => ReturnType<typeof staffService.queue>,
  isCurrent: () => boolean,
): Promise<{ success: boolean; items: QueueItem[]; message?: string | null }> {
  const items: QueueItem[] = [];
  for (let page = 1; page <= OPEN_MAX_PAGES; page++) {
    const r = await fetchPage(page);
    if (!r.success || !r.data) return { success: false, items: [], message: r.message };
    items.push(...r.data.items);
    if (!r.data.hasNextPage || r.data.items.length === 0 || !isCurrent()) break;
  }
  return { success: true, items };
}

/**
 * Gộp Claimed của tôi, rồi Pending tôi nhận được, rồi mục của người khác (đang dành riêng hoặc đang giữ).
 * Hồ sơ vừa được nhận giữa hai request có mặt ở cả hai danh sách: chỉ giữ bản Claimed.
 */
export function mergeOpenQueueItems(
  claimedItems: readonly QueueItem[],
  pendingItems: readonly QueueItem[],
  currentUserId?: number | null,
): QueueItem[] {
  const mine: QueueItem[] = [];
  const others: QueueItem[] = [];
  const claimedIds = new Set(claimedItems.map(item => item.id));
  for (const item of claimedItems) {
    if (currentUserId != null && item.claimedByUserId === currentUserId) mine.push(item);
    else others.push(item);
  }
  const pending = pendingItems.filter(item => !claimedIds.has(item.id));
  const forOthers = (item: QueueItem) => queueReservation(item, currentUserId)?.mine === false;
  const merged = [...mine, ...pending.filter(item => !forOthers(item)), ...pending.filter(forOthers), ...others];
  // Danh sách dịch chỗ giữa hai lần tải trang thì một hồ sơ có thể lặp lại.
  return [...new Map(merged.map(item => [item.id, item])).values()];
}

export function useModerationSectionQueue({
  itemType,
  initialStatus = 'Pending',
  pageSize = 10,
}: {
  itemType: QueueItemType;
  initialStatus?: ModerationQueueStatusFilter;
  pageSize?: number;
}) {
  const { user } = useAuth();
  const [status, setStatusState] = useState<ModerationQueueStatusFilter>(initialStatus);
  const [priority, setPriorityState] = useState<QueuePriorityFilter>('');
  const [onlyOverdue, setOnlyOverdueState] = useState(false);
  const [onlyMyEventSubmissions, setOnlyMyEventSubmissionsState] = useState(false);
  const [pageIndex, setPageIndex] = useState(1);
  const [items, setItems] = useState<QueueItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionNote, setActionNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimFocusKey, setClaimFocusKey] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [revision, setRevision] = useState(0);

  const scope = useRef(Symbol());
  const activeClaim = useRef<symbol | null>(null);
  // Mục đang mở nằm trên URL (?itemId=…): mở link, bấm thông báo hoặc tải lại thì chọn lại mục đó.
  const [query, setQuery] = useUrlQuery();
  const linkedItemId = queryId(query, 'itemId');
  const seenLinkedItemId = useRef(linkedItemId);
  const pendingSelectId = useRef<number | null>(linkedItemId);
  /** Mục chờ chọn đến từ URL (không phải vừa bấm nhận): không thấy thì báo cho người dùng. */
  const pendingFromLink = useRef(linkedItemId !== null);
  const pendingFocusClaim = useRef(false);
  const silentRefreshRef = useRef(false);

  const silentReload = useCallback(() => {
    silentRefreshRef.current = true;
    setRevision(n => n + 1);
  }, []);

  useRealtimeActivity(['moderation_queue'], event => {
    if (event?.itemType && event.itemType !== itemType) return;
    silentReload();
  });

  // Bấm thông báo: URL đổi sau khi trang đã dựng (hoặc trang đang mở sẵn) nên phải bỏ bộ lọc và tải lại để tìm mục đó.
  useEffect(() => {
    if (linkedItemId === seenLinkedItemId.current) return;
    seenLinkedItemId.current = linkedItemId;
    // Bằng mục đang chọn là do chính trang này ghi URL.
    if (linkedItemId === null || linkedItemId === selectedId) return;
    pendingSelectId.current = linkedItemId;
    pendingFromLink.current = true;
    pendingFocusClaim.current = false;
    silentRefreshRef.current = false;
    setActionNote(null);
    setStatusState(initialStatus);
    setPriorityState('');
    setOnlyOverdueState(false);
    setOnlyMyEventSubmissionsState(false);
    setPageIndex(1);
    setRevision(n => n + 1);
  }, [linkedItemId, selectedId, initialStatus]);

  useEffect(() => {
    const run = Symbol();
    scope.current = run;
    activeClaim.current = null;
    setClaiming(false);
    const controller = new AbortController();
    const isSilent = silentRefreshRef.current;
    silentRefreshRef.current = false;
    if (!isSilent) {
      setItems([]);
      setSelectedId(null);
      setError('');
      setLoading(true);
      setHasNextPage(false);
      setTotalCount(0);
      setTotalPages(0);
    }

    if (status === 'Open') {
      const loadStatus = (openStatus: 'Claimed' | 'Pending') => loadAllQueuePages(
        page => staffService.queue(buildModerationQueueQuery({
          itemType,
          status: openStatus,
          priority,
          onlyOverdue,
          onlyMyEventSubmissions,
          pageIndex: page,
          pageSize: OPEN_FETCH_SIZE,
        }), controller.signal),
        () => scope.current === run,
      );
      void Promise.all([loadStatus('Claimed'), loadStatus('Pending')]).then(([claimed, pending]) => {
        if (scope.current !== run) return;
        setLoading(false);
        const failed = [claimed, pending].find(result => !result.success);
        if (failed) {
          pendingSelectId.current = null;
          pendingFocusClaim.current = false;
          setError(failed.message || 'Không tải được danh sách hồ sơ.');
          return;
        }
        const merged = mergeOpenQueueItems(claimed.items, pending.items, user?.id);
        const computedTotalPages = Math.max(1, Math.ceil(merged.length / pageSize));
        const wantedId = pendingSelectId.current;
        const wantedIndex = wantedId == null ? -1 : merged.findIndex(item => item.id === wantedId);
        if (wantedId != null && wantedIndex < 0 && pendingFromLink.current) {
          setActionNote({ ok: false, text: 'Hồ sơ này không còn trong danh sách chờ xử lý, có thể đã được xử lý xong.' });
        }
        // Có mục cần mở thì tới trang chứa nó. Vừa xử lý xong hồ sơ cuối của trang cuối thì lùi về trang còn tồn tại.
        // Tải ngầm để danh sách không nháy.
        const currentPage = wantedIndex >= 0
          ? Math.floor(wantedIndex / pageSize) + 1
          : Math.min(pageIndex, computedTotalPages);
        if (currentPage !== pageIndex) {
          silentRefreshRef.current = true;
          setPageIndex(currentPage);
        }
        const start = (currentPage - 1) * pageSize;
        const pagedItems = merged.slice(start, start + pageSize);
        setItems(pagedItems);
        setHasNextPage(start + pageSize < merged.length);
        setTotalCount(merged.length);
        setTotalPages(computedTotalPages);
        const selectAfterClaim = resolvePostClaimSelection(pagedItems, pendingSelectId.current);
        pendingSelectId.current = null;
        if (selectAfterClaim != null) {
          setSelectedId(selectAfterClaim);
          if (pendingFocusClaim.current) {
            pendingFocusClaim.current = false;
            setClaimFocusKey(k => k + 1);
          }
        } else {
          pendingFocusClaim.current = false;
        }
      });
    } else {
      const query = buildModerationQueueQuery({
        itemType,
        status,
        priority,
        onlyOverdue,
        onlyMyEventSubmissions,
        pageIndex,
        pageSize,
      });

      void staffService.queue(query, controller.signal).then(r => {
        if (scope.current !== run) return;
        setLoading(false);
        if (!r.success || !r.data) {
          pendingSelectId.current = null;
          pendingFocusClaim.current = false;
          setError(r.message || 'Không tải được danh sách hồ sơ.');
          return;
        }
        const nextItems = r.data.items;
        setItems(nextItems);
        setHasNextPage(r.data.hasNextPage);
        setTotalCount(r.data.totalCount);
        setTotalPages(r.data.totalPages);
        const selectAfterClaim = resolvePostClaimSelection(nextItems, pendingSelectId.current);
        pendingSelectId.current = null;
        if (selectAfterClaim != null) {
          setSelectedId(selectAfterClaim);
          if (pendingFocusClaim.current) {
            pendingFocusClaim.current = false;
            setClaimFocusKey(k => k + 1);
          }
        } else {
          pendingFocusClaim.current = false;
        }
      });
    }

    return () => {
      scope.current = Symbol();
      activeClaim.current = null;
      controller.abort();
    };
  }, [itemType, status, priority, onlyOverdue, onlyMyEventSubmissions, pageIndex, pageSize, revision, user?.id]);

  const setStatus = useCallback((next: ModerationQueueStatusFilter) => {
    pendingSelectId.current = null;
    pendingFocusClaim.current = false;
    setActionNote(null);
    setSelectedId(null);
    setPageIndex(1);
    if (next !== 'Open' && next !== 'Pending' && next !== 'Claimed') setOnlyOverdueState(false);
    setStatusState(next);
  }, []);

  const setPriority = useCallback((next: QueuePriorityFilter) => {
    pendingSelectId.current = null;
    pendingFocusClaim.current = false;
    setSelectedId(null);
    setPageIndex(1);
    setPriorityState(next);
  }, []);

  const setOnlyOverdue = useCallback((next: boolean) => {
    pendingSelectId.current = null;
    pendingFocusClaim.current = false;
    setSelectedId(null);
    setPageIndex(1);
    setOnlyOverdueState(next);
  }, []);

  const setOnlyMyEventSubmissions = useCallback((next: boolean) => {
    pendingSelectId.current = null;
    pendingFocusClaim.current = false;
    setSelectedId(null);
    setPageIndex(1);
    setOnlyMyEventSubmissionsState(next);
  }, []);

  const reload = useCallback(() => {
    pendingSelectId.current = null;
    pendingFocusClaim.current = false;
    setSelectedId(null);
    setRevision(n => n + 1);
  }, []);

  const claimItem = useCallback(async (itemId: number): Promise<boolean> => {
    if (activeClaim.current !== null) return false;
    const run = scope.current;
    const claim = Symbol();
    activeClaim.current = claim;
    setClaiming(true);
    setActionNote(null);
    try {
      const r = await staffService.claim(itemId);
      if (scope.current !== run) return false;
      if (!r.success) {
        setActionNote({ ok: false, text: r.message || 'Chưa nhận được mục này.' });
        if (r.status === 403 || r.status === 409) setRevision(n => n + 1);
        return false;
      }
      pendingSelectId.current = itemId;
      pendingFromLink.current = false;
      pendingFocusClaim.current = true;
      setActionNote({ ok: true, text: 'Đã nhận xử lý hồ sơ.' });
      setPriorityState('');
      setOnlyOverdueState(false);
      setPageIndex(1);
      setSelectedId(null);
      if (status === 'Open' || status === 'Claimed') setRevision(n => n + 1);
      else setStatusState('Claimed');
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('moderation-queue-changed'));
      return true;
    } finally {
      // A response from the previous query must not unlock a newer claim.
      if (activeClaim.current === claim) {
        activeClaim.current = null;
        setClaiming(false);
      }
    }
  }, [status]);

  // Ghi sau khi tải xong để lúc đang tải (chưa chọn lại) không xoá mất itemId của link.
  useEffect(() => { if (!loading) setQuery({ itemId: selectedId }); }, [loading, selectedId, setQuery]);

  const selectedItem = items.find(i => i.id === selectedId) ?? null;

  return {
    user,
    status,
    setStatus,
    priority,
    setPriority,
    onlyOverdue,
    setOnlyOverdue,
    onlyMyEventSubmissions,
    setOnlyMyEventSubmissions,
    pageIndex,
    setPageIndex,
    items,
    selectedId,
    setSelectedId,
    selectedItem,
    loading,
    error,
    actionNote,
    setActionNote,
    claiming,
    claimFocusKey,
    hasNextPage,
    totalCount,
    totalPages,
    reload,
    claimItem,
  };
}

'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import Frog from '@/app/components/brand/Frog';
import Select from '@/app/components/Select';
import { useAuth } from '@/app/context/AuthContext';
import { useRealtimeActivity } from '@/app/hooks/useRealtimeActivity';
import { useRiseIn } from '@/app/lib/motion';
import { staffService } from '@/app/services/staffService';
import type { ReviewKind } from '@/app/services/moderationService';
import type { QueueItem, QueueItemStatus, QueueItemType } from '@/app/types/staff';
import { MODERATION_TYPE_LABELS, moderationStatusLabel } from './moderationConfig';
import { QueueItemRow, QueueSummaryCard } from './ModerationQueuePrimitives';
import ReviewPanel from './ReviewPanel';
import { AccessNotice, useAccess, useAccessLookup } from './staffAccess';
import { Notice, Page, useAction } from './ui';
import { queryId, useUrlQuery } from '@/app/lib/urlQuery';

export { QueueItemRow };

export function DetailCard({
  item,
  me,
  myName,
  busy,
  onClaim,
  userRole,
}: {
  item: QueueItem;
  me?: number;
  myName?: string;
  busy: boolean;
  onClaim?: () => void;
  userRole?: string;
}) {
  const cannotClaim =
    userRole === 'Administrator' &&
    (item.itemType === 'ContentReport' || item.itemType === 'StoryRating');
  return (
    <QueueSummaryCard
      item={item}
      me={me}
      myName={myName}
      userRole={userRole}
      busy={busy}
      onClaim={item.status === 'Pending' && !cannotClaim ? onClaim : undefined}
    />
  );
}

const ALL_TYPES: QueueItemType[] = [
  'PublicStoryReview',
  'GrayZoneStory',
  'ContentReport',
  'PublicStoryRemoval',
  'RoadmapTemplateReview',
  'StoryRating',
];

/** Quyền cần để nhận từng loại mục (backend: ModerationQueuePolicy.ClaimPermission). */
const CLAIM_PERMISSION: Partial<Record<QueueItemType, string>> = {
  PublicStoryReview: 'review.public_story',
  GrayZoneStory: 'review.gray_zone',
  ContentReport: 'moderation.report.review',
  PublicStoryRemoval: 'review.creator_publication',
  RoadmapTemplateReview: 'review.roadmap',
  StoryRating: 'moderation.rating.moderate',
};

const ALL_STATUSES: QueueItemStatus[] = [
  'Pending',
  'Claimed',
  'Escalated',
  'Approved',
  'ChangesRequested',
  'Rejected',
  'Cleared',
  'Blocked',
  'Dismissed',
  'Archived',
  'Withdrawn',
  'Removed',
  'Closed',
];

export default function ConnectedModerationQueue({
  allowedTypes,
  title = 'Hàng đợi kiểm duyệt',
}: {
  allowedTypes?: QueueItemType[];
  title?: string;
}) {
  const { user } = useAuth();
  const queueAccess = useAccess('moderation.queue.process');
  const lookup = useAccessLookup();
  const mayClaim = (type: string) =>
    !(user?.role === 'Administrator' && (type === 'ContentReport' || type === 'StoryRating'))
    && lookup(CLAIM_PERMISSION[type as QueueItemType] ?? 'moderation.queue.process').state !== 'Hidden';
  const visibleTypes = (allowedTypes && allowedTypes.length > 0 ? allowedTypes : ALL_TYPES).filter(mayClaim);
  const [status, setStatus] = useState<QueueItemStatus>('Pending');
  const [kind, setKind] = useState<QueueItemType | ''>(allowedTypes?.length ? allowedTypes[0] : '');
  const [onlyMyEventSubmissions, setOnlyMyEventSubmissions] = useState(false);
  const [pageIndex, setPageIndex] = useState(1);
  const [items, setItems] = useState<QueueItem[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [query, setQuery] = useUrlQuery();
  const linkedItem = useRef<number | null>(queryId(query, 'itemId'));
  const [error, setError] = useState('');
  const [accessNotice, setAccessNotice] = useState('');
  const [hasNext, setHasNext] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);

  const reload = useCallback(() => {
    setSelected(null);
    setRevision(n => n + 1);
  }, [setSelected]);
  const silentRefreshRef = useRef(false);
  const silentReload = useCallback(() => {
    silentRefreshRef.current = true;
    setRevision(n => n + 1);
  }, []);
  const { note, busy, run } = useAction(reload);
  const keepAccessNoticeRef = useRef(false);

  useRealtimeActivity(['moderation_queue'], silentReload);

  useEffect(() => {
    if (keepAccessNoticeRef.current) {
      keepAccessNoticeRef.current = false;
      return;
    }
    setAccessNotice('');
  }, [status, kind, onlyMyEventSubmissions, pageIndex, selected]);

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const isSilent = silentRefreshRef.current;
    silentRefreshRef.current = false;
    if (!isSilent) {
      setItems([]);
      setSelected(null);
      setError('');
      setLoading(true);
      setHasNext(false);
      setTotalCount(0);
      setTotalPages(0);
    }
    const effectiveType = kind || (allowedTypes?.length === 1 ? allowedTypes[0] : undefined);
    const applyEventFilter = onlyMyEventSubmissions && (!effectiveType || effectiveType === 'PublicStoryReview');
    void staffService.queue(
      {
        status,
        itemType: effectiveType,
        ...(applyEventFilter ? { onlyMyEventSubmissions: true } : {}),
        pageIndex,
        pageSize: 6,
      },
      controller.signal,
    ).then(r => {
      if (!alive) return;
      setLoading(false);
      if (!r.success || !r.data) {
        setError(r.message);
        return;
      }
      setItems(r.data.items);
      setHasNext(r.data.hasNextPage);
      setTotalCount(r.data.totalCount);
      setTotalPages(r.data.totalPages);
      // Mở từ link / thông báo (?itemId=…): chọn lại mục đó nếu có trong trang vừa tải.
      const wanted = linkedItem.current;
      linkedItem.current = null;
      if (wanted !== null && r.data.items.some(i => i.id === wanted)) setSelected(wanted);
    });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [status, kind, onlyMyEventSubmissions, pageIndex, revision, user?.id, allowedTypes]);

  // Ghi sau khi tải xong để lúc đang tải (chưa chọn lại) không xoá mất itemId của link.
  useEffect(() => { if (!loading) setQuery({ itemId: selected }); }, [loading, selected, setQuery]);

  const listRef = useRiseIn<HTMLDivElement>('.st-item', [items], { delay: 40, distance: 10 });
  const current = items.find(i => i.id === selected);
  const activeType = (kind || current?.itemType || 'PublicStoryReview') as string;
  const canOpen =
    !!current &&
    visibleTypes.includes(current.itemType as QueueItemType) &&
    current.status === 'Claimed' &&
    current.claimedByUserId === user?.id;
  const canClaim = !!current && mayClaim(current.itemType);

  const typeOptions: { value: QueueItemType | ''; label: string }[] = allowedTypes?.length
    ? visibleTypes.map(k => ({ value: k, label: MODERATION_TYPE_LABELS[k] }))
    : [{ value: '', label: 'Tất cả loại mục' }, ...visibleTypes.map(k => ({ value: k, label: MODERATION_TYPE_LABELS[k] }))];

  return (
    <Page fit title={title}>
      <Notice note={note} />
      {accessNotice && <div className="notice err" role="alert">{accessNotice}</div>}
      <AccessNotice access={queueAccess} />
      {error && <div className="notice err" role="alert">{error}</div>}
      <div className="st-filters">
        <Select<QueueItemType | ''>
          ariaLabel="Loại mục"
          value={kind}
          options={typeOptions}
          onChange={v => { setKind(v); setPageIndex(1); }}
        />
        <Select<QueueItemStatus>
          ariaLabel="Trạng thái"
          value={status}
          options={ALL_STATUSES.map(s => ({ value: s, label: moderationStatusLabel(activeType, s) }))}
          onChange={v => { setStatus(v); setPageIndex(1); }}
        />
        <button type="button" className="btn btn-g" aria-label="Tải lại" onClick={() => { setAccessNotice(''); reload(); }}>
          <RefreshCw className="ic" />
        </button>
        {visibleTypes.includes('PublicStoryReview') && (!kind || kind === 'PublicStoryReview') && (
          <button
            type="button"
            className={`chip${onlyMyEventSubmissions ? ' on' : ''}`}
            aria-pressed={onlyMyEventSubmissions}
            onClick={() => { setOnlyMyEventSubmissions(v => !v); setPageIndex(1); }}
          >
            {user?.role === 'Administrator' ? 'Bài dự thi sự kiện' : 'Bài dự thi của sự kiện tôi phụ trách'}
          </button>
        )}
        {visibleTypes.includes('PublicStoryReview') && (
          <button
            type="button"
            className="btn btn-s"
            onClick={() => { setStatus('Pending'); setKind('PublicStoryReview'); setPageIndex(1); reload(); }}
          >
            Truyện nhà sáng tạo chờ duyệt
          </button>
        )}
        <span className="sub" role="status">
          {loading ? 'Đang tải hàng đợi…' : !error ? `${totalCount} mục · Trang ${pageIndex}/${Math.max(1, totalPages)}` : ''}
        </span>
      </div>
      <div className="st-split fill">
        <div className="st-list" ref={listRef}>
          {items.map(i => (
            <QueueItemRow
              key={i.id}
              item={i}
              selected={selected === i.id}
              me={user?.id}
              onSelect={() => setSelected(i.id)}
            />
          ))}
          {!items.length && !error && !loading && <p>Không có mục nào ở trang này.</p>}
          <div className="row" style={{ justifyContent: 'center', gap: 12 }}>
            <button type="button" className="btn btn-g" aria-label="Trang trước" disabled={loading || pageIndex === 1} onClick={() => setPageIndex(p => p - 1)}>
              <ChevronLeft className="ic" />
            </button>
            <span className="sub">Trang {pageIndex}/{Math.max(1, totalPages)}</span>
            <button type="button" className="btn btn-g" aria-label="Trang tiếp" disabled={loading || !hasNext} onClick={() => setPageIndex(p => p + 1)}>
              <ChevronRight className="ic" />
            </button>
          </div>
        </div>
        {current ? (
          current.itemType === 'CommunitySubmission' ? (
            <div className="st-card st-empty">
              <b className="display">Loại mục này không còn được hỗ trợ</b>
            </div>
          ) : canOpen ? (
            <ReviewPanel
              key={`${user?.id}:${current.id}`}
              kind={current.itemType as ReviewKind}
              id={current.id}
              queueItem={current}
              onDecision={reload}
              onAccessRevoked={msg => {
                keepAccessNoticeRef.current = true;
                setAccessNotice(`${msg} Hàng đợi đã được tải lại; bài cần được người có phân công nhận lại.`);
                reload();
              }}
            />
          ) : (
            <DetailCard
              item={current}
              me={user?.id}
              myName={user?.fullName || user?.username}
              busy={busy}
              userRole={user?.role}
              onClaim={canClaim ? () => void run(() => staffService.claim(current.id), 'Đã nhận mục; chọn trạng thái Đang xử lý để tiếp tục.') : undefined}
            />
          )
        ) : (
          <div className="st-card st-empty">
            <Frog size={120} mood="think" />
            <b className="display">Chọn một mục để xem</b>
            <span className="sub">
              {items.length
                ? 'Bấm vào một mục bên trái để xem chi tiết và nhận xử lý.'
                : error
                  ? 'Chưa tải được hàng đợi. Bấm nút tải lại để thử lại.'
                  : 'Hiện chưa có mục nào cần xử lý.'}
            </span>
          </div>
        )}
      </div>
    </Page>
  );
}

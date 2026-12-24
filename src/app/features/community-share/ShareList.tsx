'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { PencilLine, RotateCcw, Trash2, Undo2 } from 'lucide-react';
import Frog from '@/app/components/brand/Frog';
import LoadError from '@/app/components/LoadError';
import Pager from '@/app/components/Pager';
import { moveStoryToTrash, purgeStory } from '@/app/features/trash/trashActions';
import { useRealtimeActivity } from '@/app/hooks/useRealtimeActivity';
import { coverFor } from '@/app/lib/storyView';
import { showToast } from '@/app/lib/toast';
import { parentCommunityService } from '@/app/services/parentCommunityService';
import { storyTrashService } from '@/app/services/storyTrashService';
import type { CommunityShare, ParentSubmitQuota } from '@/app/types/parentCommunity';
import RemovalDialog from './RemovalDialog';
import { withdrawShare } from './shareActions';
import { SHARE_LABEL, SHARE_TONE, shareState, type ShareState } from './shareState';

const PAGE_SIZE = 20;
const OPEN_LABEL: Partial<Record<ShareState, string>> = { draft: 'Tiếp tục', media: 'Tiếp tục', ready: 'Gửi duyệt', pending: 'Xem', changes: 'Sửa', rejected: 'Xem', published: 'Xem', removed: 'Sửa' };
const day = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');

/** Các bản chia sẻ của phụ huynh kèm trạng thái duyệt và thao tác tương ứng. */
export default function ShareList({ onOpen, onPick }: { onOpen: (storyId: number) => void; onPick: () => void }) {
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<CommunityShare[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState('');
  const [quota, setQuota] = useState<ParentSubmitQuota | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [removing, setRemoving] = useState<number | null>(null);

  /** Lần tải mới nhất và trang đang xem: phản hồi về muộn hoặc của trang cũ thì bỏ. */
  const latest = useRef(0);
  const shown = useRef(page);

  const load = useCallback(async () => {
    if (shown.current !== page) return;
    const run = ++latest.current;
    const [list, q] = await Promise.all([parentCommunityService.list(page, PAGE_SIZE), parentCommunityService.quota()]);
    if (run !== latest.current) return;
    const lastPage = Math.max(1, Math.ceil((list.data?.totalCount ?? 0) / PAGE_SIZE));
    // Trang cuối vừa hết truyện: lùi về trang còn dữ liệu.
    if (list.success && page > lastPage) { setPage(lastPage); return; }
    setError(list.success ? '' : list.message);
    if (list.success) { setItems(list.data?.items ?? []); setTotal(list.data?.totalCount ?? 0); }
    if (q.success) setQuota(q.data);
  }, [page]);
  useEffect(() => { shown.current = page; void load(); }, [load, page]);
  useRealtimeActivity(['creator_stories', 'community_library'], () => { void load(); });

  const run = async (share: CommunityShare, action: () => Promise<boolean>) => {
    if (busyId !== null) return;
    setBusyId(share.storyId);
    const done = await action();
    setBusyId(null);
    if (done) await load();
  };
  const restore = async (share: CommunityShare) => {
    const r = await storyTrashService.restore('creator', share.storyId);
    showToast(r.success ? 'Đã khôi phục truyện.' : r.message, r.success ? 'ok' : 'err');
    return r.success;
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  return <>
    <div className="cs-head">
      <p className="sub grow">Truyện chỉ xuất hiện trong thư viện cộng đồng sau khi kiểm duyệt viên duyệt.</p>
      {quota && <span className="pill draft">Còn {quota.remaining} lượt gửi duyệt tháng này</span>}
      <button type="button" className="btn btn-s" onClick={onPick}>Chọn truyện để chia sẻ</button>
    </div>
    {error && <LoadError title="Chưa tải được truyện chia sẻ" message={error} stale={!!items?.length} busy={false} onRetry={() => void load()} />}
    {!items && !error && <p className="sub" role="status">Đang tải truyện chia sẻ…</p>}
    {items?.length === 0 && <div className="empty">
      <Frog size={110} mood="think" />
      <b className="display">Bạn chưa chia sẻ truyện nào</b>
      <span>Mở một truyện đã xong trong Truyện của tôi rồi bấm “Chia sẻ lên cộng đồng”.</span>
    </div>}
    <ul className="cs-list">
      {items?.map((share) => {
        const state = shareState(share);
        const busy = busyId !== null;
        return <li key={share.storyId} className="cs-item">
          <span className="cs-cover" style={{ background: coverFor(share.coverImageUrl) }} aria-hidden="true" />
          <div className="cs-info">
            <b className="cs-title">{share.title || 'Truyện chưa đặt tên'}</b>
            <span className="row st-wrap"><span className={`pill ${SHARE_TONE[state]}`}>{state === 'published' && share.removalPending ? 'Đã đăng, chờ gỡ' : SHARE_LABEL[state]}</span><small className="sub">Tạo ngày {day(share.createdAt)}</small></span>
            {['changes', 'rejected', 'locked'].includes(state) && share.lastDecisionReason && <p className="cs-reason">Lý do: {share.lastDecisionReason}</p>}
          </div>
          <div className="cs-actions">
            {OPEN_LABEL[state] && <button type="button" className="btn btn-p" onClick={() => onOpen(share.storyId)}><PencilLine className="ic" />{OPEN_LABEL[state]}</button>}
            {state === 'pending' && share.openReviewItemId !== null && <button type="button" className="btn btn-s" disabled={busy} onClick={() => void run(share, () => withdrawShare(share.openReviewItemId!))}><Undo2 className="ic" />Rút lại</button>}
            {state === 'published' && !share.removalPending && <button type="button" className="btn btn-s" disabled={busy} onClick={() => setRemoving(share.storyId)}>Xin gỡ</button>}
            {['draft', 'media', 'ready', 'removed', 'locked'].includes(state) && !share.isTrashed && <button type="button" className="btn btn-g" disabled={busy} onClick={() => void run(share, () => moveStoryToTrash('creator', share.storyId, share.title))}><Trash2 className="ic" />Chuyển vào thùng rác</button>}
            {share.isTrashed && <>
              <button type="button" className="btn btn-s" disabled={busy} onClick={() => void run(share, () => restore(share))}><RotateCcw className="ic" />Khôi phục</button>
              {state === 'trashed' && <button type="button" className="btn btn-no" disabled={busy} onClick={() => void run(share, () => purgeStory('creator', share.storyId, share.title))}><Trash2 className="ic" />Xóa ngay</button>}
            </>}
          </div>
        </li>;
      })}
    </ul>
    {totalPages > 1 && <Pager page={page} totalPages={totalPages} hasPrev={page > 1} hasNext={page < totalPages} onPage={setPage} />}
    {removing !== null && <RemovalDialog storyId={removing} onClose={() => setRemoving(null)} onSent={() => { setRemoving(null); void load(); }} />}
  </>;
}

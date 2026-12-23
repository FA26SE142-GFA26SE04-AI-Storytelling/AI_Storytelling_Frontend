'use client';

import { RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import Frog from '@/app/components/brand/Frog';
import LoadError from '@/app/components/LoadError';
import Pager from '@/app/components/Pager';
import { jumpToSection } from '@/app/features/library/LibraryDiscoveryHighlights';
import { archivedReasonLabel } from '@/app/lib/notifications';
import { paginate } from '@/app/lib/paginate';
import { coverFor } from '@/app/lib/storyView';
import type { CreatorTrashedStoryDto } from '@/app/types/backendContracts';
import { formatTrashTime, trashCountdownLabel } from './creatorTrash';
import { violatedPartLabel } from './ModerationStoryOutcomeFields';
import '@/app/styles/features/created/created.css';

const PAGE_SIZE = 12;
const LIST_ID = 'story-trash-list';

export default function CreatorTrashView({
  items,
  loading,
  error,
  busyId,
  purging = false,
  onReload,
  onRestore,
  onPurge,
  onPurgeAll,
  nowMs,
  parent = false,
}: {
  items: CreatorTrashedStoryDto[];
  loading: boolean;
  error: string;
  busyId: number | null;
  /** Truyện `busyId` đang được xóa ngay, không phải khôi phục. */
  purging?: boolean;
  onReload: () => void;
  onRestore: (item: CreatorTrashedStoryDto) => void;
  /** Xóa ngay khỏi thùng rác (không khôi phục được); không truyền thì ẩn nút. */
  onPurge?: (item: CreatorTrashedStoryDto) => void;
  /** Xóa ngay toàn bộ thùng rác; không truyền thì ẩn nút "Xóa tất cả". */
  onPurgeAll?: () => void;
  nowMs?: number;
  parent?: boolean;
}) {
  const [clock, setClock] = useState(Date.now);
  const [page, setPage] = useState(1);
  const paged = paginate(items, page, PAGE_SIZE);
  useEffect(() => {
    if (nowMs !== undefined || items.length === 0) return;
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [nowMs, items.length]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="notice" role="status" data-inline-notice style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span>
          Bạn có thể khôi phục truyện trong <b>15 ngày</b> kể từ lúc chuyển vào thùng rác. {parent ? 'Hết hạn, truyện sẽ rời khỏi thùng rác.' : 'Quá hạn, bản nháp chưa gửi duyệt sẽ bị xoá vĩnh viễn và truyện đã gỡ & khóa sẽ rời khỏi không gian làm việc của bạn.'}
        </span>
        <div className="row st-wrap" style={{ gap: 8 }}>
          {onPurgeAll && items.length > 0 && (
            <button type="button" className="btn btn-no" disabled={loading || busyId !== null} onClick={onPurgeAll}>
              <Trash2 className="ic" />Xóa tất cả
            </button>
          )}
          <button type="button" className="btn btn-g" disabled={loading} onClick={onReload}>
            <RefreshCw className="ic" />Tải lại thùng rác
          </button>
        </div>
      </div>

      {error && <LoadError title="Chưa tải được thùng rác" message={error} stale={items.length > 0} busy={loading} onRetry={onReload} />}

      {loading && items.length === 0 ? (
        <p className="sub" role="status">Đang tải thùng rác…</p>
      ) : items.length === 0 ? !error && (
        <div className="empty">
          <Frog size={110} mood="idle" />
          <b className="display">Thùng rác đang trống</b>
          {!parent && <span>Chỉ chuyển vào thùng rác được bản nháp chưa từng gửi duyệt hoặc truyện đã gỡ &amp; khóa.</span>}
        </div>
      ) : (
        <div id={LIST_ID} tabIndex={-1} className="story-trash-list">
          {paged.items.map((item) => {
            const countdown = trashCountdownLabel(item.restoreDeadlineAt, nowMs ?? clock);
            const isRemoved = item.trashKind === 'RemovedAndLocked';
            const archiveLabel = archivedReasonLabel(item.archivedReason);
            // Còn hạn mà không khôi phục được: lần xóa vĩnh viễn trước đã bắt đầu nhưng chưa xong.
            const purgeUnfinished = !item.canRestore && !countdown.expired;
            const disabled = !item.canRestore || countdown.expired || busyId !== null;
            return (
              <div key={item.storyId} className="story-trash-card">
                <div className="row" style={{ gap: 12, flex: '1 1 280px', alignItems: 'flex-start' }}>
                  <div
                    className="cover"
                    style={{
                      width: 64,
                      height: 84,
                      borderRadius: 10,
                      flex: 'none',
                      background: coverFor(item.coverImageUrl),
                    }}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div className="row st-wrap" style={{ gap: 6, alignItems: 'center' }}>
                      <b>{item.title || 'Truyện chưa đặt tên'}</b>
                      {!parent && <span className={`pill ${isRemoved ? 'flag' : 'draft'}`}>
                        {isRemoved ? 'Đã gỡ & khóa' : 'Bản nháp'}
                      </span>}
                      {purgeUnfinished
                        ? <span className="pill flag"><Trash2 className="ic" />Đang xóa dở, không khôi phục được</span>
                        : <span className={`pill ${countdown.expired ? 'flag' : 'wait'}`} title={`Hạn khôi phục: ${countdown.deadlineLabel}`}>
                          <Trash2 className="ic" />{countdown.label}
                        </span>}
                    </div>
                    <small className="sub">
                      {item.source?.toLowerCase() === 'ai' ? 'Do AI tạo' : 'Thủ công'}
                      {item.lastVersionNo > 0 ? ` · V${item.lastVersionNo}` : ''}
                      {` · Chuyển vào lúc ${formatTrashTime(item.trashedAt)}`}
                      {!purgeUnfinished && ` · Hạn khôi phục: ${countdown.deadlineLabel}`}
                    </small>
                    {purgeUnfinished && onPurge && (
                      <small className="sub">Lần xóa trước chưa hoàn tất. Bấm “Xóa ngay” để xóa nốt.</small>
                    )}
                    {isRemoved && (archiveLabel || (item.violatedParts?.length ?? 0) > 0) && (
                      <div className="row st-wrap" style={{ gap: 4, alignItems: 'center' }}>
                        {archiveLabel && <small className="sub">Nhóm vi phạm: <b>{archiveLabel}</b></small>}
                        {(item.violatedParts ?? []).map((p) => (
                          <span key={p} className="pill flag">{violatedPartLabel(p)}</span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="row st-wrap">
                  <button
                    type="button"
                    className="btn btn-p"
                    disabled={disabled}
                    onClick={() => onRestore(item)}
                  >
                    <RotateCcw className="ic" />
                    {busyId === item.storyId && !purging ? 'Đang khôi phục…' : 'Khôi phục'}
                  </button>
                  {onPurge && (
                    <button type="button" className="btn btn-no" disabled={busyId !== null} onClick={() => onPurge(item)}>
                      <Trash2 className="ic" />{busyId === item.storyId && purging ? 'Đang xóa…' : 'Xóa ngay'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          <Pager page={paged.page} totalPages={paged.totalPages} hasPrev={paged.page > 1} hasNext={paged.page < paged.totalPages}
            onPage={(next) => { setPage(next); jumpToSection(LIST_ID); }} />
        </div>
      )}
    </div>
  );
}

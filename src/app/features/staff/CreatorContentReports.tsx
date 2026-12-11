'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, CircleCheck, Clock3, FolderOpen, Lock, Pencil, RefreshCw } from 'lucide-react';
import Frog from '@/app/components/brand/Frog';
import Pager from '@/app/components/Pager';
import Select from '@/app/components/Select';
import { archivedReasonLabel } from '@/app/lib/notifications';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import type { CreatorContentReportDto } from '@/app/types/backendContracts';
import { REPORT_REASON } from './ContentReportReviewPanel';
import type { CreatorPageProps } from './CreatorStories';
import { rejectionReasonLabel, violatedPartLabel } from './ModerationStoryOutcomeFields';
import { fmt } from './ui';
import '@/app/styles/features/created/created.css';

const PAGE_SIZE = 10;

type Filter = 'all' | 'UnderReview' | 'ChangesRequested' | 'RemovedAndLocked' | 'Dismissed';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'UnderReview', label: 'Đang chờ' },
  { id: 'ChangesRequested', label: 'Cần sửa' },
  { id: 'RemovedAndLocked', label: 'Đã gỡ & khóa' },
  { id: 'Dismissed', label: 'Không vi phạm' },
];

const STATE_VIEW: Record<string, { label: string; tone: string; icon: typeof Clock3; note: string }> = {
  UnderReview: {
    label: 'Đang chờ kiểm duyệt',
    tone: 'wait',
    icon: Clock3,
    note: 'Kiểm duyệt viên đang xem báo cáo. Trong lúc chờ, bạn chưa thể yêu cầu gỡ hay tạo bản sửa cho truyện này.',
  },
  Dismissed: {
    label: 'Không vi phạm',
    tone: 'ok',
    icon: CircleCheck,
    note: 'Báo cáo đã được xem xét và truyện không vi phạm. Bạn không cần làm gì thêm.',
  },
  ChangesRequested: {
    label: 'Cần chỉnh sửa',
    tone: 'wait',
    icon: Pencil,
    note: 'Truyện tạm ngừng công khai. Hãy tạo bản sửa theo góp ý bên dưới rồi gửi duyệt lại.',
  },
  RemovedAndLocked: {
    label: 'Đã gỡ & khóa',
    tone: 'flag',
    icon: Lock,
    note: 'Truyện đã bị gỡ khỏi thư viện công khai và khóa vĩnh viễn. Bạn không thể chỉnh sửa hay gửi duyệt lại truyện này.',
  },
  Closed: {
    label: 'Đã đóng',
    tone: 'draft',
    icon: CircleCheck,
    note: 'Báo cáo đã được đóng.',
  },
};

/** Tab "Báo cáo nội dung" của Creator: theo dõi báo cáo về truyện của mình và làm theo quyết định của Moderator. */
export function CreatorContentReports({ go }: Pick<CreatorPageProps, 'go'>) {
  const [items, setItems] = useState<CreatorContentReportDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [focusId, setFocusId] = useState<number | null>(null);
  const [page, setPage] = useState(1);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    const r = await creatorPublicationService.contentReports(signal);
    if (signal?.aborted) return;
    setLoading(false);
    if (r.success && r.data) {
      setItems(r.data);
      setError('');
    } else {
      setError(r.message || 'Không tải được báo cáo nội dung.');
    }
  }, []);

  useEffect(() => {
    const c = new AbortController();
    void load(c.signal);
    return () => c.abort();
  }, [load]);

  // Mở từ thông báo: ?reportId= làm nổi và cuộn tới báo cáo đó.
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get('reportId'));
    if (Number.isSafeInteger(id) && id > 0) setFocusId(id);
  }, []);
  useEffect(() => {
    if (focusId == null || items.length === 0) return;
    document.getElementById(`creator-report-${focusId}`)?.scrollIntoView({ block: 'center' });
  }, [focusId, items.length, page]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const it of items) map[it.state] = (map[it.state] ?? 0) + 1;
    return map;
  }, [items]);
  const shown = useMemo(() => (filter === 'all' ? items : items.filter((it) => it.state === filter)), [items, filter]);
  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const curPage = Math.min(page, totalPages);
  const paged = shown.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);
  const filterOptions = FILTERS.map((f) => {
    const n = f.id === 'all' ? items.length : counts[f.id] ?? 0;
    return { value: f.id, label: `${f.label}${n > 0 ? ` (${n})` : ''}` };
  });

  // Báo cáo mở từ thông báo nằm ở trang nào thì chuyển tới trang đó.
  useEffect(() => {
    if (focusId == null) return;
    const at = shown.findIndex((it) => it.reportId === focusId);
    if (at >= 0) setPage(Math.floor(at / PAGE_SIZE) + 1);
  }, [focusId, shown]);

  return (
    <div className="pane creator-reports-pane"><div className="lib-scroll created">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p className="sub" style={{ margin: 0 }}>
          Khi truyện của bạn bị báo cáo, kiểm duyệt viên sẽ xem xét và quyết định. Bạn làm theo quyết định đó: <b>cần sửa</b> thì tạo bản sửa và gửi duyệt lại, <b>đã gỡ &amp; khóa</b> thì không thao tác được. Người báo cáo luôn được ẩn danh.
        </p>

        <div className="st-filters creator-reports-bar">
          <Select<Filter> ariaLabel="Lọc theo trạng thái báo cáo" value={filter} options={filterOptions} onChange={(v) => { setFilter(v); setPage(1); }} />
          <button type="button" className="btn btn-g" disabled={loading} onClick={() => void load()}>
            <RefreshCw className="ic" />Tải lại
          </button>
        </div>

        {error && <p className="notice err" role="alert">{error}</p>}

        {loading && items.length === 0 ? (
          <p className="sub" role="status">Đang tải báo cáo…</p>
        ) : shown.length === 0 ? (
          <div className="empty">
            <Frog size={110} mood="idle" />
            <b className="display">{items.length === 0 ? 'Chưa có báo cáo nào' : 'Không có báo cáo ở mục này'}</b>
            {items.length === 0 && <span>Truyện của bạn chưa bị báo cáo lần nào.</span>}
          </div>
        ) : (
          <div className="story-trash-list creator-reports-list">
            {paged.map((it) => {
              const view = STATE_VIEW[it.state] ?? STATE_VIEW.Closed;
              const Icon = view.icon;
              const archiveLabel = archivedReasonLabel(it.archivedReason);
              const canEdit = it.state === 'ChangesRequested' && !it.storyLocked;
              return (
                <div
                  key={it.reportId}
                  id={`creator-report-${it.reportId}`}
                  className="story-trash-card"
                  style={focusId === it.reportId ? { outline: '2px solid var(--accent, currentColor)', outlineOffset: 2 } : undefined}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: '1 1 320px', minWidth: 0 }}>
                    <div className="row st-wrap" style={{ gap: 6, alignItems: 'center' }}>
                      <b className="creator-report-title">{it.storyTitle || `Truyện #${it.storyId}`}</b>
                      <span className={`pill ${view.tone}`}><Icon className="ic" aria-hidden="true" />{view.label}</span>
                    </div>
                    <small className="creator-report-meta">
                      {`Lý do: ${REPORT_REASON[it.reason] ?? it.reason}`}
                      {it.versionNo != null ? ` · Phiên bản V${it.versionNo}` : ''}
                      {` · ${it.isInternalReview ? 'Rà soát nội bộ' : 'Báo cáo từ cộng đồng'}`}
                      {` · Gửi lúc ${fmt(it.reportedAt)}`}
                      {it.decidedAt ? ` · Quyết định lúc ${fmt(it.decidedAt)}` : ''}
                    </small>
                    <p className="creator-report-text">{view.note}</p>
                    {(archiveLabel || it.violatedParts.length > 0) && (
                      <div className="row st-wrap" style={{ gap: 4, alignItems: 'center' }}>
                        {archiveLabel && <small className="creator-report-meta">Nhóm vi phạm: <b>{archiveLabel}</b></small>}
                        {it.violatedParts.map((p) => <span key={p} className="pill flag">{violatedPartLabel(p)}</span>)}
                      </div>
                    )}
                    {(it.rejectionReasons?.length ?? 0) > 0 && (
                      <div className="row st-wrap" style={{ gap: 4, alignItems: 'center' }}>
                        <small className="creator-report-meta">Lý do gỡ:</small>
                        {it.rejectionReasons!.map((code) => <span key={code} className="pill flag">{rejectionReasonLabel(code)}</span>)}
                      </div>
                    )}
                    {it.decisionReason && (
                      <details className="creator-report-note" open={focusId === it.reportId || undefined}>
                        <summary className="btn btn-g btn-s"><ChevronDown className="ic" aria-hidden="true" />Xem ghi chú của kiểm duyệt viên</summary>
                        <p className="mod-pre">{it.decisionReason}</p>
                      </details>
                    )}
                  </div>
                  <div className="row st-wrap">
                    {canEdit ? (
                      <button type="button" className="btn btn-p" onClick={() => go('my-stories', it.storyId)}>
                        <Pencil className="ic" />Mở truyện để sửa
                      </button>
                    ) : it.state !== 'RemovedAndLocked' && (
                      <button type="button" className="btn btn-g" onClick={() => go('my-stories', it.storyId)}>
                        <FolderOpen className="ic" />Xem truyện
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        <Pager page={curPage} totalPages={totalPages} hasPrev={curPage > 1} hasNext={curPage < totalPages} onPage={setPage} />
      </div>
    </div></div>
  );
}

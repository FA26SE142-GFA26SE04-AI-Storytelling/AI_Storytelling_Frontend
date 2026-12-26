'use client';

import { formatDueDate } from './findingSeverity';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleCheck, Clock3, Lock, Pencil, RefreshCw } from 'lucide-react';
import Frog from '@/app/components/brand/Frog';
import Pager from '@/app/components/Pager';
import Select from '@/app/components/Select';
import { useAuth } from '@/app/context/AuthContext';
import { useRiseIn } from '@/app/lib/motion';
import { coverFor } from '@/app/lib/storyView';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import { creatorService } from '@/app/services/creatorService';
import type { CreatorContentReportDto, CreatorPublicationStatus } from '@/app/types/backendContracts';
import type { CreatorDraft } from '@/app/types/creator';
import { REPORT_REASON } from './ContentReportReviewPanel';
import CreatorReportDetailDialog, { type ReportStateView } from './CreatorReportDetailDialog';
import { canReuseStoryIdea, startIdeaReuseFlow } from './creatorIdeaReuse';
import type { CreatorPageProps } from './CreatorStories';
import { fmt } from './ui';
import '@/app/styles/features/library/library.css';
import '@/app/styles/features/created/created.css';

const PAGE_SIZE = 12;

type Filter = 'all' | 'UnderReview' | 'ChangesRequested' | 'RemovedAndLocked' | 'Dismissed';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'UnderReview', label: 'Đang chờ' },
  { id: 'ChangesRequested', label: 'Cần sửa' },
  { id: 'RemovedAndLocked', label: 'Đã gỡ & khóa' },
  { id: 'Dismissed', label: 'Không vi phạm' },
];

const STATE_VIEW: Record<string, ReportStateView> = {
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
  const [openId, setOpenId] = useState<number | null>(null);
  const [stories, setStories] = useState<Map<number, CreatorDraft>>(new Map());
  const [pub, setPub] = useState<CreatorPublicationStatus | null>(null);
  const [reusing, setReusing] = useState(false);
  const { user } = useAuth();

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

  // Bìa, thể loại, độ tuổi lấy từ danh sách truyện của Creator (API báo cáo không có); lỗi thì thẻ dùng bìa mặc định.
  useEffect(() => {
    const need = new Set(items.map((it) => it.storyId));
    if (need.size === 0) return;
    const c = new AbortController();
    void (async () => {
      const found = new Map<number, CreatorDraft>();
      for (let pageIndex = 1; pageIndex <= 20 && found.size < need.size; pageIndex++) {
        const r = await creatorService.list(pageIndex, 100);
        if (c.signal.aborted || !r.ok || !r.data) break;
        for (const s of r.data.items ?? []) if (need.has(s.storyId)) found.set(s.storyId, s);
        if (!r.data.hasNextPage) break;
      }
      if (!c.signal.aborted) setStories(found);
    })();
    return () => c.abort();
  }, [items]);

  // Mở từ thông báo: ?reportId= làm nổi, cuộn tới và mở chi tiết báo cáo đó.
  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get('reportId'));
    if (Number.isSafeInteger(id) && id > 0) { setFocusId(id); setOpenId(id); }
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
  const firstLoading = loading && items.length === 0;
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

  const gridRef = useRiseIn<HTMLDivElement>('.creator-report-card', [filter, curPage, items.length]);
  const opened = openId == null ? null : items.find((it) => it.reportId === openId) ?? null;
  const openedStoryId = opened?.storyId ?? null;

  // Lịch sử duyệt & gỡ và quyền dùng lại ý tưởng của truyện đang mở (giống hộp "Lý do gỡ & khóa").
  useEffect(() => {
    setPub(null);
    if (openedStoryId == null) return;
    const c = new AbortController();
    void creatorPublicationService.status(openedStoryId, c.signal).then((r) => {
      if (!c.signal.aborted && r.success && r.data) setPub(r.data);
    }).catch(() => undefined);
    return () => c.abort();
  }, [openedStoryId]);

  const openedStory = openedStoryId == null ? undefined : stories.get(openedStoryId);
  const canReuse = !!opened && canReuseStoryIdea({
    ...openedStory,
    isLocked: opened.storyLocked || pub?.isLocked,
    moderationOutcome: pub?.moderationOutcome ?? openedStory?.moderationOutcome,
    allowedActions: pub?.allowedActions ?? openedStory?.allowedActions,
  });
  const reuseIdea = async () => {
    if (openedStoryId == null || reusing) return;
    setReusing(true);
    await startIdeaReuseFlow({ storyId: openedStoryId, userId: user?.id, onNavigate: (pageId) => go(pageId) });
    setReusing(false);
  };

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

        {error && !firstLoading && (
          <div className="notice err" role="alert" data-inline-notice>
            {error}{items.length > 0 ? ' Danh sách bên dưới có thể chưa phải mới nhất.' : ''}{' '}
            <button type="button" className="btn btn-g" disabled={loading} onClick={() => void load()}>Thử lại</button>
          </div>
        )}

        {firstLoading ? (
          <p className="sub" role="status">Đang tải báo cáo…</p>
        ) : error && items.length === 0 ? null : shown.length === 0 ? (
          <div className="empty">
            <Frog size={110} mood="idle" />
            <b className="display">{items.length === 0 ? 'Chưa có báo cáo nào' : 'Không có báo cáo ở mục này'}</b>
            {items.length === 0 && <span>Truyện của bạn chưa bị báo cáo lần nào.</span>}
          </div>
        ) : (
          <div ref={gridRef} className="creator-reports-grid">
            {paged.map((it) => {
              const view = reportView(it);
              const Icon = view.icon;
              const name = it.storyTitle || stories.get(it.storyId)?.title || `Truyện #${it.storyId}`;
              return (
                <button
                  key={it.reportId}
                  type="button"
                  id={`creator-report-${it.reportId}`}
                  className={`bk creator-report-card${focusId === it.reportId ? ' on' : ''}`}
                  onClick={() => setOpenId(it.reportId)}
                  aria-label={`Xem chi tiết báo cáo truyện ${name}`}
                >
                  <span className="bk-cover" style={{ background: coverFor(stories.get(it.storyId)?.coverImageUrl) }}>
                    <span className={`pill ${view.tone} bk-badge`} title={view.label}><Icon className="ic" aria-hidden="true" />{view.label}</span>
                    <span className="bk-name display">{name}</span>
                  </span>
                  <span className="creator-report-card-title">{name}</span>
                  <span className="creator-report-card-reason">Lý do: <b>{REPORT_REASON[it.reason] ?? it.reason}</b></span>
                  <span className="creator-report-card-date">{it.decidedAt ? `Quyết định ${fmt(it.decidedAt)}` : `Gửi ${fmt(it.reportedAt)}`}</span>
                  {it.revisionDueAt && <span className="creator-report-card-date">Hạn sửa {formatDueDate(it.revisionDueAt)}</span>}
                  {it.state === 'ChangesRequested' && (it.findingCount ?? 0) > 0 && (
                    <span className="creator-report-card-date">Đã xác nhận {it.answeredFindingCount ?? 0}/{it.findingCount} mục</span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        <Pager page={curPage} totalPages={totalPages} hasPrev={curPage > 1} hasNext={curPage < totalPages} onPage={setPage} />
      </div>
    </div>
    {opened && (
      <CreatorReportDetailDialog
        report={opened}
        story={openedStory}
        pub={pub}
        view={reportView(opened)}
        canReuse={canReuse}
        reusing={reusing}
        onReuseIdea={() => void reuseIdea()}
        onClose={() => setOpenId(null)}
        onOpenStory={() => go('my-stories', opened.storyId)}
      />
    )}
    </div>
  );
}

function reportView(it: CreatorContentReportDto): ReportStateView {
  const view = STATE_VIEW[it.state] ?? STATE_VIEW.Closed;
  if (!it.revisionDueAt || it.state !== 'ChangesRequested') return view;
  if (it.revisionExpiredUnpublished) return { ...view, note: 'Truyện đã bị gỡ vì quá hạn sửa. Hãy chỉnh sửa và gửi duyệt lại.' };
  if (!it.isPublished) return view;
  return { ...view, note: `Truyện vẫn công khai đến khi bạn bắt đầu sửa hoặc đến hạn ${formatDueDate(it.revisionDueAt)}, tùy thời điểm nào đến trước.` };
}

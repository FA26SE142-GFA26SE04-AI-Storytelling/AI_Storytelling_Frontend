'use client';
import '@/app/styles/features/staff/moderator-workspaces.css';
import { useEffect, useRef, useState, type ReactNode, type SetStateAction } from 'react';
import { Archive, ArrowLeft, BookOpen, ChevronLeft, ChevronRight, CircleAlert, Copy, Eye, Globe, RefreshCw, X } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import Select from '@/app/components/Select';
import { useAuth } from '@/app/context/AuthContext';
import { PHASE_LABELS } from '@/app/features/roadmap/roadmapData';
import { coverFor } from '@/app/lib/storyView';
import { moderationService } from '@/app/services/moderationService';
import { roadmapTemplateService } from '@/app/services/roadmapTemplateService';
import type * as B from '@/app/types/backendContracts';
import { LISTENING_TYPE_LABELS } from '@/app/types/aiStory';
import RemovalStoryPreview from './RemovalStoryPreview';
import { useAccess } from './staffAccess';
import { fmt } from './ui';

const AGE_LABELS: Record<string, string> = { '6-8': '6–8 tuổi', '9-10': '9–10 tuổi' };
/** Lộ trình hiện đúng tuổi đích; bộ mẫu cũ chưa có thì dùng nhóm tuổi. */
const roadmapAge = (r: { ageBand: string; targetAge?: number | null }) => r.targetAge != null ? `${r.targetAge} tuổi` : AGE_LABELS[r.ageBand] ?? r.ageBand;

type StoryRow = { storyId: number; title: string | null; ageBand: string; readingLevel: number | null; days: number | null; cover?: string | null; phase?: string | null; focus?: string | null; problem: string | null };

/** Thông tin chung giống popup lộ trình mẫu phụ huynh xem (lĩnh vực, kỹ năng, mục tiêu, tổng ngày gợi ý). */
function RoadmapInfo({ base, full, rows, extra }: {
  base: { ageBand: string; targetAge?: number | null; categories: { displayName: string }[]; readingLevelMin: number; readingLevelMax: number; defaultDaysPerStory: number; description: string | null };
  full: B.RoadmapDetailDto | null; rows: StoryRow[]; extra?: ReactNode;
}) {
  const totalDays = rows.reduce((sum, r) => sum + (r.days ?? base.defaultDaysPerStory), 0);
  return <>
    <div className="st-facts">
      <div><small>Độ tuổi phù hợp</small><b>{roadmapAge(base)}</b></div>
      <div><small>Chủ đề</small><b>{base.categories.map(c => c.displayName).join(', ') || '—'}</b></div>
      <div><small>Mức đọc</small><b>Mức {base.readingLevelMin} – {base.readingLevelMax}</b></div>
      <div><small>Số truyện</small><b>{rows.length}</b></div>
      {full?.domain && <div><small>Lĩnh vực kỹ năng</small><b>{full.domain.name}</b></div>}
      <div><small>Mặc định mỗi truyện</small><b>{base.defaultDaysPerStory} ngày</b></div>
      {rows.length > 0 && <div><small>Tổng thời gian gợi ý</small><b>{totalDays} ngày</b></div>}
      {extra}
    </div>
    {base.description && <div className="st-quote"><small>Mô tả ngắn</small><p>{base.description}</p></div>}
    {full?.outcomeGoal && <div className="st-quote"><small>Mục tiêu sau lộ trình</small><p>{full.outcomeGoal}</p></div>}
    {!!full?.skills?.length && <div className="st-quote"><small>Kỹ năng rèn luyện</small><p>{full.skills.map(s => s.name).join(', ')}</p></div>}
  </>;
}

/** Thẻ lộ trình trong danh sách, cùng kiểu thẻ hồ sơ của tab Duyệt lộ trình. */
function RoadmapCard(c: { tone: string; icon: typeof Archive; kicker: ReactNode; title: string; author?: string | null; status: string; storyCount: number | null; warn?: string | null; busy: boolean; onOpen: () => void }) {
  return (
    <article className={`mod-compact-card mod-compact-card--${c.tone}`}>
      <div className="mod-compact-card-main">
        <span className={`mod-compact-card-icon st-prio ${c.tone}`} aria-hidden="true"><c.icon className="ic" aria-hidden="true" /></span>
        <div className="mod-compact-card-copy">
          <span className="mod-compact-card-kicker">{c.kicker}</span>
          <b className="display mod-compact-card-title">{c.title}</b>
          {c.author && <span className="mod-compact-card-author">{c.author}</span>}
          <span className="mod-compact-card-meta">
            <span className={`mod-card-status mod-card-status--${c.tone}`}><c.icon className="ic" aria-hidden="true" />{c.status}</span>
            {c.storyCount != null && <span className="mod-card-due"><BookOpen className="ic" aria-hidden="true" />{c.storyCount} truyện</span>}
            {c.warn && <span className="mod-card-status mod-card-status--wait"><CircleAlert className="ic" aria-hidden="true" />{c.warn}</span>}
          </span>
        </div>
        <button type="button" className="btn btn-g mod-compact-card-toggle" disabled={c.busy} onClick={c.onOpen}>Xem chi tiết<ChevronRight className="ic" aria-hidden="true" /></button>
      </div>
    </article>
  );
}

/** Truyện thành phần: ảnh bìa, giai đoạn, tương tác trọng tâm, số ngày gợi ý và nút xem trước nội dung. */
function RoadmapStoryRows({ rows, defaultDays, onPreview }: { rows: StoryRow[]; defaultDays: number; onPreview: (row: StoryRow) => void }) {
  return (
    <div className="st-group">
      <b className="st-group-title">Truyện thành phần ({rows.length})</b>
      {rows.length === 0 ? <p className="empty-line">Lộ trình chưa có truyện.</p> : (
        <ol className="rt-stories">
          {rows.map((s, idx) => (
            <li key={s.storyId} className={s.problem ? 'warn' : ''} data-phase={s.phase ?? undefined}>
              <span className="rt-n">{idx + 1}</span>
              <span className="rt-cover" style={{ background: coverFor(s.cover) }} aria-hidden />
              <span className="rt-title">
                <b>{s.title || `Truyện #${s.storyId}`}</b>
                <span className="rt-pills">
                  <span className="pill draft">{AGE_LABELS[s.ageBand] ?? s.ageBand}</span>
                  {s.readingLevel != null && <span className="pill draft">Mức {s.readingLevel}</span>}
                  {s.phase && <span className="pill draft">Giai đoạn: {PHASE_LABELS[s.phase] ?? s.phase}</span>}
                  {s.focus && <span className="pill draft">Tương tác trọng tâm: {LISTENING_TYPE_LABELS[s.focus] ?? s.focus}</span>}
                  <span className="pill draft" title="Số ngày gợi ý để bé đọc xong truyện này">Gợi ý: {s.days ?? defaultDays} ngày{s.days == null ? ' (mặc định)' : ''}</span>
                  {s.problem && <span className="pill flag"><CircleAlert className="ic" />{s.problem}</span>}
                </span>
              </span>
              <span className="rt-actions">
                <button type="button" className="btn btn-s" onClick={() => onPreview(s)}><Eye className="ic" />Xem trước</button>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Tài liệu 08 — Phân khu Đang phát hành (PublishedContentReview?source=RoadmapTemplate) và Lưu trữ (group=Archived). */
export default function RoadmapPublishedView({
  mode,
  onCloneToDraft,
}: {
  mode: 'published' | 'archived';
  onCloneToDraft?: (roadmapId: number) => void;
}) {
  const { user } = useAuth();
  const canAuthor = useAccess('template.roadmap.author').state === 'Allowed';
  const [targetAge, setTargetAge] = useState('');
  const [pages, setPages] = useState({ published: 1, archived: 1 });
  const page = pages[mode];
  const setPage = (next: SetStateAction<number>) => setPages(current => ({
    ...current,
    [mode]: typeof next === 'function' ? next(current[mode]) : next,
  }));
  const [pubList, setPubList] = useState<B.PagedResult<B.PublishedContentItemDto> | null>(null);
  const [pubDetail, setPubDetail] = useState<B.PublishedRoadmapDto | null>(null);
  // Bản chi tiết đầy đủ (bìa, kỹ năng, giai đoạn) lấy thêm từ /RoadmapTemplate/{id}; lỗi thì vẫn hiện bản rút gọn.
  const [pubFull, setPubFull] = useState<B.RoadmapDetailDto | null>(null);
  const [preview, setPreview] = useState<{ storyId: number; title: string } | null>(null);
  const [archList, setArchList] = useState<B.PagedResult<B.RoadmapListItemDto> | null>(null);
  const [archDetail, setArchDetail] = useState<B.RoadmapDetailDto | null>(null);
  const [archivingId, setArchivingId] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [rev, setRev] = useState(0);
  const scope = useRef(Symbol());
  const detailScope = useRef(Symbol());

  useEffect(() => {
    const run = Symbol();
    scope.current = run;
    detailScope.current = Symbol();
    const controller = new AbortController();
    setBusy(false);
    setPubList(null);
    setPubDetail(null);
    setArchList(null);
    setArchDetail(null);
    setNote('');

    if (mode === 'published') {
      void moderationService.published({ source: 'RoadmapTemplate', targetAge: targetAge ? Number(targetAge) : null, pageIndex: page, pageSize: 20 }, controller.signal).then(r => {
        if (scope.current !== run) return;
        setPubList(r.data);
        if (!r.success) setNote(r.message);
      });
    } else {
      void roadmapTemplateService.list('Archived', page, controller.signal).then(r => {
        if (scope.current !== run) return;
        setArchList(r.data);
        if (!r.success) setNote(r.message);
      });
    }

    return () => {
      scope.current = Symbol();
      detailScope.current = Symbol();
      controller.abort();
    };
  }, [mode, targetAge, page, rev, user?.id]);

  const openPublished = async (id: number) => {
    const run = scope.current;
    const detailRun = Symbol();
    detailScope.current = detailRun;
    setBusy(true);
    setPubDetail(null);
    setPubFull(null);
    setNote('');
    const fullRequest = roadmapTemplateService.get(id);
    const r = await moderationService.publishedRoadmap(id);
    if (scope.current !== run || detailScope.current !== detailRun) return;
    setBusy(false);
    if (r.success && r.data) {
      setPubDetail(r.data);
      // Phần bổ sung tới sau thì điền thêm; lỗi thì giữ bản rút gọn.
      void Promise.resolve(fullRequest).then(full => {
        if (scope.current === run && detailScope.current === detailRun && full?.success) setPubFull(full.data);
      }, () => {});
      return;
    }
    if (r.status === 404) {
      setPubDetail(null);
      setNote('Lộ trình này không còn công khai hoặc vừa bị lưu trữ. Danh sách đã được tải lại.');
      setRev(v => v + 1);
      return;
    }
    setNote(r.message);
  };

  const openArchived = async (id: number) => {
    const run = scope.current;
    const detailRun = Symbol();
    detailScope.current = detailRun;
    setBusy(true);
    setArchDetail(null);
    setNote('');
    const r = await roadmapTemplateService.get(id);
    if (scope.current !== run || detailScope.current !== detailRun) return;
    setBusy(false);
    if (r.success && r.data) setArchDetail(r.data);
    else setNote(r.message);
  };

  const cloneRoadmap = async (id: number) => {
    const run = scope.current;
    setBusy(true);
    const r = await roadmapTemplateService.clone(id);
    if (scope.current !== run) return;
    setBusy(false);
    setNote(r.message || (r.success ? 'Đã nhân bản lộ trình thành bản nháp.' : 'Không nhân bản được.'));
    if (r.success && r.data) onCloneToDraft?.(r.data.roadmapId);
  };

  const submitArchive = async () => {
    if (archivingId == null || reason.trim().length < 3 || busy) return;
    const run = scope.current;
    setBusy(true);
    const r = await roadmapTemplateService.archive(archivingId, reason.trim());
    if (scope.current !== run) return;
    setBusy(false);
    setNote(r.message || (r.success ? 'Đã lưu trữ lộ trình.' : 'Chưa lưu trữ được.'));
    if (r.success) {
      setArchivingId(null);
      setReason('');
      setRev(v => v + 1);
    }
  };

  const byPosition = <T extends { position: number }>(list: T[]) => list.slice().sort((a, b) => a.position - b.position);
  const pubRows: StoryRow[] = !pubDetail ? [] : byPosition(pubDetail.stories).map(s => {
    const f = pubFull?.stories.find(x => x.storyId === s.storyId);
    return { storyId: s.storyId, title: s.title ?? f?.title ?? null, ageBand: s.ageBand, readingLevel: f?.readingLevel ?? null, days: s.days, cover: f?.coverImageUrl, phase: f?.phase, focus: f?.focusInteractionType, problem: s.isArchived ? 'Truyện đã lưu trữ/gỡ' : null };
  });
  const archRows: StoryRow[] = !archDetail ? [] : byPosition(archDetail.stories).map(s => ({
    storyId: s.storyId, title: s.title, ageBand: s.ageBand, readingLevel: s.readingLevel, days: s.days, cover: s.coverImageUrl, phase: s.phase, focus: s.focusInteractionType,
    problem: archDetail.retiredStoryIds.includes(s.storyId) || !s.isEligible ? 'Không còn đủ điều kiện / đã rút' : null,
  }));
  const openPreview = (row: StoryRow) => setPreview({ storyId: row.storyId, title: row.title || `Truyện #${row.storyId}` });
  const previewDialog = preview && (
    <Dialog title={`Xem trước: ${preview.title}`} onClose={() => setPreview(null)} wide>
      <RemovalStoryPreview storyId={preview.storyId} />
    </Dialog>
  );

  // Cả Đang phát hành và Lưu trữ dùng khung thẻ của tab Duyệt lộ trình: danh sách thẻ → trang chi tiết có nút Quay lại.
  const published = mode === 'published';
  const total = published ? pubList?.totalCount : archList?.totalCount;
  const loaded = published ? !!pubList : !!archList;
  const nextPage = published ? pubList?.hasNextPage : archList?.hasNextPage;
  const totalPages = (published ? pubList?.totalPages : archList?.totalPages) ?? 1;
  const hasDetail = published ? !!pubDetail : !!archDetail;
  const backToList = () => { detailScope.current = Symbol(); setPubDetail(null); setPubFull(null); setArchDetail(null); setNote(''); };
  return (
    <section className="ws dock mod-ws-single">
      <div className="pane st-page mod-shell mod-shell-cards" role="region" aria-label={published ? 'Lộ trình đang phát hành' : 'Lộ trình đã lưu trữ'}>
        <header className="mod-head">
          <div className="mod-head-text"><h1 className="display">{published ? 'Lộ trình đang phát hành' : 'Lộ trình đã lưu trữ'}</h1></div>
          <div className="mod-head-actions">
            <button type="button" className="btn btn-g" disabled={busy} aria-label="Tải lại danh sách" onClick={() => setRev(v => v + 1)}><RefreshCw className="ic" />Tải lại</button>
          </div>
        </header>
        {note && <div className="notice mod-banner" role="status" data-inline-notice>{note}</div>}
        {hasDetail ? (
          <div className="rt-detail">
            <button type="button" className="btn btn-s mod-detail-back" onClick={backToList}>
              <ArrowLeft className="ic" aria-hidden="true" />Quay lại danh sách
            </button>
            {pubDetail ? (
              <section className="st-card rt-editor">
                <header className="rt-head">
                  <h3 className="display">{pubDetail.name}</h3>
                  <span className="pill ok">Đang công khai</span>
                  {pubDetail.needsUpdate && <span className="pill wait">Cần cập nhật</span>}
                </header>
                {pubDetail.needsUpdate && (
                  <p className="notice warn" role="status" data-inline-notice>
                    Lộ trình có truyện thành phần đã bị lưu trữ hoặc ngừng công khai. Hãy nhân bản để thay thế truyện và gửi duyệt lại.
                  </p>
                )}
                <RoadmapInfo base={pubDetail} full={pubFull} rows={pubRows}
                  extra={<div><small>Phát hành</small><b>{pubDetail.publishedAt ? fmt(pubDetail.publishedAt) : '—'}</b></div>} />
                <RoadmapStoryRows rows={pubRows} defaultDays={pubDetail.defaultDaysPerStory} onPreview={openPreview} />
                {canAuthor && (
                  <div className="row st-wrap">
                    <button type="button" className="btn btn-s" disabled={busy} onClick={() => void cloneRoadmap(pubDetail.roadmapId)}>
                      <Copy className="ic" />Nhân bản để sửa
                    </button>
                    <button type="button" className="btn btn-no" disabled={busy} onClick={() => { setReason(''); setArchivingId(pubDetail.roadmapId); }}>
                      <Archive className="ic" />Lưu trữ
                    </button>
                  </div>
                )}
              </section>
            ) : archDetail && (
              <section className="st-card rt-editor">
                <header className="rt-head">
                  <h3 className="display">{archDetail.name}</h3>
                  <span className="pill draft">Đã lưu trữ</span>
                </header>
                <RoadmapInfo base={archDetail} full={archDetail} rows={archRows} />
                <RoadmapStoryRows rows={archRows} defaultDays={archDetail.defaultDaysPerStory} onPreview={openPreview} />
              </section>
            )}
          </div>
        ) : <>
          <div className="mod-cards-tools">
            <div><b>{published ? 'Đang phát hành' : 'Lưu trữ'}</b><span className="sub" role="status">{loaded ? `${total ?? 0} lộ trình` : note ? 'Lỗi tải dữ liệu' : 'Đang tải…'}</span></div>
            {published && (
              <div className="mod-filter-row">
                <Select<string>
                  ariaLabel="Lọc theo độ tuổi"
                  value={targetAge}
                  options={[{ value: '', label: 'Mọi độ tuổi' }, ...[6, 7, 8, 9, 10].map(age => ({ value: String(age), label: `${age} tuổi` }))]}
                  onChange={v => { setTargetAge(v); setPage(1); }}
                />
              </div>
            )}
          </div>
          <p className="sub mod-section-hint">{published ? 'Lộ trình đang hiển thị trong thư viện của phụ huynh.' : 'Lộ trình đã ngừng hiển thị trong thư viện của phụ huynh.'}</p>
          <div className="mod-cards-scroll">
            {!loaded && !note && <p className="sub">Đang tải danh sách lộ trình…</p>}
            {published && pubList && pubList.items.length === 0 && <p className="empty-line">Chưa có lộ trình đang phát hành.</p>}
            {!published && archList && archList.items.length === 0 && <p className="empty-line">Chưa có lộ trình nào trong kho lưu trữ.</p>}
            {published
              ? pubList?.items.map(item => <RoadmapCard key={item.id} busy={busy}
                tone={item.needsUpdate ? 'wait' : 'done'} icon={Globe} title={item.title}
                kicker={<>Lộ trình mẫu <span aria-hidden="true">·</span> {roadmapAge(item)}{item.publishedAt && <> <span aria-hidden="true">·</span> Phát hành {fmt(item.publishedAt)}</>}</>}
                status="Đang công khai" storyCount={item.storyCount ?? null} warn={item.needsUpdate ? 'Cần cập nhật' : null}
                onOpen={() => void openPublished(item.id)} />)
              : archList?.items.map(item => <RoadmapCard key={item.id} busy={busy}
                tone="lo" icon={Archive} title={item.name} author={item.createdByName ? `Người tạo: ${item.createdByName}` : null}
                kicker={<>Lộ trình mẫu{item.publishedAt && <> <span aria-hidden="true">·</span> Từng phát hành {fmt(item.publishedAt)}</>}</>}
                status="Đã lưu trữ" storyCount={item.storyCount} warn={item.needsUpdate ? 'Có truyện đã rút/ẩn' : null}
                onOpen={() => void openArchived(item.id)} />)}
          </div>
          <div className="mod-pager">
            <button type="button" className="btn btn-g" aria-label="Trang trước" disabled={!loaded || page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft className="ic" /></button>
            <span className="sub">Trang {page}/{Math.max(1, totalPages)}</span>
            <button type="button" className="btn btn-g" aria-label="Trang tiếp" disabled={!nextPage} onClick={() => setPage(p => p + 1)}><ChevronRight className="ic" /></button>
          </div>
        </>}
      </div>

      {previewDialog}

      {archivingId != null && (
        <Dialog title="Lưu trữ lộ trình" onClose={() => { if (!busy) setArchivingId(null); }}>
          <p style={{ margin: 0 }}>Lộ trình sẽ ngừng hiển thị trong thư viện của phụ huynh.</p>
          <label className="field">
            <span className="lbl">Lý do <em className="rt-req">*</em></span>
            <textarea className="inp" rows={3} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} placeholder="Ít nhất 3 ký tự" autoFocus />
          </label>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-g" disabled={busy} onClick={() => setArchivingId(null)}><X className="ic" />Hủy</button>
            <button type="button" className="btn btn-no" disabled={busy || reason.trim().length < 3} onClick={() => void submitArchive()}><Archive className="ic" />Lưu trữ</button>
          </div>
        </Dialog>
      )}
    </section>
  );
}

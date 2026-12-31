'use client';
import { useEffect, useState, type ReactNode } from 'react';
import {
  AlarmClock, Archive, ArrowLeft, ChevronDown, ChevronLeft, ChevronRight, ChevronsUp,
  CircleCheck, CircleX, Clock, Equal, HandHelping, Hourglass, Inbox, PanelLeftClose, PanelLeftOpen, RefreshCw, ShieldAlert, UserCheck,
  type LucideIcon,
} from 'lucide-react';
import Frog from '@/app/components/brand/Frog';
import Select from '@/app/components/Select';
import { useRiseIn } from '@/app/lib/motion';
import { coverFor } from '@/app/lib/storyView';
import type { QueueItem } from '@/app/types/staff';
import {
  claimOwnershipBadge,
  moderationStatusLabel,
  moderationTypeLabel,
  type ModerationQueueStatusFilter,
  type ModerationSectionDef,
} from './moderationConfig';
import {
  formatEventReviewCutoffVn,
  formatEventSubmissionLabel,
  formatSubmittedAt,
  queueDueInfo,
  queueEventSubmissions,
  queueHandlerName,
  queueReservation,
  queueShowsCover,
  queueSourceLabel,
  queueSubmitterLabel,
  queueWorkTitle,
} from './moderationQueueDisplay';
import type { QueuePriorityFilter } from './useModerationSectionQueue';

export const QUEUE_PRIORITY_META: Record<string, { label: string; Icon: typeof Equal; tone: string }> = {
  High: { label: 'Ưu tiên cao', Icon: ChevronsUp, tone: 'hi' },
  Medium: { label: 'Ưu tiên vừa', Icon: Equal, tone: 'mid' },
  Low: { label: 'Ưu tiên thấp', Icon: ChevronDown, tone: 'lo' },
};

type StateMark = { label: string; Icon: LucideIcon; tone: string };

export function queueStateMark(itemType: string, status: string, late: boolean): StateMark {
  if (late) return { label: 'Quá hạn', Icon: AlarmClock, tone: 'late' };
  const label = moderationStatusLabel(itemType, status);
  switch (status) {
    case 'Pending':
      return { label, Icon: Hourglass, tone: 'wait' };
    case 'Claimed':
      return { label, Icon: UserCheck, tone: 'held' };
    case 'Escalated':
      return { label, Icon: ChevronsUp, tone: 'wait' };
    case 'Approved':
    case 'Cleared':
      return { label, Icon: CircleCheck, tone: 'done' };
    case 'ChangesRequested':
    case 'Rejected':
    case 'Blocked':
    case 'Removed':
    case 'Archived':
      return { label, Icon: CircleX, tone: 'stop' };
    default:
      return { label, Icon: Archive, tone: 'lo' };
  }
}

/** Một dòng hồ sơ trong cột danh sách: tiêu đề, nguồn/tác giả theo quyền riêng tư, badge người giữ khi Claimed, SLA. */
export function QueueItemRow({
  item,
  selected,
  me,
  onSelect,
}: {
  item: QueueItem;
  selected: boolean;
  me?: number | null;
  onSelect: () => void;
}) {
  const due = queueDueInfo(item.slaDueAt, item.status);
  const typeLabel = moderationTypeLabel(item.itemType);
  const workTitle = queueWorkTitle(item, typeLabel);
  const authorLine = queueSubmitterLabel(item);
  const sourceLabel = queueSourceLabel(item);
  const eventSubs = queueEventSubmissions(item);
  const eventCutoffs = eventSubs
    .map(ev => {
      const formatted = formatEventReviewCutoffVn(ev.reviewCutoffAt);
      if (!formatted) return null;
      return eventSubs.length > 1 ? `${ev.eventTitle}: ${formatted}` : formatted;
    })
    .filter((v): v is string => !!v);
  const mark = queueStateMark(item.itemType, item.status, !!due?.late);
  const statusLabel = moderationStatusLabel(item.itemType, item.status);
  const ownership = claimOwnershipBadge(item, me);
  const reservation = queueReservation(item, me);
  const dueText = due ? (due.done ? due.text : due.late ? `quá hạn ${due.span}` : `còn ${due.span}`) : 'chưa đặt hạn';

  return (
    <button className={`st-item${selected ? ' on' : ''}`} onClick={onSelect}>
      <span className="st-item-top">
        <b className="st-item-title">{workTitle}</b>
        <span className={`st-prio ${mark.tone}`} title={mark.label} aria-label={mark.label}>
          <mark.Icon className="ic" />
        </span>
      </span>
      {authorLine && <span className="st-item-author">{authorLine}</span>}
      {(sourceLabel || ownership || reservation || item.isResubmission || eventSubs.length > 0) && (
        <span className="mod-row-pills">
          {eventSubs.map(ev => (
            <span
              key={ev.eventId}
              className="pill ok"
              title={formatEventReviewCutoffVn(ev.reviewCutoffAt) ?? undefined}
            >
              {formatEventSubmissionLabel(ev)}
            </span>
          ))}
          {sourceLabel && <span className="pill draft">{sourceLabel}</span>}
          {ownership && <span className={`pill ${ownership.tone}`}>{ownership.label}</span>}
          {item.isResubmission && <span className="pill wait">Gửi lại</span>}
          {reservation && <span className={`pill ${reservation.mine ? 'ok' : 'draft'}`}>{reservation.label}</span>}
        </span>
      )}
      {eventCutoffs.length > 0 && (
        <small className="st-due">
          <Clock className="ic" />
          Hạn duyệt: {eventCutoffs.join(' · ')}
        </small>
      )}
      <small className={`st-due${due?.late ? ' late' : ''}`}>
        <Clock className="ic" />
        {typeLabel} · {statusLabel} · {dueText}
      </small>
    </button>
  );
}

/** Khối tóm tắt chỉ đọc cho Pending / Claimed bởi người khác / kết quả kết thúc. Tuyệt đối không mở package tác nghiệp. */
export function QueueSummaryCard({
  item,
  me,
  myName,
  busy,
  onClaim,
  claimLabel = 'Nhận và xử lý',
  summaryNotice,
  userRole,
}: {
  item: QueueItem;
  me?: number | null;
  myName?: string;
  busy: boolean;
  onClaim?: () => void;
  claimLabel?: string;
  summaryNotice?: string;
  userRole?: string;
}) {
  const pr = QUEUE_PRIORITY_META[item.priority];
  const due = queueDueInfo(item.slaDueAt, item.status);
  const typeLabel = moderationTypeLabel(item.itemType);
  const workTitle = queueWorkTitle(item, typeLabel);
  const authorLine = queueSubmitterLabel(item);
  const sourceLabel = queueSourceLabel(item);
  const eventSubs = queueEventSubmissions(item);
  const statusLabel = moderationStatusLabel(item.itemType, item.status);
  const ownership = claimOwnershipBadge(item, me);
  const mark = queueStateMark(item.itemType, item.status, !!due?.late);
  const reservation = queueReservation(item, me);
  const reservedForOther = reservation?.mine === false;
  const canClaim = item.status === 'Pending' && !!onClaim && !reservedForOther;

  const fallbackExplain = reservedForOther
    ? `Truyện này đang dành cho ${reservation.name}, người đã yêu cầu sửa. Sau ${reservation.until} mà chưa được mở thì bạn nhận được.`
    : item.status === 'Pending'
      ? 'Nhận xử lý để mở toàn bộ nội dung, media và bằng chứng kiểm duyệt của hồ sơ này.'
      : item.status === 'Claimed'
        ? 'Hồ sơ này đang do người khác giữ nên bạn chỉ xem được thông tin tóm tắt.'
        : 'Hồ sơ đã có quyết định. Hiện chưa mở lại được nội dung đã nộp hay lý do quyết định.';

  return (
    <div className="st-card st-detail">
      <div className="st-detail-head">
        <span className="st-detail-ic" aria-hidden><Inbox className="ic" /></span>
        <div className="grow">
          <b className="display st-detail-title">{workTitle}</b>
          {authorLine && <span className="st-item-author">{authorLine}</span>}
          <span className="st-review-meta">
            {sourceLabel ?? typeLabel} · Thời điểm hồ sơ: {formatSubmittedAt(item.createdAt)}
          </span>
        </div>
        <span className={`st-prio ${mark.tone}`} title={mark.label} aria-label={mark.label}>
          <mark.Icon className="ic" />
        </span>
      </div>

      {item.isResubmission && <p className="st-review-meta mod-meta-line">Hồ sơ gửi lại</p>}

      <div className="st-facts">
        <div>
          <small>{sourceLabel ? 'Nguồn' : 'Loại mục'}</small>
          <b>{sourceLabel ?? typeLabel}</b>
        </div>
        <div>
          <small>Thời điểm gửi</small>
          <b>{formatSubmittedAt(item.createdAt)}</b>
        </div>
        <div>
          <small>Trạng thái hồ sơ</small>
          <b>{statusLabel}</b>
          {(ownership ?? reservation) && <small>{(ownership ?? reservation)?.label}</small>}
        </div>
        <div>
          <small>{item.status === 'Claimed' ? 'Người đang giữ' : 'Người từng nhận gần nhất'}</small>
          <b>{queueHandlerName(item, me, myName)}</b>
        </div>
        <div>
          <small>Mức ưu tiên</small>
          <b>{pr?.label ?? item.priority}</b>
        </div>
        <div>
          <small>Hạn SLA</small>
          <b className={due?.late ? 'st-late' : ''}>{due ? due.text : 'Chưa đặt hạn'}</b>
          {due && (
            <small className={due.late ? 'st-late' : ''}>
              {due.done ? 'Hồ sơ đã qua giai đoạn xử lý' : due.late ? `Quá hạn ${due.span}` : `Còn ${due.span}`}
            </small>
          )}
        </div>
      </div>

      {eventSubs.length > 0 && (
        <div className="st-group">
          <b className="st-group-title">Sự kiện liên quan ({eventSubs.length})</b>
          <div className="mod-row-pills">
            {eventSubs.map(ev => {
              const cutoff = formatEventReviewCutoffVn(ev.reviewCutoffAt);
              return (
                <span key={ev.eventId} className="pill ok">
                  {formatEventSubmissionLabel(ev)}
                  {cutoff ? ` · Hạn duyệt: ${cutoff}` : ''}
                </span>
              );
            })}
          </div>
          {userRole === 'Administrator' && (
            <p className="sub">
              Admin có thể xem bài dự thi để điều phối và bổ sung Moderator phụ trách trong phần quản lý sự kiện.
            </p>
          )}
        </div>
      )}

      {canClaim ? (
        <div className="row st-wrap">
          <button type="button" className="btn btn-p st-claim" disabled={busy} onClick={onClaim}>
            <HandHelping className="ic" />
            {busy ? 'Đang nhận…' : claimLabel}
          </button>
        </div>
      ) : (
        <div className="notice" role="status" data-inline-notice>
          <ShieldAlert className="ic" aria-hidden />
          <span>{summaryNotice ?? fallbackExplain}</span>
        </div>
      )}
    </div>
  );
}

const PRIORITY_OPTIONS: { value: QueuePriorityFilter; label: string }[] = [
  { value: '', label: 'Mọi ưu tiên' },
  { value: 'High', label: 'Ưu tiên cao' },
  { value: 'Medium', label: 'Ưu tiên vừa' },
  { value: 'Low', label: 'Ưu tiên thấp' },
];

/** Thẻ hồ sơ: trong danh sách chỉ có phần tóm tắt + nút Xem chi tiết; ở trang chi tiết (`children`) hiện toàn bộ nội dung bên dưới. */
function ModerationCard({ item, me, onOpen, children }: { item: QueueItem; me?: number | null; onOpen?: () => void; children?: ReactNode }) {
  const expanded = !!children;
  const typeLabel = moderationTypeLabel(item.itemType);
  const title = queueWorkTitle(item, typeLabel);
  const author = queueSubmitterLabel(item);
  const due = queueDueInfo(item.slaDueAt, item.status);
  const mark = queueStateMark(item.itemType, item.status, false);
  const reservation = queueReservation(item, me);
  const dueLabel = due
    ? due.done ? `Hạn xử lý: ${due.text}` : due.late ? `Quá hạn ${due.span}` : `Còn ${due.span}`
    : 'Chưa đặt hạn';

  return (
    <article className={`mod-compact-card mod-compact-card--${due?.late ? 'late' : mark.tone}${expanded ? ' expanded' : ''}`}>
      <div className="mod-compact-card-main">
        {queueShowsCover(item) ? (
          <span className="mod-compact-card-cover" style={{ background: coverFor(item.storyCoverUrl) }} aria-hidden="true" />
        ) : (
          <span className={`mod-compact-card-icon st-prio ${mark.tone}`} aria-hidden="true">
            <mark.Icon className="ic" aria-hidden="true" />
          </span>
        )}
        <div className="mod-compact-card-copy">
          <span className="mod-compact-card-kicker">{typeLabel}</span>
          <b className="display mod-compact-card-title">{title}</b>
          {author && <span className="mod-compact-card-author">{author}</span>}
          <span className="mod-compact-card-meta">
            <span className={`mod-card-status mod-card-status--${mark.tone}`}>
              <mark.Icon className="ic" aria-hidden="true" />
              {mark.label}
            </span>
            <span className={`mod-card-due${due?.late ? ' is-late' : ''}`}>
              <Clock className="ic" aria-hidden="true" />
              {dueLabel}
            </span>
            {item.isResubmission && <span className="mod-card-resubmission">Gửi lại</span>}
            {reservation && <span className={`mod-card-resubmission${reservation.mine ? ' mod-card-status--held' : ''}`}>{reservation.label}</span>}
          </span>
        </div>
        {onOpen && (
          <button type="button" className="btn btn-g mod-compact-card-toggle" onClick={onOpen}>
            {reservation?.mine ? 'Mở và duyệt' : 'Xem chi tiết'}
            <ChevronRight className="ic" aria-hidden="true" />
          </button>
        )}
      </div>
      {expanded && <div className="mod-compact-card-detail">{children}</div>}
    </article>
  );
}

/** Khung 3 cột dùng chung cho cả workspace theo status và workspace đa nguồn tóm tắt; mobile chuyển Danh sách -> Chi tiết giữ filter/page. */
export function ModerationQueueFrame({
  title,
  description,
  sidebar,
  sectionLabel,
  sectionHint,
  filters,
  items,
  selectedId,
  onSelect,
  currentUserId,
  loading,
  error,
  actionNote,
  totalCount,
  pageIndex,
  totalPages,
  hasNextPage,
  onPageChange,
  onReload,
  banner,
  detail,
  claimFocusKey,
  renderCard,
}: {
  title: string;
  description: string;
  sidebar: ReactNode;
  sectionLabel?: string;
  sectionHint?: string;
  filters?: ReactNode;
  items: QueueItem[];
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  currentUserId?: number | null;
  loading: boolean;
  error: string;
  actionNote: { ok: boolean; text: string } | null;
  totalCount: number;
  pageIndex: number;
  totalPages: number;
  hasNextPage: boolean;
  onPageChange: (next: number) => void;
  onReload: () => void;
  banner?: ReactNode;
  detail: ReactNode;
  claimFocusKey?: number;
  renderCard?: (item: QueueItem) => ReactNode;
}) {
  const [listCollapsed, setListCollapsed] = useState(false);
  useEffect(() => {
    if (claimFocusKey && claimFocusKey > 0) setListCollapsed(true);
  }, [claimFocusKey]);
  const hasSelection = selectedId !== null;
  const collapseList = hasSelection && listCollapsed;
  // Hồ sơ đang mở trang chi tiết; hồ sơ rời khỏi danh sách (đã xử lý, đổi trang/bộ lọc) thì tự về danh sách.
  const [openKey, setOpenKey] = useState<string | null>(null);
  const cardKey = (item: QueueItem) => `${item.itemType}:${item.id}`;
  const openItem = renderCard && openKey ? items.find(item => cardKey(item) === openKey) : undefined;
  // Mở từ link / thông báo (?itemId=…): mục được chọn thì mở luôn chi tiết.
  const selectedKey = items.filter(item => item.id === selectedId).map(cardKey)[0] ?? null;
  useEffect(() => { if (selectedKey) setOpenKey(selectedKey); }, [selectedKey]);
  const scrollRef = useRiseIn<HTMLDivElement>('.mod-compact-card, .mod-detail-back', [openKey, !!openItem]);

  if (renderCard) {
    return (
      <section className="ws dock mod-ws-single">
        <div className="pane st-page mod-shell mod-shell-cards">
          <header className="mod-head">
            <div className="mod-head-text"><h1 className="display" title={description}>{title}</h1></div>
            <div className="mod-head-actions">
              <button type="button" className="btn btn-g" disabled={loading} onClick={onReload} aria-label="Tải lại danh sách"><RefreshCw className="ic" />Tải lại</button>
            </div>
          </header>
          {actionNote && <div className={`notice ${actionNote.ok ? 'ok' : 'err'} mod-banner`} role="status">{actionNote.text}</div>}
          {banner}
          {error && <div className="notice err mod-banner" role="alert"><span>{error}</span><button type="button" className="btn btn-s" onClick={onReload}>Thử lại</button></div>}
          {openItem ? (
            <div className="mod-cards-scroll" key="detail" ref={scrollRef}>
              <button type="button" className="btn btn-s mod-detail-back" onClick={() => { setOpenKey(null); onSelect(null); }}>
                <ArrowLeft className="ic" aria-hidden="true" />Quay lại danh sách
              </button>
              <ModerationCard item={openItem} me={currentUserId}>{renderCard(openItem)}</ModerationCard>
            </div>
          ) : <>
          <div className="mod-cards-tools">
            <div><b>{sectionLabel}</b><span className="sub">{loading ? 'Đang tải…' : `${totalCount} hồ sơ`}</span></div>
            {filters}
          </div>
          {sectionHint && <p className="sub mod-section-hint">{sectionHint}</p>}
          <div className="mod-cards-scroll" key="list" ref={scrollRef}>
            {loading && items.length === 0 && <p className="sub">Đang tải danh sách hồ sơ…</p>}
            {!loading && !error && items.length === 0 && <p className="empty-line">Chưa có hồ sơ nào trong mục này.</p>}
            {items.map(item => (
              <ModerationCard key={cardKey(item)} item={item} me={currentUserId} onOpen={() => setOpenKey(cardKey(item))} />
            ))}
          </div>
          <div className="mod-pager">
            <button type="button" className="btn btn-g" aria-label="Trang trước" disabled={loading || pageIndex <= 1} onClick={() => onPageChange(pageIndex - 1)}><ChevronLeft className="ic" /></button>
            <span className="sub">Trang {pageIndex}/{Math.max(1, totalPages)}</span>
            <button type="button" className="btn btn-g" aria-label="Trang tiếp" disabled={loading || !hasNextPage} onClick={() => onPageChange(pageIndex + 1)}><ChevronRight className="ic" /></button>
          </div>
          </>}
        </div>
      </section>
    );
  }

  return (
    <section className="ws dock mod-ws-single">
      <div className={`pane st-page mod-shell${hasSelection ? ' has-detail' : ''}${collapseList ? ' list-collapsed' : ''}`}>
        <header className="mod-head">
          <div className="mod-head-text">
            <h1 className="display" title={description}>{title}</h1>
          </div>
          <div className="mod-head-actions">
            <button type="button" className="btn btn-g" disabled={loading} onClick={onReload} aria-label="Tải lại danh sách" title="Tải lại">
              <RefreshCw className="ic" />
              <span>Tải lại</span>
            </button>
          </div>
        </header>

        {actionNote && (
          <div className={`notice ${actionNote.ok ? 'ok' : 'err'} mod-banner`} role="status">
            {actionNote.text}
          </div>
        )}
        {banner}
        {error && (
          <div className="notice err mod-banner" role="alert" data-inline-notice>
            <span>{error}</span>
            <button type="button" className="btn btn-s" onClick={onReload}>Thử lại</button>
          </div>
        )}

        {sidebar}

        <div className="mod-grid">
          {collapseList && (
            <button
              type="button"
              className="mod-list-rail mod-list-toggle"
              aria-expanded={false}
              aria-label={`Hiện danh sách (${totalCount} hồ sơ)`}
              onClick={() => setListCollapsed(false)}
            >
              <PanelLeftOpen className="ic" aria-hidden="true" />
              <span className="mod-list-rail-text">Hiện danh sách</span>
              <span className="mod-list-rail-count" aria-hidden="true">{totalCount}</span>
            </button>
          )}
          <div className="mod-list-col">
            <div className="mod-list-tools">
              <div className="mod-list-info">
                <b>{sectionLabel}</b>
                <span className="sub" role="status">
                  {loading ? 'Đang tải…' : !error ? `${totalCount} hồ sơ` : 'Lỗi tải dữ liệu'}
                </span>
                {hasSelection && (
                  <button
                    type="button"
                    className="btn btn-s mod-list-collapse mod-list-toggle"
                    aria-expanded={true}
                    aria-label="Ẩn danh sách"
                    title="Ẩn danh sách để đọc rộng hơn"
                    onClick={() => setListCollapsed(true)}
                  >
                    <PanelLeftClose className="ic" aria-hidden="true" />
                    <span>Ẩn</span>
                  </button>
                )}
              </div>
              {sectionHint && <p className="sub mod-section-hint">{sectionHint}</p>}
              {filters}
            </div>

            <div className="st-list mod-list-scroll">
              {loading && items.length === 0 && <p className="sub">Đang tải danh sách hồ sơ…</p>}
              {!loading && !error && items.length === 0 && (
                <p className="empty-line">Chưa có hồ sơ nào trong mục này.</p>
              )}
              {items.map(item => (
                <QueueItemRow
                  key={item.id}
                  item={item}
                  selected={selectedId === item.id}
                  onSelect={() => onSelect(item.id)}
                  me={currentUserId}
                />
              ))}
            </div>

            <div className="mod-pager">
              <button
                type="button"
                className="btn btn-g"
                aria-label="Trang trước"
                disabled={loading || pageIndex <= 1}
                onClick={() => onPageChange(pageIndex - 1)}
              >
                <ChevronLeft className="ic" />
              </button>
              <span className="sub">Trang {pageIndex}/{Math.max(1, totalPages)}</span>
              <button
                type="button"
                className="btn btn-g"
                aria-label="Trang tiếp"
                disabled={loading || !hasNextPage}
                onClick={() => onPageChange(pageIndex + 1)}
              >
                <ChevronRight className="ic" />
              </button>
            </div>
          </div>

          <div className="mod-detail-col">
            {hasSelection && (
              <div className="mod-mobile-back">
                <button type="button" className="btn btn-s" onClick={() => onSelect(null)}>
                  <ArrowLeft className="ic" />
                  Quay lại danh sách
                </button>
              </div>
            )}
            {detail ?? (
              <div className="st-card st-empty mod-empty">
                <Frog size={110} mood="think" />
                <b className="display">
                  {items.length ? 'Chọn một hồ sơ để xem' : error ? 'Chưa tải được danh sách' : 'Chưa có hồ sơ nào'}
                </b>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Bố cục 3 cột dùng chung cho các trang kiểm duyệt chuyên biệt theo itemType; mobile chuyển Danh sách -> Chi tiết giữ filter/page. */
export function ModerationWorkspaceShell({
  title,
  description,
  sections,
  status,
  onStatusChange,
  priority,
  onPriorityChange,
  showPriorityFilter = true,
  onlyOverdue,
  onOnlyOverdueChange,
  items,
  selectedId,
  onSelect,
  currentUserId,
  loading,
  error,
  actionNote,
  totalCount,
  pageIndex,
  totalPages,
  hasNextPage,
  onPageChange,
  onReload,
  banner,
  detail,
  claimFocusKey,
  renderCard,
}: {
  title: string;
  description: string;
  sections: ModerationSectionDef[];
  status: ModerationQueueStatusFilter;
  onStatusChange: (s: ModerationQueueStatusFilter) => void;
  priority: QueuePriorityFilter;
  onPriorityChange: (p: QueuePriorityFilter) => void;
  showPriorityFilter?: boolean;
  onlyOverdue: boolean;
  onOnlyOverdueChange: (v: boolean) => void;
  items: QueueItem[];
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  currentUserId?: number | null;
  loading: boolean;
  error: string;
  actionNote: { ok: boolean; text: string } | null;
  totalCount: number;
  pageIndex: number;
  totalPages: number;
  hasNextPage: boolean;
  onPageChange: (next: number) => void;
  onReload: () => void;
  banner?: ReactNode;
  detail: ReactNode;
  claimFocusKey?: number;
  renderCard?: (item: QueueItem) => ReactNode;
}) {
  const workSections = sections.filter(s => s.group !== 'results');
  const resultSections = sections.filter(s => s.group === 'results');
  const hasTwoGroups = workSections.length > 0 && resultSections.length > 0;
  const activeSection = sections.find(s => s.status === status);
  const activeGroup: 'work' | 'results' =
    hasTwoGroups && activeSection?.group === 'results' ? 'results' : 'work';
  const visibleSections = !hasTwoGroups
    ? sections
    : activeGroup === 'results'
      ? resultSections
      : workSections;
  const [rememberedByGroup, setRememberedByGroup] = useState<{
    work?: ModerationQueueStatusFilter;
    results?: ModerationQueueStatusFilter;
  }>({});
  const showDueFilter = status === 'Open' || status === 'Pending' || status === 'Claimed';

  const selectGroup = (targetGroup: 'work' | 'results') => {
    if (!hasTwoGroups || targetGroup === activeGroup) return;
    setRememberedByGroup(prev => ({ ...prev, [activeGroup]: status }));
    const pool = targetGroup === 'results' ? resultSections : workSections;
    const saved = rememberedByGroup[targetGroup];
    const nextStatus =
      (saved && pool.some(s => s.status === saved) ? saved : pool[0]?.status) ?? status;
    if (nextStatus !== status) {
      onStatusChange(nextStatus);
    }
  };

  const sidebar = (
    <aside className="mod-nav" aria-label="Khu công việc">
      {hasTwoGroups && (
        <div className="mod-nav-tiers" role="tablist" aria-label="Phân loại hồ sơ">
          <button
            type="button"
            role="tab"
            aria-selected={activeGroup === 'work'}
            className={`mod-tier-tab mod-tier-tab--work${activeGroup === 'work' ? ' on' : ''}`}
            onClick={() => selectGroup('work')}
          >
            <Inbox className="ic" aria-hidden />
            <span>Xử lý hồ sơ</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeGroup === 'results'}
            className={`mod-tier-tab mod-tier-tab--results${activeGroup === 'results' ? ' on' : ''}`}
            onClick={() => selectGroup('results')}
          >
            <Archive className="ic" aria-hidden />
            <span>Kết quả xử lý</span>
          </button>
        </div>
      )}
      <div
        className={`mod-nav-group mod-nav-group--${activeGroup}`}
        role={hasTwoGroups ? 'tabpanel' : undefined}
        aria-label={hasTwoGroups ? (activeGroup === 'results' ? 'Kết quả xử lý' : 'Xử lý hồ sơ') : 'Trạng thái hồ sơ'}
      >
        {!hasTwoGroups && (
          <span className="mod-nav-title">
            {activeGroup === 'results' ? 'Kết quả xử lý' : 'Xử lý hồ sơ'}
          </span>
        )}
        {visibleSections.map(s => (
          <button
            key={s.status}
            type="button"
            className={status === s.status ? 'on' : ''}
            aria-current={status === s.status ? 'page' : undefined}
            onClick={() => onStatusChange(s.status)}
          >
            <span>{s.label}</span>
            {status === s.status && !loading && !error && <em>{totalCount}</em>}
          </button>
        ))}
      </div>
    </aside>
  );

  const filters = (
    <div className="mod-filter-row">
      <Select<ModerationQueueStatusFilter>
        ariaLabel="Lọc theo trạng thái hồ sơ"
        value={status}
        options={sections.map(section => ({ value: section.status, label: section.label }))}
        onChange={onStatusChange}
      />
      {showPriorityFilter && <Select<QueuePriorityFilter>
        ariaLabel="Lọc theo mức ưu tiên"
        value={priority}
        options={PRIORITY_OPTIONS}
        onChange={onPriorityChange}
      />}
      {showDueFilter && <Select<string> ariaLabel="Lọc theo hạn xử lý" value={onlyOverdue ? 'overdue' : 'all'} options={[{ value: 'all', label: 'Mọi hạn xử lý' }, { value: 'overdue', label: 'Chỉ quá hạn' }]} onChange={value => onOnlyOverdueChange(value === 'overdue')} />}
    </div>
  );

  return (
    <ModerationQueueFrame
      title={title}
      description={description}
      sidebar={sidebar}
      sectionLabel={activeSection?.label}
      sectionHint={activeSection?.hint}
      filters={filters}
      items={items}
      selectedId={selectedId}
      onSelect={onSelect}
      currentUserId={currentUserId}
      loading={loading}
      error={error}
      actionNote={actionNote}
      totalCount={totalCount}
      pageIndex={pageIndex}
      totalPages={totalPages}
      hasNextPage={hasNextPage}
      onPageChange={onPageChange}
      onReload={onReload}
      banner={banner}
      detail={detail}
      claimFocusKey={claimFocusKey}
      renderCard={renderCard}
    />
  );
}

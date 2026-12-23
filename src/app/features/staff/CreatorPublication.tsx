'use client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePop } from '@/app/lib/motion';
import { creatorPublicationService as service } from '@/app/services/creatorPublicationService';
import type * as B from '@/app/types/backendContracts';
import { useAuth } from '@/app/context/AuthContext';
import { useRealtimeActivity } from '@/app/hooks/useRealtimeActivity';
import type { ApiResponse } from '@/app/types/auth';
import { confirmDialog } from "@/app/lib/confirm";
import { Check, FilePen, ImagePlus, RefreshCw, RotateCcw, Send, ShieldAlert, Sparkles, Trash2 } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import '@/app/styles/features/created/created.css';
import CoverPickerDialog, { CoverPickerPanel, prefetchCoverPictures } from '@/app/features/created/CoverPickerDialog';
import { creatorService } from '@/app/services/creatorService';
import { coverFor } from '@/app/lib/storyView';
import CreatorModerationTimeline from './CreatorModerationTimeline';
import { CreatorFindingsEntry, RevisionBaseDialog } from './CreatorFindingsPanel';
import CreatorSafetyPanel from './CreatorSafetyPanel';
import { canReuseStoryIdea } from './creatorIdeaReuse';
import { canCreateRevisionFromPub, creatorPublicationState, isStoryLockedByModeration, shouldShowCreatorEditGuidance } from './creatorPublicationState';
import { trashCountdownLabel } from './creatorTrash';
import { violatedPartLabel } from './ModerationStoryOutcomeFields';
import RemovalReasonDialog from './RemovalReasonDialog';
import { canSubmitWithSafety } from '@/app/features/story-workflow/creatorSafety';
import { labelIdsForGenre, publicationLabelIds, togglePublicationLabel, type PublicationLabelSelection } from '@/app/features/story-workflow/publicationLabelSelection';
import { staffService } from '@/app/services/staffService';
import type { ContentCategory } from '@/app/types/childProfile';
import CreatorQuotaChip from './CreatorQuotaChip';
import { notifyCreatorQuotaChanged } from '@/app/services/paymentService';

/** Ngăn ở khung giữa (màn Tranh & giọng đọc) để vẽ khung Ảnh bìa và Nhãn nội dung; không có thì hai khung nằm ngay trong phần Phát hành. */
export const PublicationDock = createContext<HTMLElement | null>(null);

/** Trạng thái duyệt của backend là chuỗi tiếng Anh; dịch các giá trị đã biết, giá trị lạ giữ nguyên. */
export const REVIEW: Record<string, string> = {
  None: 'Chưa gửi duyệt', Pending: 'Đang chờ kiểm duyệt viên duyệt', Approved: 'Đã được duyệt', Rejected: 'Bị từ chối', ChangesRequested: 'Kiểm duyệt viên yêu cầu sửa', Withdrawn: 'Đã rút yêu cầu',
};
const OPEN_ITEM: Record<string, string> = { Pending: 'đang chờ kiểm duyệt viên nhận', Claimed: 'Kiểm duyệt viên đang xem xét', Approved: 'đã duyệt', Rejected: 'bị từ chối' };

export default function CreatorPublication({ storyId, versionId, storyStatus, storySource, onRevision, onLockChange, onPublicationChange, onBuyCredits, onReuseIdea, hidden = false, showCheck = true, stepNo = 3, refreshToken = 0 }: { /** Đổi giá trị để đọc lại trạng thái mà không xóa phần đang hiện. */ refreshToken?: number; storyId: number; versionId: number | null; storyStatus?: string; storySource?: string; onRevision: () => void; onLockChange?: (locked: boolean) => void; onPublicationChange?: (status: B.CreatorPublicationStatus | null) => void; onBuyCredits?: () => void; onReuseIdea?: (storyId: number) => void; hidden?: boolean; showCheck?: boolean; stepNo?: number }) {
  const { user } = useAuth();
  const [status, setStatus] = useState<B.CreatorPublicationStatus | null>(null);
  const [reason, setReason] = useState('');
  const [removing, setRemoving] = useState(false);
  const [removalReasonOpen, setRemovalReasonOpen] = useState(false);
  const [revisionOpen, setRevisionOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const checkRequest = useRef<symbol | null>(null);
  /** Nhãn nội dung (nhãn dán) Creator đề xuất khi gửi duyệt; danh sách lấy từ API, chỉ nhãn còn hoạt động. */
  const [categories, setCategories] = useState<ContentCategory[] | null>(null);
  const [labelSelection, setLabelSelection] = useState<PublicationLabelSelection>(null);
  const labelScope = `${user?.id}:${storyId}:${versionId}`;
  /** Thể loại Creator đã chọn lúc tạo truyện; tên thể loại trùng tên nhãn nên dùng luôn làm nhãn khi gửi duyệt. */
  const [genre, setGenre] = useState('');
  const genreLabelIds = categories ? labelIdsForGenre(genre, categories) : [];
  const suggestedLabelIds = status?.storyId === storyId && status.versionId === versionId
    && (status.canResubmitLabels || status.canResubmitWithdrawn)
    ? (status.lastProposedLabels ?? []).map(label => label.contentCategoryId) : genreLabelIds;
  const labelIds = publicationLabelIds(labelSelection, labelScope, suggestedLabelIds, categories);
  /** Ảnh bìa hiện tại của truyện (undefined = đang tải, null = chưa có). Backend bắt buộc có bìa trước khi gửi duyệt. */
  const [cover, setCover] = useState<string | null | undefined>(undefined);
  const [pickingCover, setPickingCover] = useState(false);
  const [coverTick, setCoverTick] = useState(0);
  /** Vừa lưu ảnh bìa: quyền gửi duyệt đang hiện vẫn là của lúc chưa có bìa, chờ trạng thái mới. */
  const [coverPending, setCoverPending] = useState(false);
  useEffect(() => {
    let alive = true;
    void creatorService.get(storyId).then(r => { if (alive && r.ok) { setCover(r.data?.coverImageUrl ?? null); setGenre(r.data?.genre ?? ''); } });
    return () => { alive = false; };
  }, [storyId, versionId, coverTick]);
  const dock = useContext(PublicationDock);
  // Chọn ảnh bìa: khung Ảnh bìa mở rộng ngay tại chỗ (chỉ khi có ngăn ở khung giữa; không có thì dùng popup) kèm hiệu ứng bật ra.
  // Lưu xong thì hiện bìa mới ngay, rồi mới tải lại bản đã ký từ backend.
  const onCoverSaved = (next?: string | null) => {
    if (next !== undefined) setCover(next);
    setCoverTick(n => n + 1);
    setCoverPending(true);
    silentRefreshRef.current = true;
    setRefresh(n => n + 1);
  };
  const expandCover = pickingCover && !!dock;
  const coverRef = usePop<HTMLDivElement>(expandCover, 0.96);
  const scope = useRef(Symbol());
  const knownSubmitted = useRef<number | null>(null);
  const silentRefreshRef = useRef(false);
  const [submittedVersion,setSubmittedVersion] = useState<number | null>(null);

  useRealtimeActivity(['creator_stories', 'community_library'], event => {
    if (event?.storyId != null && event.storyId !== storyId) return;
    silentRefreshRef.current = true;
    setRefresh(n => n + 1);
  });

  const seenToken = useRef(refreshToken);
  useEffect(() => {
    if (seenToken.current === refreshToken) return;
    seenToken.current = refreshToken;
    silentRefreshRef.current = true;
    setRefresh(n => n + 1);
  }, [refreshToken]);

  // Ignore publication/check results from earlier stories, versions or accounts.
  useEffect(() => {
    const controller = new AbortController(); const run = Symbol(); scope.current = run;
    const isSilent = silentRefreshRef.current;
    silentRefreshRef.current = false;
    if (!isSilent) {
      setStatus(null); onPublicationChange?.(null); setBusy(false); checkRequest.current = null; onLockChange?.(true);
    }
    if (!versionId) { if (!isSilent) onLockChange?.(false); return; }
    void service.status(storyId, controller.signal).then(r => {
      if (scope.current !== run) return;
      if (!r.success || !r.data) { setNote(r.message); return; }
      const s = r.data;
      if (s.storyId !== storyId || s.versionId !== versionId) { setNote('Trạng thái không khớp phiên bản hiện tại. Hãy tải lại trạng thái.'); return; }
      setStatus(s);
      setCoverPending(false);
      onPublicationChange?.(s);
      if (s.reviewStatus !== 'None' || s.openItemId) { knownSubmitted.current = s.versionId; setSubmittedVersion(s.versionId); }
      // Khóa soạn nội dung. Màn media đọc quyền canEditMedia riêng theo phiên bản.
      const locked = !!s.isTrashed || s.trashedAt != null || isStoryLockedByModeration(s) || s.isPublished || !!s.openItemId || s.reviewStatus !== 'None' || knownSubmitted.current === s.versionId || ['Ready','Archived'].includes(storyStatus ?? '') || s.allowedActions?.canEditContent === false;
      onLockChange?.(locked);
    });
    return () => { scope.current = Symbol(); controller.abort(); onPublicationChange?.(null); };
  }, [storyId, versionId, storyStatus, refresh, user?.id, onLockChange, onPublicationChange]);
  const toggleLabel = (id: number) => setLabelSelection(current => togglePublicationLabel(current, labelScope, suggestedLabelIds, categories, id));
  const act = async (fn: () => Promise<ApiResponse<unknown>>, revision = false, lockVersion = true) => {
    if (busy) return;
    setBusy(true); setNote(''); const run = scope.current;
    const r = await fn(); if (run !== scope.current) return;
    setBusy(false); setNote(r.message || (r.success ? 'Đã ghi nhận.' : 'Thao tác chưa hoàn tất.'));
    if (r.success) { setRemoving(false); setReason(''); if (revision) { setStatus(null); onPublicationChange?.(null); onRevision(); } else { if (lockVersion) { knownSubmitted.current = status?.versionId ?? null; setSubmittedVersion(status?.versionId ?? null); onLockChange?.(true); } setRefresh(n => n + 1); } }
    else if (r.status === 409) setRefresh(n => n + 1);
  };
  const runCheck = async () => {
    if (busy || checkRequest.current || !status || status.storyId !== storyId || status.versionId !== versionId) return;
    const request = Symbol(); checkRequest.current = request;
    setBusy(true); setNote(''); const run = scope.current;
    try {
      const r = await service.check(storyId, status.versionId);
      if (run !== scope.current) return;
      if (!r.success) setNote(`${r.message || 'Chưa xác nhận được kết quả kiểm tra.'} Hãy tải lại trạng thái trước khi thử lại.`);
      setRefresh(n => n + 1);
    } catch {
      if (run === scope.current) {
        setNote('Chưa xác nhận được kết quả kiểm tra. Hãy tải lại trạng thái trước khi thử lại.');
        setRefresh(n => n + 1);
      }
    } finally {
      if (checkRequest.current === request) { checkRequest.current = null; setBusy(false); }
    }
  };
  const ready = storyStatus === 'Ready';
  const isTrashed = !!status && (status.isTrashed === true || status.trashedAt != null);
  const lockedByModeration = isStoryLockedByModeration(status);
  const canReuse = !!status && !!onReuseIdea && canReuseStoryIdea({ ...status, source: storySource });
  // Bị trả về chỉ vì nhãn thì gửi lại ngay trên phiên bản này (backend cho phép), không bắt tạo phiên bản mới và làm lại media.
  const labelsOnlyReturn = !!status?.canResubmitLabels;
  const withdrawn = status?.canResubmitWithdrawn === true;
  const lastLabelIds = (status?.lastProposedLabels ?? []).map(l => l.contentCategoryId);
  const canPrepareReview = !isTrashed && !lockedByModeration && ready && !!status && !status.isPublished && !status.openItemId && (status.reviewStatus === 'None' || labelsOnlyReturn);
  const canSubmit = canPrepareReview && status.allowedActions?.canSubmitReview !== false;
  const canPickCover = canPrepareReview && status.allowedActions?.canEditCover !== false;
  // Backend từ chối gửi lại nếu bộ nhãn y hệt lần bị trả về.
  const sameAsReturned = labelsOnlyReturn && labelIds.length === lastLabelIds.length && labelIds.every(id => lastLabelIds.includes(id));
  const pendingReview = !isTrashed && !lockedByModeration && !!status && status.openItemType === 'PublicStoryReview' && status.openItemStatus === 'Pending' && !!status.openItemId;
  const grayWaiting = !isTrashed && !lockedByModeration && !!status && status.openItemType === 'GrayZoneStory' && ['Pending', 'Claimed'].includes(status.openItemStatus ?? '');
  const canRevise = !isTrashed && canCreateRevisionFromPub(status, storyStatus, submittedVersion === status?.versionId);
  // Đã có ảnh bìa mà backend vẫn không cho gửi: yêu cầu trước đã bị đóng sau khi có người nhận, bản này không gửi lại được.
  const closedReview = canPrepareReview && !!cover && !coverPending && !withdrawn && canRevise && status.reviewStatus === 'None' && status.allowedActions?.canSubmitReview === false;
  const showEditGuidance = shouldShowCreatorEditGuidance(status, versionId);
  // Nhãn lấy từ thể loại; chỉ cho chọn tay khi bị trả về vì nhãn, hoặc khi thể loại không khớp nhãn nào (truyện cũ).
  const showLabelPicker = labelsOnlyReturn || (!!categories && suggestedLabelIds.length === 0);
  // Chỉ tải danh sách nhãn khi thật sự có thể gửi duyệt.
  const labelsNeeded = canSubmit;
  useEffect(() => {
    if (!labelsNeeded || categories) return;
    const controller = new AbortController(); let alive = true;
    void staffService.categories().then(r => { if (alive && !controller.signal.aborted) { if (r.success) setCategories((r.data ?? []).filter(c => c.isActive)); else setNote(r.message); } });
    return () => { alive = false; controller.abort(); };
  }, [labelsNeeded, categories]);
  const safetyReady = canSubmitWithSafety(status?.safetyCheck);
  const checkable = !isTrashed && !lockedByModeration && !!status && !status.isPublished && !status.openItemId && status.reviewStatus === 'None';
  const publicationState = status ? creatorPublicationState(status) : null;
  const headline = !status ? 'Đang tải trạng thái…'
    : publicationState ? publicationState.label
    : withdrawn ? 'Đã rút yêu cầu duyệt'
    : closedReview ? 'Cần tạo bản chỉnh sửa'
    : grayWaiting ? 'Đang chờ kiểm duyệt viên xem xét vùng xám'
    : status.openItemId ? `${REVIEW[status.reviewStatus] ?? status.reviewStatus}${status.openItemStatus ? ` (${OPEN_ITEM[status.openItemStatus] ?? status.openItemStatus})` : ''}`
    : REVIEW[status.reviewStatus] ?? status.reviewStatus;
  const blocker = !status ? null
    : publicationState ? publicationState.hint
    : pendingReview ? 'Khi kiểm duyệt viên chưa nhận xử lý, bạn có thể rút yêu cầu và giữ nguyên truyện cùng media đã xác nhận.'
    : grayWaiting ? 'Truyện đang chờ kiểm duyệt viên xem xét vùng xám nên chưa gửi duyệt được.'
    : !ready ? 'Truyện chưa sẵn sàng. Hãy hoàn tất bước Tranh và giọng đọc rồi mới gửi duyệt được.'
    : withdrawn ? 'Có thể gửi lại phiên bản này, không cần tạo lại nội dung, tranh hoặc giọng đọc. Nếu muốn sửa nội dung, hãy tạo phiên bản chỉnh sửa mới.'
    : closedReview ? 'Yêu cầu duyệt trước của bản này đã đóng. Muốn gửi duyệt lại, hãy tạo bản chỉnh sửa mới.'
    : labelsOnlyReturn ? 'Kiểm duyệt viên trả về chỉ vì nhãn nội dung. Chọn lại nhãn bên dưới rồi gửi lại, không cần sửa truyện hay tạo lại tranh và âm thanh.'
    : status.reviewStatus !== 'None' ? 'Bản này đã từng được gửi duyệt. Muốn gửi lại, hãy tạo phiên bản chỉnh sửa mới.'
    : null;

  // Hai khung Ảnh bìa và Nhãn nội dung: vẽ vào ngăn ở khung giữa nếu có, không thì ngay trong phần Phát hành.
  const pickers = canPickCover || canSubmit ? <>
  {canPickCover && <div ref={coverRef} className={`pa-cover${expandCover ? ' expanded' : ''}`} role="group" aria-label="Ảnh bìa">
          {expandCover
            ? <CoverPickerPanel inline storyId={storyId} cover={cover} onClose={() => setPickingCover(false)} onSaved={onCoverSaved} />
            : <>
              <b>Ảnh bìa</b>
              <div className="edit-story-cover">
                <div className="edit-story-cover-preview" role="img" aria-label="Ảnh bìa hiện tại" style={{ background: coverFor(cover) }} />
                <button type="button" className="btn btn-s" disabled={busy || withdrawn} onPointerEnter={() => prefetchCoverPictures(storyId)} onFocus={() => prefetchCoverPictures(storyId)} onClick={() => setPickingCover(true)}><ImagePlus className="ic" />{cover ? 'Đổi ảnh bìa' : 'Chọn ảnh bìa'}</button>
              </div>
              {cover === null && <span className="notice warn" role="status">Cần chọn ảnh bìa từ tranh trong truyện trước khi gửi duyệt.</span>}
            </>}
        </div>}
        {canSubmit && showLabelPicker && <div className="pa-labels" role="group" aria-label="Nhãn nội dung">
          <b>Nhãn nội dung</b>
          {!categories ? <span role="status">Đang tải nhãn…</span>
            : categories.length === 0 ? <span>Chưa có nhãn nào để chọn. Hãy liên hệ quản trị viên.</span>
            : <div className="pa-label-chips">{categories.map(c => <button type="button" key={c.id} className={`pa-label-chip${labelIds.includes(c.id) ? ' on' : ''}`} aria-pressed={labelIds.includes(c.id)} disabled={busy} onClick={() => toggleLabel(c.id)}>{labelIds.includes(c.id) && <Check className="ic" aria-hidden="true" />}{c.displayName}</button>)}</div>}
        </div>}
  </> : null;

  // Ẩn phần giao diện ở các bước trước media (vẫn chạy ở trên để tính trạng thái khóa chỉnh sửa cho màn cha).
  if (hidden) return null;
  return <section className="pa-card" aria-label="Phát hành"><div className="pa-head"><h3><span className="pa-num">{stepNo}</span>Phát hành truyện</h3></div>
    {note && <p className="notice" role="status">{note}</p>}
    <p style={{ margin: 0, fontWeight: 800, fontSize: "var(--fs-md)" }}>{headline}</p>
    {status && !publicationState && <p className="sub">Khi yêu cầu còn chờ nhận, bạn có thể rút và gửi lại cùng phiên bản. Nếu sửa nội dung đã nộp, hãy tạo phiên bản chỉnh sửa mới.</p>}

    {showCheck && !lockedByModeration && !isTrashed && <CreatorSafetyPanel check={status?.safetyCheck} busy={busy} checkable={checkable} onCheck={() => void runCheck()}/>}

    {isTrashed && status && (
      <div className="notice warn" role="status" data-inline-notice style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <b>Truyện đang nằm trong thùng rác</b>
        <span>{trashCountdownLabel(status.restoreDeadlineAt).label} (hạn: {trashCountdownLabel(status.restoreDeadlineAt).deadlineLabel})</span>
      </div>
    )}

    {status && (lockedByModeration || showEditGuidance) && (
      <div className={`notice ${lockedByModeration ? 'err' : 'warn'}`} role="status" data-inline-notice style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <b>{lockedByModeration ? 'Truyện đã bị gỡ & khóa sau kiểm duyệt' : 'Hướng dẫn chỉnh sửa từ kiểm duyệt viên'}</b>
        {status.targetVersionNo != null && <span>Phiên bản áp dụng: <b>V{status.targetVersionNo}</b></span>}
        {(status.violatedParts?.length ?? 0) > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
            <span>Phần vi phạm:</span>
            {status.violatedParts!.map((part) => (
              <span key={part} className={lockedByModeration ? 'pill flag' : 'pill wait'}>{violatedPartLabel(part)}</span>
            ))}
          </div>
        )}
        {status.latestDecisionReason?.trim() && <span>Lý do: {status.latestDecisionReason.trim()}</span>}
        <CreatorModerationTimeline priorApprovals={status.priorApprovals} removalHistory={status.removalHistory} compact />
      </div>
    )}

    {status && !lockedByModeration && !isTrashed && (
      <CreatorFindingsEntry publication={status}
        revisionDueAt={status?.revisionDueAt} isPublished={status?.isPublished} expired={status?.revisionExpiredUnpublished}
        storyId={storyId}
        findingCount={status.findingCount}
        answeredFindingCount={status.answeredFindingCount}
        locked={!!status.openItemId}
        onChanged={() => { silentRefreshRef.current = true; setRefresh(n => n + 1); }}
      />
    )}

    <div className="pa-step">
      <b>{lockedByModeration ? 'Truyện đã khóa' : publicationState?.kind === 'revision' ? 'Chuẩn bị phiên bản gửi lại' : publicationState ? 'Trạng thái phát hành' : 'Gửi duyệt công khai'}</b>
      {blocker && <p className="sub">{blocker}</p>}
      {!dock && pickers}
      <div className="pa-actions">
        {isTrashed && status?.allowedActions?.canRestoreFromTrash && (
          <button
            type="button"
            className="btn btn-p"
            disabled={busy}
            onClick={() => void act(async () => {
              const r = await creatorService.restoreFromTrash(storyId);
              return { success: r.ok, status: r.status, message: r.message, data: r.data };
            }, true)}
          >
            <RotateCcw className="ic" />Khôi phục từ thùng rác
          </button>
        )}
        {lockedByModeration && (
          <button type="button" className="btn btn-p" onClick={() => setRemovalReasonOpen(true)}>
            <ShieldAlert className="ic" />Xem lý do gỡ
          </button>
        )}
        {canReuse && (
          <button type="button" className="btn btn-s" disabled={busy} onClick={() => onReuseIdea?.(storyId)}>
            <Sparkles className="ic" />Dùng lại ý tưởng
          </button>
        )}
        {canSubmit && <><CreatorQuotaChip kind="submit" onBuy={onBuyCredits} /><button className="btn btn-p" disabled={busy || !safetyReady || !cover || labelIds.length === 0 || sameAsReturned} title={!cover ? 'Chọn ảnh bìa trước khi gửi' : labelIds.length === 0 ? 'Chọn ít nhất một nhãn nội dung trước khi gửi' : sameAsReturned ? 'Hãy thay đổi bộ nhãn so với lần bị trả về' : undefined} onClick={() => { if (safetyReady && !checkRequest.current && status?.storyId === storyId && status.versionId === versionId) void act(() => service.submit(storyId, status.versionId, labelIds).then((r) => { if (r.success) notifyCreatorQuotaChanged(); return r; })); }}><Send className="ic" />{labelsOnlyReturn ? 'Gửi lại với nhãn mới' : withdrawn ? 'Gửi lại phiên bản hiện tại' : 'Gửi bản hiện tại cho kiểm duyệt viên'}</button></>}
        {pendingReview && <button className="btn btn-s" disabled={busy} onClick={async () => { if (!(await confirmDialog("Rút yêu cầu duyệt? Nội dung, tranh và giọng đọc đã xác nhận được giữ nguyên. Bạn có thể gửi lại cùng phiên bản khi sẵn sàng."))) return; void act(() => service.withdraw(status!.openItemId!)); }}>Rút yêu cầu duyệt</button>}
        {canRevise && <button className="btn btn-s" disabled={busy} onClick={() => setRevisionOpen(true)}><FilePen className="ic" />{status?.isPublished && status.revisionDueAt ? 'Bắt đầu sửa' : publicationState?.kind === 'revision' ? 'Tạo bản chỉnh sửa để gửi lại' : 'Tạo bản chỉnh sửa'}</button>}
        <button className="btn btn-g icon-only" aria-label="Tải lại trạng thái" title="Tải lại trạng thái" disabled={busy} onClick={() => setRefresh(n => n + 1)}><RefreshCw className="ic" /></button>
      </div>
    </div>

    {revisionOpen && status && (
      <RevisionBaseDialog
        unpublish={status?.isPublished}
        storyId={storyId}
        defaultVersionId={status.versionId}
        busy={busy}
        onClose={() => setRevisionOpen(false)}
        onConfirm={(sourceVersionId) => { setRevisionOpen(false); void act(() => service.revision(storyId, sourceVersionId), true); }}
      />
    )}
    {dock && pickers && createPortal(pickers, dock)}
    {/* Không có ngăn ở khung giữa (soạn thủ công…) thì chọn ảnh bìa bằng popup. */}
    {canPickCover && pickingCover && !dock && <CoverPickerDialog storyId={storyId} cover={cover} onClose={() => setPickingCover(false)} onSaved={onCoverSaved} />}
    {status?.isPublished && !status.revisionDueAt && !status.openItemId && !lockedByModeration && !isTrashed && <div className="pa-step">
      <b>Yêu cầu gỡ để chỉnh sửa</b>
      <p className="sub">Truyện đang công khai nên không sửa trực tiếp được. Gỡ xuống, sửa rồi gửi duyệt lại.</p>
      <div className="pa-actions"><button className="btn btn-s" disabled={busy} onClick={() => setRemoving(true)}><Trash2 className="ic" />Yêu cầu gỡ</button></div>
    </div>}
    {removing && <Dialog title="Yêu cầu gỡ truyện" onClose={() => { if (!busy) setRemoving(false); }}>
      <label className="field"><span className="lbl">Lý do yêu cầu gỡ</span><textarea className="inp" autoFocus rows={3} maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} /></label>
      <div className="row"><button className="btn btn-g" disabled={busy} onClick={() => setRemoving(false)}>Huỷ</button><span className="grow" /><button className="btn btn-no" disabled={busy || !reason.trim()} onClick={async () => { if (!(await confirmDialog("Gửi yêu cầu gỡ truyện? Kiểm duyệt viên sẽ xem xét việc gỡ truyện khỏi thư viện công khai."))) return; void act(() => service.remove(storyId, reason)); }}><Send className="ic" />Gửi yêu cầu</button></div>
    </Dialog>}
    {removalReasonOpen && <RemovalReasonDialog open={removalReasonOpen} title="" pub={status} canReuseIdea={canReuse} onReuseIdea={() => { setRemovalReasonOpen(false); onReuseIdea?.(storyId); }} onClose={() => setRemovalReasonOpen(false)} />}
  </section>;
}

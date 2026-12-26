'use client';
import { dueSummaryLine } from './findingSeverity';
import { useCallback, useEffect, useState } from 'react';
import { Archive, Check, ExternalLink, Headphones, Pencil, RefreshCw } from 'lucide-react';
import { confirmDialog } from '@/app/lib/confirm';
import { prefersReducedMotion, useRiseIn } from '@/app/lib/motion';
import { moderationService } from '@/app/services/moderationService';
import type * as B from '@/app/types/backendContracts';
import type { QueueItem } from '@/app/types/staff';
import { markAnchorId } from './ChangePartsEditor';
import ModerationStoryOutcomeFields, {
  validateRejection,
  type ModerationStoryDecisionOutcome,
} from './ModerationStoryOutcomeFields';
import {
  reportedPartConfigs,
  reportedTargetOptions,
  validateChangeParts,
  type ChangePartDraft,
} from './changeRequestOptions';
import { EditorialReviewSplit, ModerationCallout } from './ModerationInspectionPrimitives';
import ReportedContentSection, { audioKey } from './ReportedContentSection';
import { ReviewPanelHeader } from './ReviewPanelHeader';
import SavedInputReviewCard from './SavedInputReviewCard';
import { moderationStatusLabel } from './moderationConfig';
import { formatSubmittedAt } from './moderationQueueDisplay';
import { useReviewItem } from './useReviewItem';

export const REPORT_REASON: Record<string, string> = {
  SafetyConcern: 'Không an toàn',
  Inappropriate: 'Không phù hợp',
  WrongAgeBand: 'Không đúng độ tuổi',
  Copyright: 'Bản quyền',
  Cultural: 'Văn hóa',
  Other: 'Khác',
};

/** Chỉ cho phép liên kết HTTP(S) hợp lệ để tránh javascript:/data: khi hiển thị minh chứng báo cáo. */
export function safeHttpUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Tên ngắn của một vị trí đã đánh dấu, ví dụ "Cảnh 4 (chữ)". */
function markLabel(row: ChangePartDraft, d: B.ContentReportDetailDto): string {
  if (row.partType === 'metadata') return 'Thông tin chung';
  if (row.partType === 'cover') return 'Ảnh bìa';
  const options = reportedTargetOptions(d, row.partType);
  const index = options.findIndex(o => o.value === row.targetId);
  const title = options[index]?.previewTitle ?? 'Vị trí';
  switch (row.partType) {
    case 'scene_text': return `${title} (chữ)`;
    case 'scene_image': return `${title} (tranh)`;
    case 'vocabulary': return `Từ “${title}”`;
    case 'listening': return `Tương tác ${index + 1}`;
    default: return title;
  }
}

/** Phần còn thiếu của một vị trí trước khi gửi được; null là đủ. */
const markMissing = (row: ChangePartDraft): string | null =>
  !row.note.trim() ? 'thiếu ghi chú' : row.severity === 'Safety' && !row.safetyReasons?.length ? 'thiếu lý do an toàn' : null;

function jumpToMark(row: ChangePartDraft) {
  const el = document.getElementById(markAnchorId(row.partType, row.targetId));
  const folded = el?.closest('details');
  if (folded) folded.open = true;
  el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
  el?.querySelector('textarea')?.focus({ preventScroll: true });
}

/** Kết quả quyết định "yêu cầu sửa": truyện còn công khai không và hạn sửa (nếu có). */
export type DecisionInfo = { keptPublic?: boolean; revisionDueAt?: string | null };

/** Tài liệu 06 — Panel Báo cáo nội dung: Báo cáo & minh chứng, Nội dung bị báo cáo, Quyết định xử lý. */
export default function ContentReportReviewPanel({
  id,
  queueItem,
  onDecision,
}: {
  id: number;
  queueItem?: QueueItem;
  onDecision: (outcome?: 'Dismissed' | 'Archived' | 'ChangesRequested', info?: DecisionInfo) => void;
}) {
  const { item, message, claimBlocked, busy, act, refresh } = useReviewItem(
    'ContentReport',
    id,
    () => onDecision(),
  );
  const riseRef = useRiseIn<HTMLDivElement>('.st-group', [id, item ? 1 : 0], { delay: 40, distance: 10 });
  const [reason, setReason] = useState('');
  const [outcome, setOutcome] = useState<ModerationStoryDecisionOutcome>('RemoveAndLock');
  const [partRows, setPartRows] = useState<ChangePartDraft[]>([]);
  const [scopeVerified, setScopeVerified] = useState(false);
  const [targetVersionId, setTargetVersionId] = useState<number | null>(null);
  const [rejectReasons, setRejectReasons] = useState<string[]>([]);
  const [validationError, setValidationError] = useState('');
  const [savedInputOpen, setSavedInputOpen] = useState(false);
  const [heard, setHeard] = useState<ReadonlySet<string>>(new Set());
  const [readComplete, setReadComplete] = useState(false);
  const onAllViewedChange = useCallback((v: boolean) => setReadComplete(v), []);

  useEffect(() => {
    setReason('');
    setOutcome('RemoveAndLock');
    setPartRows([]);
    setScopeVerified(false);
    setTargetVersionId(null);
    setRejectReasons([]);
    setValidationError('');
    setSavedInputOpen(false);
    setHeard(new Set());
    setReadComplete(false);
  }, [id]);

  const loadedVersionId = item?.kind === 'ContentReport' ? (item.data.version?.versionId ?? null) : null;
  useEffect(() => {
    setTargetVersionId(loadedVersionId);
  }, [loadedVersionId]);

  if (!item || item.kind !== 'ContentReport') {
    return (
      <div className="st-card">
        <p role="status">{message || 'Đang tải hồ sơ báo cáo…'}</p>
        <button type="button" className="btn btn-s" onClick={refresh}>
          <RefreshCw className="ic" />Tải lại
        </button>
      </div>
    );
  }

  const d = item.data;
  const markedCount = partRows.length;
  const applyMarks = (next: ChangePartDraft[]) => {
    setPartRows(next);
    // Vừa đánh dấu thêm: chuyển sang hướng Yêu cầu chỉnh sửa. Sửa ghi chú hay bỏ đánh dấu thì giữ hướng đang chọn.
    if (next.length > markedCount) setOutcome('RequestEditAndResubmit');
    setValidationError('');
    setScopeVerified(false);
  };
  const story = d.story;
  const safeAttachment = safeHttpUrl(d.attachmentUrl);
  const usableReason = !!reason.trim();
  const isRemove = outcome === 'RemoveAndLock';
  const partConfigs = reportedPartConfigs(d);
  const hasSafety = partRows.some(row => row.severity === 'Safety');
  const summary = dueSummaryLine({
    hasSafety,
    storyPublished: !!story.isPublished, deadlineDays: d.minorRevisionDeadlineDays ?? 14, now: new Date(),
  });
  const consequence = summary && !hasSafety
    ? summary + '. Nếu tác giả bắt đầu sửa trước hạn, truyện sẽ được ẩn ngay lúc đó.' : summary;
  const partsComplete = markedCount > 0 && partRows.every(row => !markMissing(row));
  const canSubmitStoryOutcome = usableReason
    && (isRemove ? rejectReasons.length > 0 : partsComplete)
    && (!d.readingMediaOnly || scopeVerified);
  // Phòng hờ: backend hiện luôn trả mã cảnh / học liệu; gói cũ thiếu mã thì chỉ chỉ ra được các vị trí không cần mã.
  const lacksTargetIds = d.scenes.some(s => s.sceneId == null) || d.quizzes.some(q => q.id == null)
    || d.vocabulary.some(v => v.id == null) || (d.listening ?? []).some(it => it.id == null);
  // Phải nghe hết mọi đoạn âm thanh của truyện bị báo cáo rồi mới được quyết định.
  const audioKeys = d.scenes.flatMap(sc => sc.audioUrls.map((_, idx) => audioKey(sc.sceneIndex, idx)));
  const audioLeft = audioKeys.filter(k => !heard.has(k)).length;
  const locked = busy || claimBlocked;
  const decideLocked = locked || audioLeft > 0;
  const versionOptions = d.version
    ? [{ versionId: d.version.versionId, versionNo: d.version.versionNo }]
    : [];

  const submitDismiss = async () => {
    if (!usableReason || !readComplete || markedCount > 0) return;
    if (!(await confirmDialog('Bác báo cáo này? Truyện giữ nguyên trạng thái hiện tại và hồ sơ chuyển sang Đã bác báo cáo.'))) return;
    const trimmed = reason.trim();
    const ok = await act(
      () => moderationService.reportDecision(id, 'dismiss', trimmed),
      true,
    );
    if (ok) onDecision('Dismissed');
  };

  const submitStoryOutcome = async () => {
    if (d.readingMediaOnly && !scopeVerified) return;
    const trimmedReason = reason.trim();
    const checkedParts = isRemove ? null : validateChangeParts(partRows, partConfigs, partType => reportedTargetOptions(d, partType));
    const err = isRemove
      ? validateRejection({ reasons: rejectReasons, reason })
      : !trimmedReason ? 'Vui lòng nhập lý do quyết định.'
        : trimmedReason.length > 1000 ? 'Lý do quyết định tối đa 1.000 ký tự.'
          : checkedParts && !checkedParts.ok ? checkedParts.error : null;
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError('');
    const prompt = outcome === 'RequestEditAndResubmit'
      ? `Yêu cầu nhà sáng tạo chỉnh sửa và gửi lại? ${consequence ?? ''}`
      : 'Gỡ và khóa truyện này? Truyện sẽ ngừng hiển thị, bị khóa vĩnh viễn và hồ sơ liên quan được đóng.';
    if (!(await confirmDialog(prompt))) return;
    const trimmed = reason.trim();
    let info: DecisionInfo = {};
    const ok = await act(
      async () => {
        const res = await moderationService.reportStoryDecision(id, {
          outcome,
          ...(isRemove ? { violatedParts: [] } : { parts: checkedParts?.ok ? checkedParts.parts : [] }),
          targetVersionId: targetVersionId ?? d.version?.versionId ?? null,
          archiveReason: null,
          ...(isRemove && { rejectionReasons: rejectReasons }),
          reason: trimmed,
          ...(d.readingMediaOnly && { readingMediaOnlyVerified: scopeVerified }),
        });
        info = { keptPublic: res.data?.keptPublic === true, revisionDueAt: res.data?.revisionDueAt ?? null };
        return res;
      },
      true,
    );
    if (ok) onDecision(outcome === 'RemoveAndLock' ? 'Archived' : 'ChangesRequested', info);
  };

  return (
    <EditorialReviewSplit
      innerRef={riseRef}
      railMode="stacked"
      header={
        <ReviewPanelHeader item={item} queueItem={queueItem} message={message} sourceTag={`Báo cáo nội dung · ${REPORT_REASON[d.reason] ?? d.reason}`} />
      }
      left={<ReportedContentSection key={d.reportId} detail={d} disabled={claimBlocked} onAllViewedChange={onAllViewedChange}
        marks={partRows} onMarksChange={applyMarks} coverUrl={queueItem?.storyCoverUrl}
        heard={heard} onHeard={k => setHeard(prev => new Set(prev).add(k))} />}
      right={
        <>
          <div id="cr-sec-report" className="st-group mod-anchor-target">
            <b className="st-group-title">Báo cáo &amp; minh chứng</b>
            <div className="st-facts">
              <div><small>Lý do báo cáo</small><b>{REPORT_REASON[d.reason] ?? d.reason}</b></div>
              <div><small>Nguồn ghi nhận</small><b>{d.isReviewItem ? 'Rà soát nội bộ (ẩn danh)' : 'Báo cáo cộng đồng (ẩn danh)'}</b></div>
              {d.requestedByName?.trim() ? (
                <div><small>Người yêu cầu rà soát</small><b>{d.requestedByName}</b></div>
              ) : null}
              {story.authorName?.trim() ? (
                <div><small>Tác giả</small><b>{story.authorName}</b></div>
              ) : null}
              <div><small>Thời điểm báo cáo</small><b>{formatSubmittedAt(d.createdAt)}</b></div>
              <div><small>Trạng thái hồ sơ</small><b>{moderationStatusLabel('ContentReport', d.itemStatus)}</b></div>
            </div>

            <ModerationCallout label="Mô tả vấn đề" tone="warn">
              <p className="mod-pre">{d.description?.trim() || 'Không có mô tả chi tiết đi kèm báo cáo.'}</p>
            </ModerationCallout>

            {d.attachmentUrl?.trim() && (
              safeAttachment ? (
                <div className="st-quote">
                  <div className="row st-wrap">
                    <a className="btn btn-s" href={safeAttachment} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="ic" />Mở minh chứng đính kèm
                    </a>
                    <code className="sub">{safeAttachment}</code>
                  </div>
                </div>
              ) : (
                <div className="notice err" role="alert" data-inline-notice>
                  <span>Đường dẫn minh chứng không hợp lệ hoặc không thuộc HTTP(S), đã chặn mở liên kết.</span>
                </div>
              )
            )}

          </div>

          <div id="cr-sec-decision" className="st-group mod-anchor-target mod-decision-dock">
            <b className="st-group-title">Quyết định</b>
            {claimBlocked && (
              <div className="notice err" role="alert" data-inline-notice>
                <span>Phiên giữ hoặc trạng thái hồ sơ đã thay đổi. Nút quyết định đã bị khóa; ghi chú của bạn vẫn được giữ.</span>
              </div>
            )}
            <ModerationStoryOutcomeFields
              outcome={outcome}
              onOutcomeChange={(next) => { setOutcome(next); setValidationError(''); setScopeVerified(false); }}
              violatedParts={[]}
              onViolatedPartsChange={() => undefined}
              partsSlot={(
                <>
                  <div className="field" role="group" aria-label="Vị trí cần sửa">
                    <span className="lbl">Vị trí cần sửa ({markedCount})</span>
                    {markedCount === 0 ? (
                      <p className="sub">Chưa đánh dấu vị trí nào. Bấm “Đánh dấu lỗi” ở phần nội dung phía trên để chỉ ra chỗ cần sửa.</p>
                    ) : (
                      <div className="row st-wrap">
                        {partRows.map(row => {
                          const missing = markMissing(row);
                          return (
                            <button key={row.key} type="button" className="btn btn-s" title="Tới chỗ đã đánh dấu" onClick={() => jumpToMark(row)}>
                              {markLabel(row, d)}{row.severity === 'Safety' && ' · An toàn'}{missing && ` · ${missing}`}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  {markedCount > 0 && consequence && <p className="notice warn" data-inline-notice role="status">{consequence}</p>}
                  {lacksTargetIds && (
                    <p className="notice warn" role="status" data-inline-notice>
                      Gói báo cáo chưa kèm mã cảnh và học liệu nên tạm thời chỉ đánh dấu được Thông tin chung và Ảnh bìa.
                    </p>
                  )}
                </>
              )}
              versionOptions={versionOptions}
              targetVersionId={targetVersionId}
              onTargetVersionIdChange={(value) => { setTargetVersionId(value); setScopeVerified(false); }}
              rejectionReasons={{ value: rejectReasons, onChange: (next) => { setRejectReasons(next); setValidationError(''); setScopeVerified(false); } }}
              reason={reason}
              onReasonChange={(val) => { setReason(val); setValidationError(''); setScopeVerified(false); }}
              readOnlyReason={claimBlocked}
              disabled={locked}
              readingMediaOnlyVerification={d.readingMediaOnly ? { verified: scopeVerified, onChange: setScopeVerified } : undefined}
            />
            {markedCount > 0 && (
              <div className="notice row st-wrap" role="status" data-inline-notice>
                <span>
                  Đã đánh dấu {markedCount} vị trí cần sửa nên không bỏ qua báo cáo được.
                  {isRemove && ' Gỡ & khóa truyện sẽ không gửi kèm các vị trí này.'}
                </span>
                <button type="button" className="btn btn-s" disabled={locked} onClick={() => applyMarks([])}>Bỏ tất cả đánh dấu</button>
              </div>
            )}
            {validationError && <div className="notice err" role="alert" data-inline-notice>{validationError}</div>}
            {audioLeft > 0 && (
              <div className="notice warn" role="status" data-inline-notice>
                <Headphones className="ic" />Nghe hết âm thanh để mở nút quyết định (đã nghe {audioKeys.length - audioLeft}/{audioKeys.length})
              </div>
            )}
            {!readComplete && (
              <p className="sub">Bấm Xác nhận đã xem ở từng cảnh phía trên để mở nút Bỏ qua báo cáo.</p>
            )}
            <div className="row st-wrap">
              <button type="button" className="btn btn-ok" disabled={decideLocked || !usableReason || !readComplete || markedCount > 0} onClick={() => void submitDismiss()}>
                <Check className="ic" />Bỏ qua báo cáo
              </button>
              <button
                type="button"
                className={outcome === 'RemoveAndLock' ? 'btn btn-no' : 'btn btn-p'}
                disabled={decideLocked || !canSubmitStoryOutcome}
                onClick={() => void submitStoryOutcome()}
              >
                {outcome === 'RemoveAndLock' ? <Archive className="ic" /> : <Pencil className="ic" />}
                {outcome === 'RemoveAndLock' ? 'Gỡ truyện vi phạm & khóa' : 'Yêu cầu sửa & gửi lại'}
              </button>
            </div>
          </div>

          {story.scope === 'Creator' && story.storyId != null && (
            <details className="st-group" onToggle={(e) => setSavedInputOpen(e.currentTarget.open)}>
              <summary><b>Đánh giá đầu vào AI (Dùng lại ý tưởng)</b></summary>
              {savedInputOpen && <div style={{ marginTop: 10 }}><SavedInputReviewCard key={story.storyId} storyId={story.storyId} storyTitle={story.title} /></div>}
            </details>
          )}
        </>
      }
    />
  );
}

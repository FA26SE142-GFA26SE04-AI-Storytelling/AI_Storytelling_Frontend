'use client';
import { useCallback, useEffect, useState } from 'react';
import { Archive, Check, ExternalLink, Headphones, Pencil, RefreshCw } from 'lucide-react';
import { confirmDialog } from '@/app/lib/confirm';
import { useRiseIn } from '@/app/lib/motion';
import { moderationService } from '@/app/services/moderationService';
import type * as B from '@/app/types/backendContracts';
import type { QueueItem } from '@/app/types/staff';
import ModerationStoryOutcomeFields, {
  ARCHIVE_REASON_OPTIONS,
  validateModerationStoryOutcome,
  type ModerationStoryDecisionOutcome,
} from './ModerationStoryOutcomeFields';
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

/** Tài liệu 06 — Panel Báo cáo nội dung: Báo cáo & minh chứng, Nội dung bị báo cáo, Quyết định xử lý. */
export default function ContentReportReviewPanel({
  id,
  queueItem,
  onDecision,
}: {
  id: number;
  queueItem?: QueueItem;
  onDecision: (outcome?: 'Dismissed' | 'Archived' | 'ChangesRequested') => void;
}) {
  const { item, message, claimBlocked, busy, act, refresh } = useReviewItem(
    'ContentReport',
    id,
    () => onDecision(),
  );
  const riseRef = useRiseIn<HTMLDivElement>('.st-group', [id, item ? 1 : 0], { delay: 40, distance: 10 });
  const [reason, setReason] = useState('');
  const [outcome, setOutcome] = useState<ModerationStoryDecisionOutcome>('RemoveAndLock');
  const [violatedParts, setViolatedParts] = useState<B.ViolatedPart[]>([]);
  const [scopeVerified, setScopeVerified] = useState(false);
  const [targetVersionId, setTargetVersionId] = useState<number | null>(null);
  const [archiveReason, setArchiveReason] = useState<'SafetyConcern' | 'Copyright' | 'Inappropriate'>('SafetyConcern');
  const [validationError, setValidationError] = useState('');
  const [savedInputOpen, setSavedInputOpen] = useState(false);
  const [heard, setHeard] = useState<ReadonlySet<string>>(new Set());
  const [readComplete, setReadComplete] = useState(false);
  const onAllViewedChange = useCallback((v: boolean) => setReadComplete(v), []);

  useEffect(() => {
    setReason('');
    setOutcome('RemoveAndLock');
    setViolatedParts([]);
    setScopeVerified(false);
    setTargetVersionId(null);
    setArchiveReason('SafetyConcern');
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
  const story = d.story;
  const safeAttachment = safeHttpUrl(d.attachmentUrl);
  const usableReason = !!reason.trim();
  const canSubmitStoryOutcome = usableReason && violatedParts.length > 0 && (!d.readingMediaOnly || scopeVerified);
  // Phải nghe hết mọi đoạn âm thanh của truyện bị báo cáo rồi mới được quyết định.
  const audioKeys = d.scenes.flatMap(sc => sc.audioUrls.map((_, idx) => audioKey(sc.sceneIndex, idx)));
  const audioLeft = audioKeys.filter(k => !heard.has(k)).length;
  const locked = busy || claimBlocked;
  const decideLocked = locked || audioLeft > 0;
  const versionOptions = d.version
    ? [{ versionId: d.version.versionId, versionNo: d.version.versionNo }]
    : [];

  const submitDismiss = async () => {
    if (!usableReason || !readComplete) return;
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
    const err = validateModerationStoryOutcome({ violatedParts, reason });
    if (err) {
      setValidationError(err);
      return;
    }
    setValidationError('');
    const selectedLabel = ARCHIVE_REASON_OPTIONS.find(opt => opt.value === archiveReason)?.label ?? archiveReason;
    const prompt = outcome === 'RequestEditAndResubmit'
      ? 'Yêu cầu nhà sáng tạo chỉnh sửa & gửi lại? Truyện sẽ tạm ngừng hiển thị công khai (nếu đang đăng) cho tới khi bản chỉnh sửa được duyệt lại.'
      : `Gỡ truyện vi phạm & khóa (${selectedLabel})? Thao tác sẽ gỡ khỏi thư viện công khai, khóa chỉnh sửa vĩnh viễn và đóng hồ sơ liên quan.`;
    if (!(await confirmDialog(prompt))) return;
    const trimmed = reason.trim();
    const ok = await act(
      () => moderationService.reportStoryDecision(id, {
        outcome,
        violatedParts,
        targetVersionId: targetVersionId ?? d.version?.versionId ?? null,
        archiveReason: outcome === 'RemoveAndLock' ? archiveReason : null,
        reason: trimmed,
        ...(d.readingMediaOnly && { readingMediaOnlyVerified: scopeVerified }),
      }),
      true,
    );
    if (ok) onDecision(outcome === 'RemoveAndLock' ? 'Archived' : 'ChangesRequested');
  };

  return (
    <EditorialReviewSplit
      innerRef={riseRef}
      header={
        <ReviewPanelHeader item={item} queueItem={queueItem} message={message} sourceTag="Báo cáo nội dung" />
      }
      left={<ReportedContentSection key={d.reportId} detail={d} disabled={claimBlocked} onAllViewedChange={onAllViewedChange}
        heard={heard} onHeard={k => setHeard(prev => new Set(prev).add(k))} />}
      right={
        <>
          <div id="cr-sec-report" className="st-group mod-anchor-target">
            <b className="st-group-title">Báo cáo &amp; minh chứng</b>
            <div className="st-facts">
              <div><small>Mã báo cáo</small><b>#{d.reportId}</b></div>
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
              showArchiveReason
              violatedParts={violatedParts}
              onViolatedPartsChange={(parts) => { setViolatedParts(parts); setValidationError(''); setScopeVerified(false); }}
              versionOptions={versionOptions}
              targetVersionId={targetVersionId}
              onTargetVersionIdChange={(value) => { setTargetVersionId(value); setScopeVerified(false); }}
              archiveReason={archiveReason}
              onArchiveReasonChange={(value) => { setArchiveReason(value); setScopeVerified(false); }}
              reason={reason}
              onReasonChange={(val) => { setReason(val); setValidationError(''); setScopeVerified(false); }}
              readOnlyReason={claimBlocked}
              disabled={locked}
              readingMediaOnlyVerification={d.readingMediaOnly ? { verified: scopeVerified, onChange: setScopeVerified } : undefined}
            />
            {validationError && <div className="notice err" role="alert" data-inline-notice>{validationError}</div>}
            {audioLeft > 0 && (
              <div className="notice warn" role="status" data-inline-notice>
                <Headphones className="ic" />Nghe hết âm thanh để mở nút quyết định (đã nghe {audioKeys.length - audioLeft}/{audioKeys.length})
              </div>
            )}
            {!readComplete && (
              <p className="sub">Bấm Xác nhận đã xem ở từng cảnh bên trái để mở nút Bỏ qua báo cáo.</p>
            )}
            <div className="row st-wrap">
              <button type="button" className="btn btn-ok" disabled={decideLocked || !usableReason || !readComplete} onClick={() => void submitDismiss()}>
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

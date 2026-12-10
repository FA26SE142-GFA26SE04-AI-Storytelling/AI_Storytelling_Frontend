'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, CircleAlert, Lock, RotateCcw, ShieldCheck, Sparkles, Upload } from 'lucide-react';
import StepDone from '@/app/features/studio/StepDone';
import NarrationModePicker, { narrationModeField } from '@/app/features/studio/NarrationModePicker';
import type { NarrationMode } from '@/app/types/aiStory';
import { creatorPublicationService as service } from '@/app/services/creatorPublicationService';
import { notifyCreatorQuotaChanged } from '@/app/services/paymentService';
import { confirmDialog } from '@/app/lib/confirm';
import { matchedEvidence } from '@/app/features/story-workflow/moderationEvidence';
import { formatFlagCriterion, formatFlagName, formatFlagReason } from './moderationFlagDisplay';
import type { CreatorDraft } from '@/app/types/creator';
import type * as B from '@/app/types/backendContracts';

export function continuableSafetyZone(result: B.GrayZoneContentCheckDto | null, versionId: number | null) {
  if (!result || result.storyVersionId !== versionId || result.waitingForModeration) return null;
  return result.status === 'Safe' || result.status === 'GrayZone' ? result.status : null;
}

/** Ba mức kết quả kiểm tra nội dung của backend: Safe, GrayZone, HardBlock. */
const ZONE: Record<string, { tone: 'ok' | 'warn' | 'err'; title: string; advice: string }> = {
  Safe: { tone: 'ok', title: 'An toàn', advice: 'Nội dung qua kiểm tra. Bạn có thể tiếp tục.' },
  GrayZone: {
    tone: 'warn',
    title: 'Vùng xám',
    advice: 'Bạn có thể tiếp tục hoàn thiện truyện hoặc sửa nội dung và kiểm tra lại. Kiểm duyệt viên sẽ xem các điểm vùng xám khi bạn gửi duyệt xuất bản.',
  },
  HardBlock: {
    tone: 'err',
    title: 'Bị chặn',
    advice: 'Nội dung bị chặn do vi phạm quy tắc an toàn cho độ tuổi này. Hãy xem bằng chứng vi phạm bên dưới, quay lại Bước 1 sửa và lưu bản mới rồi kiểm tra lại.',
  },
};

/** Mã lỗi backend của bước kiểm tra và chốt; mã lạ giữ nguyên lời nhắn của API. */
const ERROR: Record<string, string> = {
  MODERATION_NOT_CONFIGURED: 'Máy chủ chưa bật kiểm duyệt nội dung bằng AI. Hãy báo quản trị viên.',
  CURRENT_SAVED_VERSION_REQUIRED: 'Bản này không còn là bản hiện tại. Tải lại trang rồi thử lại.',
  STALE_STORY_VERSION: 'Truyện vừa thay đổi ở nơi khác. Tải lại trang rồi thử lại.',
  CONTENT_MODERATION_CHECK_REQUIRED: 'Kết quả kiểm tra đã cũ. Hãy bấm Kiểm tra lại rồi chốt.',
  MANUAL_CONTENT_INCOMPLETE: 'Còn thiếu tên, nội dung, nguồn nội dung hoặc cam kết bản quyền ở bản đã lưu.',
  MANUAL_CONTENT_INVALID: 'Nội dung không hợp lệ (quá dài hoặc ngôn ngữ, độ tuổi không hỗ trợ).',
  MANUAL_LEARNING_REQUIRED: 'Cần hoàn thiện đủ gói học liệu cho phiên bản hiện tại trước khi chốt.',
  MANUAL_VOCABULARY_REQUIRED: 'Cần có ít nhất 5 từ vựng hợp lệ xuất hiện trong truyện trước khi chốt.',
  MANUAL_QUIZ_REQUIRED: 'Cần có ít nhất 3 câu hỏi đọc hiểu hợp lệ trước khi chốt.',
  MANUAL_LISTENING_REQUIRED: 'Cần sinh đủ bộ tương tác lúc nghe cho phiên bản hiện tại trước khi chốt.',
  LISTENING_PLAN_INFEASIBLE: 'Truyện chưa đủ đoạn hoặc nhân vật để tạo 5 tương tác lúc nghe.',
  INVALID_STORY_STATUS: 'Truyện không còn ở trạng thái bản nháp nên không chốt được.',
  MEDIA_JOB_ACTIVE: 'Đang có lượt tạo media chạy cho truyện này. Hãy chờ xong.',
  MEDIA_MODE_INVALID: 'Cách tạo media không hợp lệ. Tải lại trang rồi thử lại.',
  AUTHORING_ACCESS_REQUIRED: 'Bạn không có quyền với truyện này.',
};
const errorText = (message: string | undefined, fallback: string) => (message && ERROR[message.trim()]) || message || fallback;

/** Phần chốt nội dung + chọn cách tạo Tranh & Giọng đọc dùng chung cho cả truyện Chỉ đọc/nghe và Truyện học tập. */
export function CreatorManualConfirmSection({
  draft,
  disabled,
  missing,
  safetyPassed,
  readyToConfirm = true,
  blockingReason,
  onWorkingChange,
  onConfirmed,
  embedded = false,
}: {
  draft: CreatorDraft;
  disabled: boolean;
  missing: string[];
  safetyPassed: boolean;
  readyToConfirm?: boolean;
  blockingReason?: string | null;
  onWorkingChange: (value: boolean) => void;
  onConfirmed: (status: string) => void;
  embedded?: boolean;
}) {
  const versionId = draft.selectedVersionId;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, setPending] = useState<B.ConfirmManualContentRequest | null>(null);
  const [mediaMode, setMediaMode] = useState<'auto' | 'choose'>('auto');
  const [narrationMode, setNarrationMode] = useState<NarrationMode>('standard');
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { onWorkingChange(busy || !!pending); return () => onWorkingChange(false); }, [busy, pending, onWorkingChange]);

  const confirmed = draft.status !== 'Draft';
  const canConfirm = !confirmed && !!versionId && missing.length === 0 && safetyPassed && readyToConfirm;

  const confirm = async () => {
    if (busy || !versionId) return;
    if (!pending && !(await confirmDialog(mediaMode === 'auto'
      ? 'Chốt nội dung này? Sau khi chốt, AI sẽ tạo tranh và giọng đọc, bạn không sửa nội dung bản này được nữa.'
      : 'Chốt nội dung này? Sau khi chốt, bạn chọn tranh và giọng đọc cho từng phần ở bước tiếp theo, không sửa nội dung bản này được nữa.'))) return;
    const body = pending ?? { versionId, revisionToken: draft.revisionToken, mediaMode, ...narrationModeField(narrationMode) };
    setBusy(true); setNote(null);
    const r = await service.confirmManual(draft.storyId, body);
    if (!alive.current) return;
    setBusy(false);
    void notifyCreatorQuotaChanged();
    if (r.success && r.data && r.data.versionId === versionId) {
      setPending(null);
      setNote({ ok: true, text: body.mediaMode === 'choose' ? 'Đã chốt nội dung. Hãy chuyển sang bước chọn tranh và giọng đọc.' : 'Đã chốt nội dung. AI đang tạo tranh và giọng đọc.' });
      onConfirmed(r.data.status);
      return;
    }
    setPending(r.status === 0 || (r.status ?? 0) >= 500 ? body : null);
    setNote({ ok: false, text: errorText(r.message, 'Không chốt được nội dung.') });
  };

  return (
    <div className={embedded ? 'pa-step' : 'pa-step'}>
      <h4>{!embedded && <span className="pa-num">2</span>}Chốt nội dung và tạo tranh, giọng đọc</h4>
      <p className="sub">Chỉ chốt được khi kết quả kiểm tra an toàn là An toàn{readyToConfirm ? '.' : ' và đã đủ gói học liệu.'}</p>
      {note && <p className={`notice ${note.ok ? 'ok' : 'err'}`} role="status">{note.text}</p>}
      {blockingReason && !confirmed && <p className="notice warn" role="status">{blockingReason}</p>}
      <div className="seg" role="radiogroup" aria-label="Cách tạo tranh và giọng đọc" style={{ maxWidth: 420 }}>
        <button type="button" role="radio" aria-checked={mediaMode === 'auto'} className={mediaMode === 'auto' ? 'on' : ''} disabled={busy || !!pending || confirmed} onClick={() => setMediaMode('auto')} title="AI tạo mọi tranh và giọng đọc"><Sparkles className="ic" />AI tạo hết</button>
        <button type="button" role="radio" aria-checked={mediaMode === 'choose'} className={mediaMode === 'choose' ? 'on' : ''} disabled={busy || !!pending || confirmed} onClick={() => setMediaMode('choose')} title="Với từng tranh / đoạn: tải tệp của bạn lên hoặc nhờ AI tạo"><Upload className="ic" />Tự chọn từng phần</button>
      </div>
      <NarrationModePicker value={narrationMode} disabled={busy || !!pending || confirmed} onChange={setNarrationMode} />
      <div className="pa-actions">
        {pending
          ? <button className="btn btn-p" disabled={busy} onClick={() => void confirm()}><RotateCcw className="ic" />Thử lại</button>
          : <button className="btn btn-p" disabled={busy || disabled || !canConfirm} title={!safetyPassed ? 'Hãy kiểm tra an toàn nội dung trước' : undefined} onClick={() => void confirm()}><Lock className="ic" />Chốt nội dung</button>}
      </div>
    </div>
  );
}

function findingMatch(storyContent: string | null | undefined, f: B.GrayZoneCheckFindingDto) {
  if (!storyContent || !f.evidenceQuote) return null;
  const fromOffsets = matchedEvidence(storyContent, {
    flagId: '',
    kind: f.kind,
    name: f.name,
    criterionCode: f.criterionCode,
    reason: f.reason,
    evidenceQuote: f.evidenceQuote,
    contextNote: f.contextNote ?? '',
    startOffset: f.startOffset ?? null,
    endOffset: f.endOffset ?? null,
    resolved: false,
    resolvedReason: null,
  });
  if (fromOffsets) return fromOffsets;
  const idx = storyContent.indexOf(f.evidenceQuote);
  if (idx < 0) return null;
  return {
    before: storyContent.slice(Math.max(0, idx - 80), idx),
    quote: f.evidenceQuote,
    after: storyContent.slice(idx + f.evidenceQuote.length, idx + f.evidenceQuote.length + 80),
  };
}

/** Hiển thị kết quả kiểm tra an toàn kèm lý do chi tiết và bằng chứng vi phạm (dùng trực tiếp và trong unit test). */
export function CreatorCheckResultPanel({
  result,
  mode = 'check-and-confirm',
  storyContent,
  onEditContent,
}: {
  result: B.GrayZoneContentCheckDto;
  mode?: 'check-and-confirm' | 'check-only';
  storyContent?: string | null;
  onEditContent?: () => void;
}) {
  const meta = ZONE[result.status];
  if (!meta) return null;
  const showDetails = result.status !== 'Safe' || (result.findings?.length ?? 0) > 0;
  return (
    <>
      <div className={`notice ${meta.tone} gz-result`} role={meta.tone === 'err' ? 'alert' : 'status'} data-inline-notice>
        <div className="row st-wrap">
          <b>Kết quả: {meta.title}</b>
          {result.riskScore != null && <span className="pill draft">Điểm rủi ro: {result.riskScore}/100</span>}
        </div>
        <p>
          {result.status === 'GrayZone' && result.waitingForModeration
            ? 'Nội dung có dấu hiệu vùng xám và đang chờ kiểm duyệt viên xem xét. Bạn có thể xem bằng chứng bên dưới hoặc sửa lại nội dung rồi kiểm tra lại.'
            : result.status === 'Safe' && mode === 'check-only'
              ? 'Nội dung qua kiểm tra an toàn. Hãy sang bước 3 để tạo và duyệt gói học liệu AI.'
              : meta.advice}
        </p>
      </div>
      {showDetails && (
        <div className="gz-panel" aria-label="Chi tiết điểm vi phạm và bằng chứng">
          <div className="row st-wrap">
            <b className="gz-panel-title"><CircleAlert className="ic" />Chi tiết điểm vi phạm và bằng chứng</b>
            {onEditContent && result.status !== 'Safe' && (
              <button type="button" className="btn btn-g push" onClick={onEditContent}>
                <ArrowLeft className="ic" />Quay lại Bước 1 sửa nội dung
              </button>
            )}
          </div>
          {result.findings && result.findings.length > 0 ? (
            <ul className="gz-findings">
              {result.findings.map((f, index) => {
                const criterion = formatFlagCriterion(f.criterionCode);
                const location = formatFlagName(f.name, f.kind);
                const match = findingMatch(storyContent, f);
                return (
                  <li key={`${f.criterionCode}-${f.name}-${index}`} className="gz-finding">
                    <div className="row st-wrap gz-finding-head">
                      <b>{location}</b>
                      {criterion && <span className="pill wait">{criterion}</span>}
                    </div>
                    <p className="gz-reason">{formatFlagReason(f.reason)}</p>
                    {f.evidenceQuote && (
                      <blockquote className="gz-quote">“{f.evidenceQuote}”</blockquote>
                    )}
                    {match && (
                      <p className="gz-context">
                        <span className="sub">Ngữ cảnh trong truyện: </span>
                        {match.before}<mark className="gz-hl">{match.quote}</mark>{match.after}
                      </p>
                    )}
                    {f.contextNote && <p className="sub gz-note">{f.contextNote}</p>}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="sub gz-note">
              Hệ thống đánh dấu {meta.title.toLowerCase()} nhưng mô hình chưa trả trích dẫn cụ thể. Hãy quay lại Bước 1 rà soát các từ ngữ nhạy cảm, thiếu chuẩn mực hoặc chưa phù hợp độ tuổi rồi kiểm tra lại.
            </p>
          )}
        </div>
      )}
    </>
  );
}

/**
 * Bước 2 của truyện thủ công: Creator tự kiểm tra nội dung (`content/check`),
 * và chốt luôn nếu là truyện `reading_media_only` (`mode = 'check-and-confirm'`),
 * hoặc mở bước 3 Học liệu AI nếu là truyện `learning` (`mode = 'check-only'`).
 */
export default function CreatorContentCheck({
  draft,
  disabled,
  missing,
  mode = 'check-and-confirm',
  storyContent,
  onEditContent,
  onSafetyChange,
  onWorkingChange,
  onConfirmed,
}: {
  draft: CreatorDraft;
  disabled: boolean;
  /** Ô bắt buộc của bản đã lưu còn trống; backend từ chối chốt khi thiếu. */
  missing: string[];
  mode?: 'check-and-confirm' | 'check-only';
  storyContent?: string | null;
  onEditContent?: () => void;
  onSafetyChange?: (result: { versionId: number; zone: 'Safe' | 'GrayZone' } | null) => void;
  onWorkingChange: (value: boolean) => void;
  onConfirmed: (status: string) => void;
}) {
  const versionId = draft.selectedVersionId;
  const [zone, setZone] = useState<B.GrayZoneContentCheckDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { onWorkingChange(busy); return () => onWorkingChange(false); }, [busy, onWorkingChange]);

  const confirmed = draft.status !== 'Draft';
  const result = zone && zone.storyVersionId === versionId ? zone : null;
  const meta = result ? ZONE[result.status] : null;
  const acceptedZone = continuableSafetyZone(result, versionId);
  const safetyPassed = confirmed || acceptedZone !== null;

  useEffect(() => {
    onSafetyChange?.(acceptedZone && versionId ? { versionId, zone: acceptedZone } : null);
  }, [acceptedZone, onSafetyChange, versionId]);

  const check = async () => {
    if (busy || !versionId) return;
    setBusy(true); setNote(null); setZone(null);
    const r = await service.check(draft.storyId, versionId);
    if (!alive.current) return;
    setBusy(false);
    if (r.success && r.data) setZone(r.data); else setNote({ ok: false, text: errorText(r.message, 'Không kiểm tra được nội dung.') });
  };

  return (
    <section className="pa-card" aria-label={mode === 'check-only' ? 'Kiểm tra an toàn nội dung' : 'Kiểm tra và chốt nội dung'}>
      <div className="pa-head"><h3><span className="pa-num">2</span>{mode === 'check-only' ? 'Kiểm tra an toàn nội dung' : 'Kiểm tra và chốt nội dung'}</h3></div>
      {note && <p className={`notice ${note.ok ? 'ok' : 'err'}`} role="status">{note.text}</p>}

      {confirmed
        ? <StepDone />
        : <>
          {missing.length > 0 && <p className="notice warn" role="status" data-inline-notice>Còn thiếu: {missing.join(', ')}. Quay lại bước 1 điền đủ rồi lưu.</p>}

          <div className="pa-step">
            <h4><span className="pa-num">1</span>Tự kiểm tra nội dung</h4>
            <p className="sub">AI đánh giá truyện theo độ tuổi: An toàn, Vùng xám hoặc Bị chặn.</p>
            {result && (
              <CreatorCheckResultPanel
                result={result}
                mode={mode}
                storyContent={storyContent}
                onEditContent={onEditContent}
              />
            )}
            <div className="pa-actions">
              <button className="btn btn-s" disabled={busy || disabled || !versionId} onClick={() => void check()}><ShieldCheck className="ic" />{busy ? 'Đang kiểm tra…' : result ? 'Kiểm tra lại' : 'Kiểm tra'}</button>
              {result && meta && <span className={`pill ${meta.tone === 'ok' ? 'ok' : meta.tone === 'warn' ? 'wait' : 'flag'}`}>Kết quả: {meta.title}</span>}
            </div>
          </div>

          {mode === 'check-and-confirm' && (
            <CreatorManualConfirmSection
              draft={draft}
              disabled={disabled}
              missing={missing}
              safetyPassed={safetyPassed}
              onWorkingChange={onWorkingChange}
              onConfirmed={onConfirmed}
            />
          )}
        </>}
    </section>
  );
}

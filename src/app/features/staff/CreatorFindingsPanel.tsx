'use client';

import FindingAiFixCard, { hasAiFixDraft, supportsAiFix } from './FindingAiFix';
import FindingImageFixCard, { SceneImageCompare, type SceneImages } from './FindingImageFix';
import FindingChangesDialog from './FindingChangesDialog';
import { confirmDialog } from '@/app/lib/confirm';
import { SeverityBadge, sortSafetyFirst, RevisionDueBanner, START_REVISION_WARNING } from './findingSeverity';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, FilePen, ListChecks, RefreshCw } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import Select from '@/app/components/Select';
import { showToast } from '@/app/lib/toast';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import { creatorService } from '@/app/services/creatorService';
import type * as B from '@/app/types/backendContracts';
import type { CreatorVersion } from '@/app/types/creator';
import type { SafetyHighlightRange } from '@/app/features/story-workflow/safetyWarnings';
import { FindingPreview, FindingResponseSummary, findingLocationLabel } from './FindingVerdictsSection';
import { fmt } from './ui';

type Draft = { response: B.FindingCreatorResponse | null; text: string };

const RESPONSES: ReadonlyArray<{ value: B.FindingCreatorResponse; label: string; tone: string }> = [
  { value: 'Fixed', label: 'Đã sửa', tone: 'is-fixed' },
  { value: 'Explained', label: 'Giải trình', tone: 'is-explained' },
];

const draftOf = (finding: B.ModerationFindingDto): Draft => ({ response: finding.creatorResponse, text: finding.creatorResponseText ?? '' });

/** Phản hồi hợp lệ: chọn Đã sửa (lời nhắn tùy chọn) hoặc Giải trình (bắt buộc có nội dung, tối đa 1.000 ký tự). */
export function canSaveFindingResponse(draft: Draft): boolean {
  if (!draft.response) return false;
  const text = draft.text.trim();
  return text.length <= 1000 && (draft.response === 'Fixed' || text.length > 0);
}

/** Lý do cho biết bản sửa chưa tới lúc sửa tranh; các lý do khác thì người viết vẫn thay tranh tay được. */
const IMAGE_NOT_YET = ['AI_FIX_MEDIA_NOT_READY', 'AI_FIX_REVISION_REQUIRED'];

/** Tranh và giọng đọc sửa ở bước 7: chưa tới đó thì chưa được khai "Đã sửa" (vẫn giải trình được). */
export function canMarkFixed(partType: string, contentStep: boolean, imageBlocked: string | null = null): boolean {
  if (partType !== 'scene_image' && partType !== 'scene_audio') return true;
  return !contentStep && !IMAGE_NOT_YET.includes(imageBlocked ?? '');
}

const isDirty = (finding: B.ModerationFindingDto, draft: Draft) =>
  draft.response !== finding.creatorResponse || draft.text.trim() !== (finding.creatorResponseText ?? '').trim();

/** Mục đầu tiên (theo thứ tự hiện trong hộp) chưa lưu phản hồi; null = đã phản hồi đủ. */
export const firstOpenFindingId = (findings: readonly B.ModerationFindingDto[]): number | null =>
  sortSafetyFirst([...findings]).find(f => !f.creatorResponse)?.id ?? null;

/**
 * Kéo hộp tới chỗ bấm phản hồi của mục `targetId`. Ảnh phía trên tải xong làm nội dung bị đẩy đi nên giữ vị trí
 * cho tới khi người dùng tự cuộn, bấm hoặc gõ phím.
 */
function useScrollToFinding(targetId: number | null) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = list.current;
    const target = targetId === null ? null : box?.querySelector(`[data-respond="${targetId}"]`);
    if (!box || !target) return;
    const go = () => target.scrollIntoView({ block: 'center' });
    const observer = new ResizeObserver(go);
    const stop = () => observer.disconnect();
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
    observer.observe(box);
    events.forEach(name => window.addEventListener(name, stop, { passive: true }));
    go();
    return () => { stop(); events.forEach(name => window.removeEventListener(name, stop)); };
  }, [targetId]);
  return list;
}

/** Lời nhắc xác nhận từng mục: sửa xong mà chưa bấm "Đã sửa" và "Lưu phản hồi" thì mục đó vẫn tính là chưa phản hồi. */
export function confirmReminder(finding: B.ModerationFindingDto, draft: Draft, fixable: boolean, imageChanged = false): string | null {
  if (draft.response) return isDirty(finding, draft) ? 'Chưa lưu. Bấm “Lưu phản hồi” để xác nhận mục này.' : null;
  if (!fixable) return null;
  return imageChanged
    ? 'Cảnh này đã có tranh mới nhưng bạn chưa xác nhận. Xem lại tranh, rồi bấm “Đã sửa” và “Lưu phản hồi”.'
    : 'Sửa xong, bạn cần bấm “Đã sửa” rồi “Lưu phản hồi” để xác nhận. Nếu không sửa, chọn “Giải trình”.';
}

/**
 * Các mục lỗi của lần yêu cầu sửa mới nhất: Creator xem vị trí và nội dung bị đánh dấu rồi phản hồi từng mục (Đã sửa / Giải trình).
 * Sửa lại được tới khi gửi duyệt lại; `locked` (đã có yêu cầu duyệt đang mở) hoặc backend trả 409 thì danh sách chỉ đọc.
 */
export default function CreatorFindingsPanel({ storyId, locked = false, hasDraft = false, contentStep = false, focusOpen = false, allowAiSuggestions = true, onChanged }: { storyId: number; /** false: không có gợi ý sửa bằng AI (phụ huynh). */ allowAiSuggestions?: boolean; hasDraft?: boolean; locked?: boolean; contentStep?: boolean; /** Kéo tới và viền nổi mục đầu tiên chưa phản hồi; lưu xong thì sang mục kế. */ focusOpen?: boolean; onChanged?: () => void }) {
  const [imageBlocked, setImageBlocked] = useState<Record<number, string | null>>({});
  const [sceneImages, setSceneImages] = useState<Record<number, SceneImages>>({});
  const [findings, setFindings] = useState<B.ModerationFindingDto[] | null>(null);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [error, setError] = useState('');
  const [lockedByConflict, setLockedByConflict] = useState(false);
  const readOnly = locked || lockedByConflict;
  const [savingId, setSavingId] = useState<number | null>(null);
  const focusId = focusOpen && !readOnly && findings ? firstOpenFindingId(findings) : null;
  const listRef = useScrollToFinding(focusId);
  // Áp dụng xong, khung so sánh gợi ý biến mất làm nội dung tụt đi: giữ nút "Lưu phản hồi" của mục đó trước mắt.
  const [applied, setApplied] = useState<{ id: number } | null>(null);
  useLayoutEffect(() => {
    if (applied) listRef.current?.querySelector(`[data-respond="${applied.id}"]`)?.scrollIntoView({ block: 'center' });
  }, [applied, listRef]);

  const load = useCallback(async (signal?: AbortSignal) => {
    const r = await creatorPublicationService.findings(storyId, signal);
    if (signal?.aborted) return;
    if (!r.success || !r.data) { setError(r.message || 'Không tải được các mục cần sửa.'); return; }
    setError('');
    setFindings(r.data);
    setDrafts(Object.fromEntries(r.data.map(f => [f.id, draftOf(f)])));
  }, [storyId]);

  useEffect(() => {
    const controller = new AbortController();
    setFindings(null);
    setLockedByConflict(false);
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const save = async (finding: B.ModerationFindingDto) => {
    const draft = drafts[finding.id];
    if (!draft?.response || savingId !== null || !canSaveFindingResponse(draft)) return;
    setSavingId(finding.id);
    const r = await creatorPublicationService.respondFinding(storyId, finding.id, { response: draft.response, text: draft.text.trim() || null });
    setSavingId(null);
    if (r.success && r.data) {
      const saved = r.data;
      setFindings(cur => cur?.map(f => (f.id === saved.id ? saved : f)) ?? cur);
      setDrafts(cur => ({ ...cur, [saved.id]: draftOf(saved) }));
      showToast('Đã lưu phản hồi.', 'ok');
      onChanged?.();
      return;
    }
    showToast(r.message || 'Không lưu được phản hồi.', 'err');
    // 409: truyện đã gửi duyệt lại hoặc mục không còn thuộc vòng mới nhất, không sửa phản hồi được nữa.
    if (r.status === 409) { setLockedByConflict(true); void load(); onChanged?.(); }
  };

  if (error) {
    return (
      <div className="notice err" role="alert" data-inline-notice>
        <span>{error}</span>
        <button type="button" className="btn btn-s" onClick={() => void load()}><RefreshCw className="ic" />Tải lại</button>
      </div>
    );
  }
  if (!findings) return <p className="sub" role="status">Đang tải các mục cần sửa…</p>;
  if (findings.length === 0) return <p className="sub" role="status">Không có mục nào cần phản hồi.</p>;

  const answered = findings.filter(f => f.creatorResponse).length;
  return (
    <div className="st-findings" ref={listRef}>
      <p className="sub" role="status">
        Đã phản hồi {answered}/{findings.length} mục.{readOnly ? '' : ' Cần phản hồi đủ mọi mục mới gửi duyệt lại được.'}
      </p>
      {hasDraft && <FindingChangesDialog storyId={storyId} findings={findings} />}
      {readOnly && (
        <p className="notice warn" role="status" data-inline-notice>
          Truyện đã được gửi duyệt lại nên phản hồi không sửa được nữa.
        </p>
      )}
      {sortSafetyFirst(findings).map(finding => {
        const draft = drafts[finding.id] ?? draftOf(finding);
        const dirty = isDirty(finding, draft);
        const fixable = canMarkFixed(finding.partType, contentStep, imageBlocked[finding.id]);
        const blockedFixed = !fixable && draft.response === 'Fixed';
        const current = sceneImages[finding.id];
        const reminder = confirmReminder(finding, draft, fixable, current?.changed);
        return (
          <div className={`st-finding${focusId === finding.id ? ' st-finding-todo' : ''}`} key={finding.id}>
            <span className="pill flag">{findingLocationLabel(finding)}</span>
            {current?.changed ? <SceneImageCompare finding={finding} current={current} /> : <FindingPreview finding={finding} />}
            <SeverityBadge severity={finding.severity} reasons={finding.safetyReasons} />
            <p className="mod-pre"><b>Kiểm duyệt viên ghi chú:</b> {finding.note}</p>
            {readOnly ? <FindingResponseSummary finding={finding} /> : (
              <>
                {allowAiSuggestions && finding.partType === 'scene_image' && <FindingImageFixCard storyId={storyId} finding={finding} onStarted={onChanged}
                  onImages={images => setSceneImages(cur => ({ ...cur, [finding.id]: images }))}
                  onBlocked={reason => setImageBlocked(cur => ({ ...cur, [finding.id]: reason }))} />}
                {allowAiSuggestions && supportsAiFix(finding.partType) && (
                  <FindingAiFixCard
                    storyId={storyId} hasDraft={hasDraft}
                    finding={finding}
                    onApplied={() => {
                      setDrafts(cur => (cur[finding.id]?.response ? cur : { ...cur, [finding.id]: { ...(cur[finding.id] ?? draft), response: 'Fixed' } }));
                      setApplied({ id: finding.id });
                    }}
                  />
                )}
                {reminder && <p className="notice warn" role="status" data-inline-notice>{reminder}</p>}
                <div className="seg st-respond" role="radiogroup" data-respond={finding.id} aria-label={`Phản hồi cho ${findingLocationLabel(finding)}`}>
                  {RESPONSES.map(option => (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={draft.response === option.value}
                      className={draft.response === option.value ? `on ${option.tone}` : ''}
                      disabled={savingId !== null || (option.value === 'Fixed' && !fixable)}
                      onClick={() => setDrafts(cur => ({ ...cur, [finding.id]: { ...draft, response: option.value } }))}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                {!fixable && <p className="sub">“Đã sửa” chọn được ở bước {allowAiSuggestions ? '7 “Tranh & giọng đọc”' : '“Tranh và giọng đọc”'}, khi đã có tranh và giọng đọc cho bản sửa.</p>}
                {draft.response && (
                  <label className="field">
                    <span className="lbl">
                      {draft.response === 'Explained' ? 'Lời giải trình (bắt buộc)' : 'Ghi chú thêm (không bắt buộc)'}{' '}
                      <span className="st-review-meta">({draft.text.length}/1000)</span>
                    </span>
                    <textarea
                      className="inp"
                      rows={2}
                      maxLength={1000}
                      disabled={savingId !== null}
                      value={draft.text}
                      onChange={event => setDrafts(cur => ({ ...cur, [finding.id]: { ...draft, text: event.target.value } }))}
                    />
                  </label>
                )}
                {dirty && (
                  <div className="row st-wrap">
                    <button type="button" className="btn btn-p" disabled={savingId !== null || blockedFixed || !canSaveFindingResponse(draft)} onClick={() => void save(finding)}>
                      <Check className="ic" />{savingId === finding.id ? 'Đang lưu…' : 'Lưu phản hồi'}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Hộp "Các mục cần sửa". Nơi gọi làm mới trạng thái khi đóng hộp; làm mới ngay sau mỗi lần lưu sẽ khiến thẻ tóm tắt biến mất giữa chừng. */
export function CreatorFindingsDialog({ publication, storyId, locked = false, contentStep = false, beforeConfirm = false, allowAiSuggestions = true, onClose }: {
  allowAiSuggestions?: boolean;
  publication?: B.CreatorPublicationStatus | null;
  storyId: number;
  locked?: boolean;
  contentStep?: boolean;
  /** Mở do bấm Xác nhận gói media khi còn mục chưa phản hồi: nói rõ lý do và kéo tới mục đó. */
  beforeConfirm?: boolean;
  onClose: () => void;
}) {
  return (
    <Dialog title="Các mục cần sửa" wide className="st-dlg" onClose={onClose}>
      {beforeConfirm && (
        <p className="notice warn" role="alert" data-inline-notice>
          Chưa xác nhận gói media được vì còn mục chưa phản hồi. Với mỗi mục, bấm “Đã sửa” hoặc “Giải trình” rồi “Lưu phản hồi”, sau đó đóng hộp này và bấm Xác nhận gói media lại.
        </p>
      )}
      <CreatorFindingsPanel hasDraft={hasAiFixDraft(publication)} storyId={storyId} locked={locked} contentStep={contentStep} focusOpen={beforeConfirm} allowAiSuggestions={allowAiSuggestions} />
    </Dialog>
  );
}

/** Thẻ tóm tắt "Đã phản hồi x/y" kèm nút mở danh sách mục lỗi trong popup; không hiện khi lần yêu cầu sửa gần nhất không có mục lỗi. */
export function CreatorFindingsEntry({ publication, revisionDueAt, isPublished, expired, storyId, findingCount, answeredFindingCount, locked = false, contentStep = false, allowAiSuggestions = true, onChanged }: {
  allowAiSuggestions?: boolean;
  publication?: B.CreatorPublicationStatus | null;
  revisionDueAt?: string | null;
  isPublished?: boolean;
  expired?: boolean;
  storyId: number;
  findingCount?: number;
  answeredFindingCount?: number;
  /** Truyện đã gửi duyệt lại (đang có yêu cầu duyệt mở): phản hồi bị khóa, chỉ xem. */
  locked?: boolean;
  /** Đang ở bước Duyệt nội dung (bước 6): chưa sửa được tranh, giọng đọc. */
  contentStep?: boolean;
  onChanged?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const total = findingCount ?? 0;
  if (total <= 0) return null;
  const answered = answeredFindingCount ?? 0;
  return (
    <>
      <RevisionDueBanner revisionDueAt={revisionDueAt} isPublished={!!isPublished} expired={expired} />
      <div className={`notice ${locked || answered >= total ? 'ok' : 'warn'}`} role="status" data-inline-notice>
        <span>
          Kiểm duyệt viên chỉ ra {total} vị trí cần sửa. Đã phản hồi {answered}/{total}.
          {locked ? ' Truyện đã được gửi duyệt lại nên phản hồi đã bị khóa.' : answered < total ? ' Sửa xong, bạn cần mở từng mục, bấm “Đã sửa” rồi “Lưu phản hồi” để xác nhận. Đủ mọi mục mới gửi duyệt lại được.' : ''}
        </span>
        <button type="button" className="btn btn-s" onClick={() => setOpen(true)}><ListChecks className="ic" />{locked ? 'Xem phản hồi' : 'Xem và phản hồi'}</button>
      </div>
      {open && (
        <CreatorFindingsDialog publication={publication} storyId={storyId} locked={locked} contentStep={contentStep} allowAiSuggestions={allowAiSuggestions} onClose={() => { setOpen(false); onChanged?.(); }} />
      )}
    </>
  );
}

export type FindingTab = 'story' | 'vocabulary' | 'quiz' | 'listening';

/** Tab ở bước Duyệt sửa được loại phần này; null = phần thuộc tranh, giọng đọc hoặc ảnh bìa, sửa ở bước sau. */
const FINDING_TABS: Record<string, FindingTab> = { scene_text: 'story', metadata: 'story', vocabulary: 'vocabulary', quiz: 'quiz', listening: 'listening' };
export const findingTab = (partType: string): FindingTab | null => FINDING_TABS[partType] ?? null;

/** Các tab còn mục Kiểm duyệt viên yêu cầu sửa mà người viết chưa trả lời (Đã sửa / Giải thích). */
export const openFindingTabs = (findings: readonly B.ModerationFindingDto[]) =>
  new Set(findings.filter(f => !f.creatorResponse).map(f => findingTab(f.partType)).filter(tab => tab !== null));

export const findingMarkTitle = (finding: B.ModerationFindingDto) => `Kiểm duyệt viên: ${finding.note}`;

/** Đoạn chữ bị đánh dấu còn nguyên trong bản thảo (ưu tiên câu được trích, không có thì cả đoạn của cảnh). Đã sửa thì không tô nữa. */
export function findingHighlightRanges(content: string, findings: readonly B.ModerationFindingDto[]): SafetyHighlightRange[] {
  return findings.filter(f => f.partType === 'scene_text').flatMap(f => {
    const marked = f.quote || f.snapshot?.quote || f.snapshot?.sceneText;
    if (typeof marked !== 'string') return [];
    return marked.split(/\n+/).map(line => line.trim()).filter(Boolean).flatMap(line => {
      const start = content.indexOf(line);
      return start < 0 ? [] : [{ start, endExclusive: start + line.length, reasons: [findingMarkTitle(f)] }];
    });
  });
}

/** Các mục của lần yêu cầu sửa mới nhất, để bước Duyệt tô đúng chỗ. Lỗi tải thì để trống: nút "Xem và phản hồi" tự báo lỗi. */
export function useRevisionFindings(storyId: number, enabled: boolean) {
  const [findings, setFindings] = useState<B.ModerationFindingDto[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void creatorPublicationService.findings(storyId, controller.signal).then(r => {
      if (!controller.signal.aborted && r.success && r.data) setFindings(r.data);
    });
    return () => controller.abort();
  }, [storyId, enabled]);
  return enabled ? findings : [];
}

/** Khối đầu cột phải của bước Duyệt: Kiểm duyệt viên yêu cầu sửa gì, ở đâu. */
export function CreatorRevisionGuide({ storyId, publication, findings, locked, allowAiSuggestions = true, onShow, onChanged }: {
  allowAiSuggestions?: boolean;
  storyId: number;
  publication: B.CreatorPublicationStatus;
  findings: readonly B.ModerationFindingDto[];
  locked?: boolean;
  onShow: (tab: FindingTab, finding: B.ModerationFindingDto) => void;
  onChanged?: () => void;
}) {
  const reason = publication.latestDecisionReason?.trim();
  return (
    <div className="sec">
      <div className="sec-h">Kiểm duyệt viên yêu cầu sửa</div>
      {reason && <p className="sub mod-pre">{reason}</p>}
      {sortSafetyFirst([...findings]).map(finding => {
        const tab = findingTab(finding.partType);
        const answered = RESPONSES.find(r => r.value === finding.creatorResponse);
        const tone = !answered ? 'flag' : answered.value === 'Fixed' ? 'ok' : 'wait';
        return (
          <div className="st-finding" key={finding.id}>
            <span className={`pill ${tone}`}>{findingLocationLabel(finding)}</span>
            {answered && <span className={`pill ${tone}`}><Check className="ic" />{answered.label}</span>}
            <p className="mod-pre">{finding.note}</p>
            {tab ? <button type="button" className="btn btn-s" onClick={() => onShow(tab, finding)}>{answered ? 'Xem lại' : 'Xem chỗ cần sửa'}</button> : (
              <>
                <FindingPreview finding={finding} />
                {!answered && <p className="sub">{finding.partType === 'cover' ? 'Ảnh bìa chọn lại khi gửi duyệt.' : allowAiSuggestions ? 'Sửa ở bước 7 “Tranh & giọng đọc”, sau khi xác nhận nội dung.' : 'Sửa ở bước “Tranh và giọng đọc”, sau khi chốt nội dung.'}</p>}
              </>
            )}
          </div>
        );
      })}
      <CreatorFindingsEntry publication={publication} storyId={storyId} locked={locked} onChanged={onChanged} contentStep allowAiSuggestions={allowAiSuggestions}
        revisionDueAt={publication.revisionDueAt} isPublished={publication.isPublished} expired={publication.revisionExpiredUnpublished}
        findingCount={publication.findingCount} answeredFindingCount={publication.answeredFindingCount} />
    </div>
  );
}

/** Chọn phiên bản làm bản gốc khi tạo bản chỉnh sửa (mặc định là phiên bản hiện tại hoặc phiên bản bị yêu cầu sửa). */
export function RevisionBaseDialog({ unpublish = false, storyId, defaultVersionId, busy = false, onClose, onConfirm }: {
  unpublish?: boolean;
  storyId: number;
  defaultVersionId: number;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (sourceVersionId: number) => void;
}) {
  const [versions, setVersions] = useState<CreatorVersion[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [picked, setPicked] = useState(String(defaultVersionId));

  useEffect(() => {
    let alive = true;
    void creatorService.versions(storyId).then(r => {
      if (!alive) return;
      if (r.ok && r.data) setVersions([...r.data].sort((a, b) => b.versionNo - a.versionNo));
      else setLoadError(r.message || 'Không tải được danh sách phiên bản.');
    });
    return () => { alive = false; };
  }, [storyId]);

  const options = (versions ?? []).map(v => ({
    value: String(v.versionId),
    label: `Phiên bản V${v.versionNo} · ${fmt(v.createdAt)}${v.versionId === defaultVersionId ? ' (đang chọn)' : ''}`,
  }));
  const known = options.some(o => o.value === picked);
  return (
    <Dialog title="Tạo bản chỉnh sửa mới?" className="st-dlg st-change-dlg" onClose={() => { if (!busy) onClose(); }}>
      <div className="st-form">
        <p className="sub">
          Nội dung và học liệu của bản gốc được sao chép sang bản mới. Bản cũ cùng media được giữ nguyên trong lịch sử; bạn cần chuẩn bị media riêng cho bản mới.
        </p>
        <div className="field">
          <span className="lbl">Phiên bản làm bản gốc</span>
          {versions === null && !loadError ? <p className="sub" role="status">Đang tải các phiên bản…</p> : options.length > 0 ? (
            <Select<string> portal ariaLabel="Phiên bản làm bản gốc" disabled={busy} value={known ? picked : ''} placeholder="Chọn…" options={options} onChange={setPicked} />
          ) : (
            <p className="notice warn" role="status" data-inline-notice>{loadError || 'Chưa có danh sách phiên bản.'} Sẽ dùng phiên bản đang chọn.</p>
          )}
        </div>
        <div className="row st-wrap" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-g" disabled={busy} onClick={onClose}>Huỷ</button>
          <button type="button" className="btn btn-p" disabled={busy || !Number(picked)} onClick={async () => {
            if (unpublish && !(await confirmDialog(START_REVISION_WARNING))) return;
            onConfirm(Number(picked));
          }}>
            <FilePen className="ic" />{busy ? 'Đang tạo…' : unpublish ? 'Bắt đầu sửa' : 'Tạo bản chỉnh sửa'}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

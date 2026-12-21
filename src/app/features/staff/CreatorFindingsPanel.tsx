'use client';

import FindingAiFixCard, { hasAiFixDraft, supportsAiFix } from './FindingAiFix';
import FindingImageFixCard from './FindingImageFix';
import FindingChangesDialog from './FindingChangesDialog';
import { confirmDialog } from '@/app/lib/confirm';
import { SeverityBadge, sortSafetyFirst, RevisionDueBanner, START_REVISION_WARNING } from './findingSeverity';
import { useCallback, useEffect, useState } from 'react';
import { Check, FilePen, ListChecks, RefreshCw } from 'lucide-react';
import Dialog from '@/app/components/Dialog';
import Select from '@/app/components/Select';
import { showToast } from '@/app/lib/toast';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import { creatorService } from '@/app/services/creatorService';
import type * as B from '@/app/types/backendContracts';
import type { CreatorVersion } from '@/app/types/creator';
import { FindingPreview, FindingResponseSummary, findingLocationLabel } from './FindingVerdictsSection';
import { fmt } from './ui';

type Draft = { response: B.FindingCreatorResponse | null; text: string };

const RESPONSES: ReadonlyArray<{ value: B.FindingCreatorResponse; label: string }> = [
  { value: 'Fixed', label: 'Đã sửa' },
  { value: 'Explained', label: 'Giải trình' },
];

const draftOf = (finding: B.ModerationFindingDto): Draft => ({ response: finding.creatorResponse, text: finding.creatorResponseText ?? '' });

/** Phản hồi hợp lệ: chọn Đã sửa (lời nhắn tùy chọn) hoặc Giải trình (bắt buộc có nội dung, tối đa 1.000 ký tự). */
export function canSaveFindingResponse(draft: Draft): boolean {
  if (!draft.response) return false;
  const text = draft.text.trim();
  return text.length <= 1000 && (draft.response === 'Fixed' || text.length > 0);
}

const isDirty = (finding: B.ModerationFindingDto, draft: Draft) =>
  draft.response !== finding.creatorResponse || draft.text.trim() !== (finding.creatorResponseText ?? '').trim();

/**
 * Các mục lỗi của lần yêu cầu sửa mới nhất: Creator xem vị trí và nội dung bị đánh dấu rồi phản hồi từng mục (Đã sửa / Giải trình).
 * Sửa lại được tới khi gửi duyệt lại; `locked` (đã có yêu cầu duyệt đang mở) hoặc backend trả 409 thì danh sách chỉ đọc.
 */
export default function CreatorFindingsPanel({ storyId, locked = false, hasDraft = false, onChanged }: { storyId: number; hasDraft?: boolean; locked?: boolean; onChanged?: () => void }) {
  const [findings, setFindings] = useState<B.ModerationFindingDto[] | null>(null);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [error, setError] = useState('');
  const [lockedByConflict, setLockedByConflict] = useState(false);
  const readOnly = locked || lockedByConflict;
  const [savingId, setSavingId] = useState<number | null>(null);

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
    <div className="st-findings">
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
        return (
          <div className="st-finding" key={finding.id}>
            <span className="pill flag">{findingLocationLabel(finding)}</span>
            <FindingPreview finding={finding} />
            <SeverityBadge severity={finding.severity} reasons={finding.safetyReasons} />
            <p className="mod-pre"><b>Kiểm duyệt viên ghi chú:</b> {finding.note}</p>
            {readOnly ? <FindingResponseSummary finding={finding} /> : (
              <>
                {finding.partType === 'scene_image' && <FindingImageFixCard storyId={storyId} finding={finding} onStarted={onChanged} />}
                {supportsAiFix(finding.partType) && (
                  <FindingAiFixCard
                    storyId={storyId} hasDraft={hasDraft}
                    finding={finding}
                    onApplied={() => setDrafts(cur => (cur[finding.id]?.response ? cur : { ...cur, [finding.id]: { ...(cur[finding.id] ?? draft), response: 'Fixed' } }))}
                  />
                )}
                <div className="seg" role="radiogroup" aria-label={`Phản hồi cho ${findingLocationLabel(finding)}`}>
                  {RESPONSES.map(option => (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={draft.response === option.value}
                      className={draft.response === option.value ? 'on' : ''}
                      disabled={savingId !== null}
                      onClick={() => setDrafts(cur => ({ ...cur, [finding.id]: { ...draft, response: option.value } }))}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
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
                    <button type="button" className="btn btn-p" disabled={savingId !== null || !canSaveFindingResponse(draft)} onClick={() => void save(finding)}>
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

/** Thẻ tóm tắt "Đã phản hồi x/y" kèm nút mở danh sách mục lỗi trong popup; không hiện khi lần yêu cầu sửa gần nhất không có mục lỗi. */
export function CreatorFindingsEntry({ publication, revisionDueAt, isPublished, expired, storyId, findingCount, answeredFindingCount, locked = false, onChanged }: {
  publication?: B.CreatorPublicationStatus | null;
  revisionDueAt?: string | null;
  isPublished?: boolean;
  expired?: boolean;
  storyId: number;
  findingCount?: number;
  answeredFindingCount?: number;
  /** Truyện đã gửi duyệt lại (đang có yêu cầu duyệt mở): phản hồi bị khóa, chỉ xem. */
  locked?: boolean;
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
          {locked ? ' Truyện đã được gửi duyệt lại nên phản hồi đã bị khóa.' : answered < total ? ' Cần phản hồi đủ mọi mục mới gửi duyệt lại được.' : ''}
        </span>
        <button type="button" className="btn btn-s" onClick={() => setOpen(true)}><ListChecks className="ic" />{locked ? 'Xem phản hồi' : 'Xem và phản hồi'}</button>
      </div>
      {open && (
        <Dialog title="Các mục cần sửa" wide className="st-dlg" onClose={() => { setOpen(false); onChanged?.(); }}>
          {/* Làm mới trạng thái khi đóng popup; làm mới ngay sau mỗi lần lưu sẽ khiến thẻ tóm tắt biến mất giữa chừng. */}
          <CreatorFindingsPanel hasDraft={hasAiFixDraft(publication)} storyId={storyId} locked={locked} />
        </Dialog>
      )}
    </>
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

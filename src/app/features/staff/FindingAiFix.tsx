'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, GitCompare, PenLine, Sparkles, X } from 'lucide-react';
import { confirmDialog } from '@/app/lib/confirm';
import { showToast } from '@/app/lib/toast';
import { wordDiff } from '@/app/features/review/versionDiff';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import { normalizeQuizType, normalizeTrueFalse, quizAnswerText, quizTypeLabel } from '@/app/lib/storyRules';
import { listeningOptionLabels, listeningPromptLabel } from '@/app/types/aiStory';
import type * as B from '@/app/types/backendContracts';

/** Loại phần AI hỗ trợ gợi ý sửa; khớp backend (`FindingFragments.SupportedParts`). */
const AI_FIX_PARTS = ['scene_text', 'metadata', 'vocabulary', 'quiz', 'listening'];
export const supportsAiFix = (partType: string): boolean => AI_FIX_PARTS.includes(partType);

/** Khớp CreateFindingSuggestionRequest.MaxNoteLength ở Backend. */
const CREATOR_NOTE_MAX = 1000;

export const attemptsLabel = (used: number, max: number): string => `Đã dùng ${used}/${max} lượt gợi ý`;

/** Còn lượt, không đang chờ AI, và chưa có gợi ý đang chờ quyết định (Áp dụng / Bỏ trước đã). */
export const canRequestAiFix = ({ used, max, busy, hasReady }: { used: number; max: number; busy: boolean; hasReady: boolean }): boolean =>
  !busy && !hasReady && used < max;

/** Để trống ghi chú thì hỏi lại trước khi tốn lượt; đã ghi thì cho chạy luôn. */
export const confirmAiFixNote = async (note: string, left: number): Promise<boolean> =>
  !!note.trim() || confirmDialog(`Nhờ AI gợi ý mà không ghi bạn muốn sửa thế nào? AI chỉ dựa vào ghi chú của kiểm duyệt viên nên gợi ý có thể chung chung. Lần này vẫn dùng 1 lượt, bạn đang còn ${left} lượt.`);

export type FragmentPath = Array<string | number>;
export interface FragmentField { path: FragmentPath; label: string; value: string; readOnly: boolean; multiline: boolean }

/** Khóa không cho sửa: backend từ chối đổi từ cần giải nghĩa và loại câu hỏi. */
const READ_ONLY_KEYS = new Set(['term', 'type']);
/** Khóa không hiển thị: số thứ tự không phải thứ Creator cần so sánh. */
const HIDDEN_KEYS = new Set(['sortOrder']);
const MULTILINE_KEYS = new Set(['text', 'description', 'lessonMessage', 'lesson', 'explanation', 'prompt']);
const LABELS: Record<string, string> = {
  text: 'Đoạn văn', title: 'Tiêu đề', description: 'Mô tả truyện', lessonMessage: 'Bài học cho bé', lesson: 'Bài học', term: 'Từ cần giải nghĩa', definition: 'Giải nghĩa', example: 'Ví dụ',
  type: 'Loại câu hỏi', question: 'Câu hỏi', choices: 'Lựa chọn', correctAnswer: 'Đáp án đúng', hint: 'Gợi ý', explanation: 'Giải thích',
  prompt: 'Câu dẫn', targetLabel: 'Vật cần tìm', matchFeedback: 'Phản hồi khi đúng', noMatchFeedback: 'Phản hồi khi chưa đúng',
  waitFeedback: 'Phản hồi khi chờ', feedback: 'Phản hồi', options: 'Lựa chọn', counterpoint: 'Ý kiến khác',
  evidenceLabel: 'Chi tiết trong tranh',
};

/** Làm theo lời kể: hai mục này đã có tranh riêng, backend từ chối nếu đổi chữ. */
const isFixedPlace = (type: string, role: string) => type === 'FollowAction' && (role === 'Target' || role === 'Result');

/**
 * Trải JSON của một phần thành các ô chữ: chỉ chuỗi có nội dung; null (không có ở bản gốc) và số bị bỏ qua.
 * `interaction` (chỉ tương tác nghe) để ghi rõ đâu là câu hỏi, đáp án đúng, lựa chọn sai, nơi cần đặt vào.
 */
export function fragmentFields(json: Record<string, unknown>, interaction?: B.FindingInteractionDto | null): FragmentField[] {
  const names = interaction ? listeningOptionLabels(interaction.type, interaction.options) : [];
  const optionLabels = new Map(interaction?.options.map((o, i) => [o.sortOrder, names[i]]));
  const sortOrderOf = (option: unknown) => (option as { sortOrder?: number } | null)?.sortOrder ?? -1;
  const fixed = new Set((interaction?.options ?? []).filter(o => isFixedPlace(interaction!.type, o.role)).map(o => o.sortOrder));
  const fields: FragmentField[] = [];
  const visit = (value: unknown, path: FragmentPath, label: string, key: string, index?: number, locked = false) => {
    if (typeof value === 'string') {
      const suffix = index === undefined ? '' : ` ${index + 1}`;
      fields.push({ path, label: `${label}${suffix}`, value, readOnly: locked || READ_ONLY_KEYS.has(key), multiline: MULTILINE_KEYS.has(key) });
    } else if (Array.isArray(value)) {
      value.forEach((item, i) => visit(item, [...path, i], typeof item === 'object' ? optionLabels.get(sortOrderOf(item)) ?? `Lựa chọn ${i + 1}` : LABELS[key] ?? key, key, i));
    } else if (value && typeof value === 'object') {
      Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
        // Chữ của lựa chọn là chính lựa chọn đó, không phải "Đoạn văn".
        if (!HIDDEN_KEYS.has(k)) visit(v, [...path, k], k === 'text' && label ? label : `${label ? `${label}: ` : ''}${LABELS[k] ?? k}`, k, undefined, k === 'text' && fixed.has(sortOrderOf(value)));
      });
    }
  };
  Object.entries(json).forEach(([k, v]) => { if (!HIDDEN_KEYS.has(k)) visit(v, [k], k === 'prompt' && interaction ? listeningPromptLabel(interaction.type) : LABELS[k] ?? k, k); });
  return fields;
}

const valueAt = (json: unknown, path: FragmentPath): unknown =>
  path.reduce<unknown>((cur, key) => (cur && typeof cur === 'object' ? (cur as Record<string | number, unknown>)[key] : undefined), json);

/** Trả bản sao của `json` với ô ở `path` đổi thành `value`; không sửa đối tượng gốc. */
export function setFragmentField(json: Record<string, unknown>, path: FragmentPath, value: string): Record<string, unknown> {
  const write = (node: unknown, rest: FragmentPath): unknown => {
    if (rest.length === 0) return value;
    const [head, ...tail] = rest;
    if (Array.isArray(node)) return node.map((item, i) => (i === head ? write(item, tail) : item));
    return { ...(node as Record<string, unknown>), [head]: write((node as Record<string, unknown>)[head as string], tail) };
  };
  return write(json, path) as Record<string, unknown>;
}

/** Một bên của phép so sánh: chữ giữ nguyên, cộng phần bị bỏ (bản gốc) hoặc phần mới (bản gợi ý) được đánh dấu. */
function DiffText({ before, after, side }: { before: string; after: string; side: 'before' | 'after' }) {
  const skip = side === 'before' ? 'add' : 'remove';
  return (
    <p>
      {wordDiff(before.trim(), after.trim()).filter(part => part.kind !== skip).map((part, i) =>
        part.kind === 'remove' ? <del key={i}>{part.text}</del> : part.kind === 'add' ? <ins key={i}>{part.text}</ins> : part.text)}
    </p>
  );
}

/** So sánh từng trường: bản gốc ở trên, bản gợi ý ở dưới, cùng cỡ chữ để đọc đối chiếu. Đang sửa thì bản gợi ý là ô nhập. */
export function SuggestionCompare({ suggestion, edited, disabled, interaction, onEdit, onToggleEdit }: {
  suggestion: B.FindingSuggestionDto;
  edited: Record<string, unknown>;
  disabled: boolean;
  interaction?: B.FindingInteractionDto | null;
  onEdit: (next: Record<string, unknown>) => void;
  /** Bật / tắt sửa tay ngay trên khung bản gợi ý; không truyền thì không hiện nút. */
  onToggleEdit?: () => void;
}) {
  const fields = fragmentFields(edited, interaction);
  const firstEditable = fields.find(field => !field.readOnly);
  // Câu đố lưu mã ("MultipleChoice", "true"): người đọc cần thấy chữ tiếng Việt.
  const isTrueFalse = (field: FragmentField) => field.path[0] === 'correctAnswer' && normalizeQuizType(edited.type as string) === 'TrueFalse';
  return (
    <div className="st-ai-fix-compare">
      {suggestion.explanation && <p className="st-ai-fix-why"><b>AI giải thích:</b> {suggestion.explanation}</p>}
      {fields.map(field => {
        const original = valueAt(suggestion.original, field.path);
        const was = typeof original === 'string' ? original : null;
        const show = (value: string) => (isTrueFalse(field) ? quizAnswerText(value) : value);
        const id = `ai-fix-${suggestion.id}-${field.path.join('-')}`;
        const change = (value: string) => onEdit(setFragmentField(edited, field.path, value));
        return (
          <div className="st-ai-fix-field" key={field.path.join('.')}>
            <label className="lbl" htmlFor={disabled ? undefined : id}>{field.label}</label>
            {field.readOnly ? <p className="mod-pre" id={id}>{field.path[0] === 'type' ? quizTypeLabel(field.value) : field.value}</p> : (
              <>
                {was !== null && (
                  <div className="st-ai-fix-version">
                    <span className="st-diff-tag removed">Bản gốc</span>
                    <DiffText before={show(was)} after={show(field.value)} side="before" />
                  </div>
                )}
                <div className="st-ai-fix-version now">
                  <div className="st-ai-fix-head">
                    <span className="st-diff-tag">Bản gợi ý</span>
                    {onToggleEdit && field === firstEditable && (
                      <button type="button" className="btn btn-s" onClick={onToggleEdit}>
                        {disabled ? <><PenLine className="ic" />Sửa tay</> : <><GitCompare className="ic" />Xem chỗ đã đổi</>}
                      </button>
                    )}
                  </div>
                  {disabled ? <DiffText before={show(was ?? '')} after={show(field.value)} side="after" /> : isTrueFalse(field) ? (
                    <select id={id} className="inp" value={normalizeTrueFalse(field.value) ?? ''} onChange={event => change(event.target.value)}>
                      <option value="true">Đúng</option><option value="false">Sai</option>
                    </select>
                  ) : field.multiline ? (
                    <textarea id={id} className="inp" rows={Math.min(16, Math.max(3, Math.ceil(field.value.length / 65)))}
                      value={field.value} onChange={event => change(event.target.value)} />
                  ) : (
                    <input id={id} className="inp" value={field.value} onChange={event => change(event.target.value)} />
                  )}
                </div>
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}

export const hasAiFixDraft = (status?: B.CreatorPublicationStatus | null): boolean =>
  !!status && !status.isPublished && !status.openItemId && status.reviewStatus === 'None'
  && status.versionId !== status.targetVersionId && !status.isLocked && !status.isTrashed;

export default function FindingAiFixCard({ storyId, finding, hasDraft, onApplied }: {
  storyId: number;
  hasDraft: boolean;
  finding: B.ModerationFindingDto;
  /** Gọi sau khi Áp dụng thành công để panel chọn sẵn "Đã sửa". */
  onApplied: () => void;
}) {
  const [list, setList] = useState<B.FindingSuggestionListDto | null>(null);
  const [edited, setEdited] = useState<Record<number, Record<string, unknown>>>({});
  const [editing, setEditing] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  // Giữ lại sau mỗi lượt: bỏ gợi ý rồi thì chỉnh ghi chú và nhờ AI lại, không phải gõ từ đầu.
  const [note, setNote] = useState('');

  const load = useCallback(async (signal?: AbortSignal) => {
    const r = await creatorPublicationService.suggestions(storyId, finding.id, signal);
    if (signal?.aborted) return;
    setLoadFailed(!r.success || !r.data);
    if (r.success && r.data) setList(r.data);
  }, [storyId, finding.id]);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  if (!supportsAiFix(finding.partType)) return null;
  const ready = list?.items.find(item => item.status === 'Ready' && item.suggested) ?? null;
  const used = list?.attemptsUsed ?? 0;
  const max = list?.attemptsMax ?? 3;
  const current = ready ? (edited[ready.id] ?? ready.suggested!) : null;
  const changed = !!ready && JSON.stringify(current) !== JSON.stringify(ready.suggested);

  /** Chạy một thao tác; lỗi 409 (hết lượt, bản nháp đổi…) thì tải lại để số lượt và danh sách đúng. */
  const run = async <T,>(action: () => Promise<{ success: boolean; message?: string; status?: number; data?: T | null }>, ok?: string) => {
    if (busy) return false;
    setBusy(true);
    try {
      const r = await action();
      if (r.success) {
        if (ok) showToast(ok, 'ok');
        setEditing(false);
        setEdited({});
        await load();
        return true;
      }
      showToast(r.message || 'Không thực hiện được.', 'err');
      if (r.status === 409) await load();
      return false;
    } finally { setBusy(false); }
  };

  const create = async () => {
    if (await confirmAiFixNote(note, max - used)) await run(() => creatorPublicationService.createSuggestion(storyId, finding.id, note));
  };
  const discard = async () => {
    if (ready && await confirmDialog('Bỏ gợi ý này? Lượt đã dùng sẽ không được hoàn lại.'))
      await run(() => creatorPublicationService.discardSuggestion(storyId, ready.id), 'Đã bỏ gợi ý.');
  };
  const apply = async () => {
    if (!ready || !current || !hasDraft) return;
    if (!(await confirmDialog('Áp dụng gợi ý này vào bản nháp? Nội dung bản nháp sẽ thay đổi. Bạn vẫn cần gửi duyệt lại sau khi sửa xong.'))) return;
    const done = await run(() => creatorPublicationService.applySuggestion(storyId, ready.id, changed ? current : null), 'Đã áp dụng vào bản nháp.');
    if (done) onApplied();
  };

  return (
    <div className="st-ai-fix">
      {!ready && used < max && (
        <label className="field">
          <span className="lbl">Bạn muốn AI sửa thế nào? (không bắt buộc) <span className="st-review-meta">({note.length}/{CREATOR_NOTE_MAX})</span></span>
          <textarea className="inp" rows={2} maxLength={CREATOR_NOTE_MAX} disabled={!hasDraft || busy} value={note} onChange={event => setNote(event.target.value)}
            placeholder="Ví dụ: tách câu dài thành câu ngắn, dùng từ dễ hiểu cho bé 7 tuổi, giữ đoạn tả con suối" />
          <span className="hint">AI đọc cả ghi chú của kiểm duyệt viên và ghi chú này. Ghi chú càng rõ thì gợi ý càng sát ý bạn.</span>
        </label>
      )}
      <div className="row st-wrap">
        <button type="button" className="btn btn-s" disabled={!hasDraft || !list || loadFailed || !canRequestAiFix({ used, max, busy, hasReady: !!ready })} onClick={() => void create()}>
          <Sparkles className="ic" />{busy && !ready ? 'AI đang viết…' : 'Gợi ý sửa bằng AI'}
        </button>
        {list && <span className="st-review-meta">{attemptsLabel(used, max)} · Còn {Math.max(0, max - used)} lượt</span>}
      </div>
      {!hasDraft && <p className="sub">Hãy tạo bản chỉnh sửa trước khi yêu cầu hoặc áp dụng gợi ý.</p>}
      {loadFailed && <button className="btn btn-g" type="button" onClick={() => void load()}>Tải lại lịch sử gợi ý</button>}
      {!!list?.items.length && (
        <details>
          <summary>Lịch sử gợi ý</summary>
          {list.items.map((item, index) => (
            <div key={item.id} className="field">
              <b>Lượt {index + 1} · {({ Ready: 'Chờ chọn', Applied: 'Đã áp dụng', Discarded: 'Đã bỏ', SafetyRejected: 'Không đạt kiểm tra an toàn' })[item.status]}</b>
              {item.status !== 'SafetyRejected' && item.status !== 'Ready' && item.suggested &&
                fragmentFields(item.suggested, list.interaction).map(field => <p key={field.path.join('.')} className="mod-pre sub">{field.label}: {field.value}</p>)}
            </div>
          ))}
        </details>
      )}
      {!ready && used >= max && <p className="sub" role="status">Đã hết lượt gợi ý của AI cho mục này, bạn hãy sửa tay nhé.</p>}
      {ready && current && (
        <>
          <p className="sub">Đây là gợi ý do AI tạo. Bạn hãy kiểm tra kỹ trước khi gửi duyệt lại.</p>
          <SuggestionCompare suggestion={ready} edited={current} disabled={!editing || busy || !hasDraft} interaction={list?.interaction} onEdit={next => setEdited(cur => ({ ...cur, [ready.id]: next }))}
            onToggleEdit={busy || !hasDraft ? undefined : () => setEditing(on => !on)} />
          <div className="row st-wrap">
            <button type="button" className="btn btn-p" disabled={busy || !hasDraft} onClick={() => void apply()}><Check className="ic" />Áp dụng vào bản nháp</button>
            <button type="button" className="btn btn-g" disabled={busy} onClick={discard}><X className="ic" />Bỏ gợi ý</button>
          </div>
        </>
      )}
    </div>
  );
}

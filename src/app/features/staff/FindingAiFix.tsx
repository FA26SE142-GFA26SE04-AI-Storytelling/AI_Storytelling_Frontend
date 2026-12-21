'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Sparkles, X } from 'lucide-react';
import { confirmDialog } from '@/app/lib/confirm';
import { showToast } from '@/app/lib/toast';
import { creatorPublicationService } from '@/app/services/creatorPublicationService';
import type * as B from '@/app/types/backendContracts';

/** Loại phần AI hỗ trợ gợi ý sửa; khớp backend (`FindingFragments.SupportedParts`). */
const AI_FIX_PARTS = ['scene_text', 'metadata', 'vocabulary', 'quiz', 'listening'];
export const supportsAiFix = (partType: string): boolean => AI_FIX_PARTS.includes(partType);

export const attemptsLabel = (used: number, max: number): string => `Đã dùng ${used}/${max} lượt gợi ý`;

/** Còn lượt, không đang chờ AI, và chưa có gợi ý đang chờ quyết định (Áp dụng / Bỏ trước đã). */
export const canRequestAiFix = ({ used, max, busy, hasReady }: { used: number; max: number; busy: boolean; hasReady: boolean }): boolean =>
  !busy && !hasReady && used < max;

export type FragmentPath = Array<string | number>;
export interface FragmentField { path: FragmentPath; label: string; value: string; readOnly: boolean; multiline: boolean }

/** Khóa không cho sửa: backend từ chối đổi từ cần giải nghĩa và loại câu hỏi. */
const READ_ONLY_KEYS = new Set(['term', 'type']);
/** Khóa không hiển thị: số thứ tự không phải thứ Creator cần so sánh. */
const HIDDEN_KEYS = new Set(['sortOrder']);
const LABELS: Record<string, string> = {
  text: 'Đoạn văn', title: 'Tiêu đề', lesson: 'Bài học', term: 'Từ cần giải nghĩa', definition: 'Giải nghĩa', example: 'Ví dụ',
  type: 'Loại câu hỏi', question: 'Câu hỏi', choices: 'Lựa chọn', correctAnswer: 'Đáp án đúng', hint: 'Gợi ý', explanation: 'Giải thích',
  prompt: 'Câu dẫn', targetLabel: 'Nhãn', matchFeedback: 'Phản hồi khi đúng', noMatchFeedback: 'Phản hồi khi chưa đúng',
  waitFeedback: 'Phản hồi khi chờ', feedback: 'Phản hồi', options: 'Lựa chọn', counterpoint: 'Ý kiến khác',
};

/** Trải JSON của một phần thành các ô chữ: chỉ chuỗi có nội dung; null (không có ở bản gốc) và số bị bỏ qua. */
export function fragmentFields(json: Record<string, unknown>): FragmentField[] {
  const fields: FragmentField[] = [];
  const visit = (value: unknown, path: FragmentPath, label: string, key: string, index?: number) => {
    if (typeof value === 'string') {
      const suffix = index === undefined ? '' : ` ${index + 1}`;
      fields.push({ path, label: `${label}${suffix}`, value, readOnly: READ_ONLY_KEYS.has(key), multiline: key === 'text' || key === 'lesson' || key === 'explanation' || key === 'prompt' });
    } else if (Array.isArray(value)) {
      value.forEach((item, i) => visit(item, [...path, i], typeof item === 'object' ? `Lựa chọn ${i + 1}` : LABELS[key] ?? key, key, i));
    } else if (value && typeof value === 'object') {
      Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
        if (!HIDDEN_KEYS.has(k)) visit(v, [...path, k], `${label ? `${label}: ` : ''}${LABELS[k] ?? k}`, k);
      });
    }
  };
  Object.entries(json).forEach(([k, v]) => { if (!HIDDEN_KEYS.has(k)) visit(v, [k], LABELS[k] ?? k, k); });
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

/** So sánh từng trường, tự xuống dòng trên màn hình hẹp. */
export function SuggestionCompare({ suggestion, edited, disabled, onEdit }: {
  suggestion: B.FindingSuggestionDto;
  edited: Record<string, unknown>;
  disabled: boolean;
  onEdit: (next: Record<string, unknown>) => void;
}) {
  return (
    <div className="st-ai-fix-compare">
      {suggestion.explanation && <p className="sub"><b>AI giải thích:</b> {suggestion.explanation}</p>}
      {fragmentFields(edited).map(field => {
        const was = valueAt(suggestion.original, field.path);
        const id = `ai-fix-${suggestion.id}-${field.path.join('-')}`;
        return (
          <div className="field" key={field.path.join('.')} style={{ minWidth: 0 }}>
            <label className="lbl" htmlFor={id}>{field.label}</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 15rem), 1fr))', gap: '0.75rem' }}>
            {typeof was === 'string' && !field.readOnly && <p className="mod-pre sub"><b>Bản gốc:</b> {was}</p>}
            <div style={{ minWidth: 0 }}>
            {!field.readOnly && <span className="sub">Bản gợi ý</span>}
            {field.readOnly ? (
              <p className="mod-pre" id={id}>{field.value}</p>
            ) : field.multiline ? (
              <textarea id={id} className="inp" rows={3} disabled={disabled} value={field.value}
                onChange={event => onEdit(setFragmentField(edited, field.path, event.target.value))} />
            ) : (
              <input id={id} className="inp" disabled={disabled} value={field.value}
                onChange={event => onEdit(setFragmentField(edited, field.path, event.target.value))} />
            )}
            </div>
            </div>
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

  const create = () => void run(() => creatorPublicationService.createSuggestion(storyId, finding.id));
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
      <div className="row st-wrap">
        <button type="button" className="btn btn-s" disabled={!hasDraft || !list || loadFailed || !canRequestAiFix({ used, max, busy, hasReady: !!ready })} onClick={create}>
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
                fragmentFields(item.suggested).map(field => <p key={field.path.join('.')} className="mod-pre sub">{field.label}: {field.value}</p>)}
            </div>
          ))}
        </details>
      )}
      {!ready && used >= max && <p className="sub" role="status">Đã hết lượt gợi ý của AI cho mục này, bạn hãy sửa tay nhé.</p>}
      {ready && current && (
        <>
          <p className="sub">Đây là gợi ý do AI tạo. Bạn hãy kiểm tra kỹ trước khi gửi duyệt lại.</p>
          <SuggestionCompare suggestion={ready} edited={current} disabled={!editing || busy || !hasDraft} onEdit={next => setEdited(cur => ({ ...cur, [ready.id]: next }))} />
          <div className="row st-wrap">
            <button type="button" className="btn btn-p" disabled={busy || !hasDraft} onClick={() => void apply()}><Check className="ic" />Áp dụng vào bản nháp</button>
            {!editing && <button type="button" className="btn btn-s" disabled={busy || !hasDraft} onClick={() => setEditing(true)}>Sửa rồi áp dụng</button>}
            <button type="button" className="btn btn-g" disabled={busy} onClick={discard}><X className="ic" />Bỏ gợi ý</button>
          </div>
        </>
      )}
    </div>
  );
}

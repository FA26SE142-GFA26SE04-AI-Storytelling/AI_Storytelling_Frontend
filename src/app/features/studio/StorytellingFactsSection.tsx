'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Check, Plus, Save, Sparkles, Trash2, X } from 'lucide-react';
import type {
  StorytellingEvidenceSegmentDto,
  StorytellingFactCategory,
  StorytellingFactDto,
  UpsertStorytellingFactRequest,
} from '@/app/types/aiStory';
import { isPendingFact, nextPendingFactId } from './useStorytellingPackage';

export const FACT_CATEGORIES: { value: StorytellingFactCategory; label: string }[] = [
  { value: 'Character', label: 'Nhân vật' },
  { value: 'Event', label: 'Sự kiện' },
  { value: 'Cause', label: 'Nguyên nhân' },
  { value: 'Effect', label: 'Kết quả' },
  { value: 'Lesson', label: 'Bài học' },
];

export function factCategoryLabel(category: string): string {
  return FACT_CATEGORIES.find(c => c.value === category)?.label ?? category;
}

type FactDraft = { category: string; title: string; statement: string; keywords: string; evidenceSegmentIds: number[] };
const EMPTY_DRAFT: FactDraft = { category: 'Character', title: '', statement: '', keywords: '', evidenceSegmentIds: [] };

export const factDraftOf = (fact: StorytellingFactDto): FactDraft => ({
  category: fact.category,
  title: fact.title,
  statement: fact.statement,
  keywords: (fact.keywords ?? []).join(', '),
  evidenceSegmentIds: fact.evidenceSegmentIds,
});

/** So với bản gốc đúng như đang hiển thị, để dữ kiện cũ có khoảng trắng hay nhiều từ khoá không bị coi là "đã sửa". */
export function factDraftChanged(draft: FactDraft, fact: StorytellingFactDto): boolean {
  const base = factDraftOf(fact);
  const ids = (list: number[]) => [...list].sort((a, b) => a - b).join(',');
  return draft.category !== base.category || draft.title !== base.title || draft.statement !== base.statement
    || draft.keywords !== base.keywords || ids(draft.evidenceSegmentIds) !== ids(base.evidenceSegmentIds);
}

const toRequest = (draft: FactDraft): UpsertStorytellingFactRequest => ({
  category: draft.category,
  title: draft.title.trim(),
  statement: draft.statement.trim(),
  keywords: draft.keywords.split(',').map(s => s.trim()).filter(Boolean).slice(0, 6),
  evidenceSegmentIds: draft.evidenceSegmentIds,
});

const segmentPlace = (seg: StorytellingEvidenceSegmentDto) => `Cảnh ${seg.sceneIndex + 1} · Đoạn ${seg.segmentOrder + 1}`;

function factState(fact: StorytellingFactDto): [string, string] {
  if (!fact.sourceMatches) return ['flag', 'Cần duyệt lại (nội dung đã đổi)'];
  return fact.isApproved ? ['ok', 'Đã duyệt'] : ['wait', 'Chờ duyệt'];
}

type Props = {
  facts: StorytellingFactDto[];
  segments: StorytellingEvidenceSegmentDto[];
  isConfirmed: boolean;
  editable: boolean;
  /** Thao tác đang chạy (`fact:<id>:approve`…) để báo ngay trên nút vừa bấm. */
  action?: string | null;
  error?: { action: string; text: string } | null;
  onSuggest: () => void;
  /** Các thao tác trả về true khi máy chủ đã lưu. */
  onAdd: (body: UpsertStorytellingFactRequest) => Promise<boolean>;
  onUpdate: (factId: string, body: UpsertStorytellingFactRequest) => Promise<boolean>;
  onApprove: (factId: string, approved: boolean) => Promise<boolean>;
  onDelete: (factId: string) => void;
  /** Hỏi trước khi bỏ phần đang sửa dở. */
  confirmLeave: () => Promise<boolean>;
  onDirtyChange: (dirty: boolean) => void;
};

/** Danh sách dữ kiện bên trái, chi tiết bên phải: nội dung đứng cạnh nguyên văn đoạn căn cứ để người duyệt so ngay. */
export default function StorytellingFactsSection({
  facts, segments, isConfirmed, editable, action = null, error = null,
  onSuggest, onAdd, onUpdate, onApprove, onDelete, confirmLeave, onDirtyChange,
}: Props) {
  const [filter, setFilter] = useState<'all' | 'pending'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const pending = facts.filter(isPendingFact);
  const shown = filter === 'pending' ? pending : facts;
  const selected = shown.find(f => f.factId === selectedId) ?? shown[0];
  const canAdd = editable && segments.length > 0;

  async function leaveThen(next: () => void) {
    if (await confirmLeave()) next();
  }

  async function approve(fact: StorytellingFactDto, approved: boolean) {
    const next = approved ? nextPendingFactId(facts, fact.factId) : null;
    if (await onApprove(fact.factId, approved)) setSelectedId(next ?? fact.factId);
  }

  return (
    <div className="stw-view" role="group" aria-label="Dữ kiện căn cứ của truyện">
      <div className="stw-bar">
        <div className="seg" role="group" aria-label="Lọc dữ kiện">
          {([['all', `Tất cả ${facts.length}`], ['pending', `Chờ duyệt ${pending.length}`]] as const).map(([id, label]) => (
            <button key={id} type="button" className={filter === id ? 'on' : ''} aria-pressed={filter === id} onClick={() => void leaveThen(() => setFilter(id))}>{label}</button>
          ))}
        </div>
        {!isConfirmed && (
          <div className="stw-bar-actions">
            <button type="button" className="btn btn-s" disabled={!canAdd} onClick={onSuggest}>
              <Sparkles className="ic" aria-hidden />{action === 'suggest' ? 'Đang đề xuất…' : 'Đề xuất dữ kiện bằng AI'}
            </button>
            <button type="button" className="btn btn-s" disabled={!canAdd} aria-pressed={adding} onClick={() => void leaveThen(() => setAdding(v => !v))}>
              {adding ? <X className="ic" aria-hidden /> : <Plus className="ic" aria-hidden />}{adding ? 'Đóng biểu mẫu' : 'Thêm dữ kiện'}
            </button>
          </div>
        )}
      </div>

      <div className="stw-split">
        <ul className="stw-list" aria-label="Danh sách dữ kiện">
          {shown.map(fact => {
            const [tone, label] = factState(fact);
            const on = !adding && fact.factId === selected?.factId;
            return (
              <li key={fact.factId}>
                <button type="button" className={`stw-row${on ? ' on' : ''}`} aria-current={on || undefined} data-fact-id={fact.factId}
                  onClick={() => { if (!on) void leaveThen(() => { setAdding(false); setSelectedId(fact.factId); }); }}>
                  <small>{factCategoryLabel(fact.category)}</small>
                  <b>{fact.title}</b>
                  <span className={`pill ${tone}`}>{tone === 'flag' ? 'Cần duyệt lại' : label}</span>
                </button>
              </li>
            );
          })}
          {shown.length === 0 && (
            <li className="stw-none">{facts.length === 0
              ? 'Chưa có dữ kiện nào. Dữ kiện giúp người kể trả lời câu hỏi chưa soạn sẵn; bạn có thể bỏ qua phần này.'
              : 'Đã duyệt hết dữ kiện.'}</li>
          )}
        </ul>

        {adding && !isConfirmed ? (
          <FactForm
            key="new"
            heading="Dữ kiện mới"
            initial={EMPTY_DRAFT}
            segments={segments} editable={editable} onDirtyChange={onDirtyChange}
            isChanged={draft => !!(draft.title.trim() || draft.statement.trim() || draft.keywords.trim() || draft.evidenceSegmentIds.length)}
            saveLabel={action === 'fact:new:add' ? 'Đang lưu…' : 'Lưu dữ kiện mới'}
            error={error?.action === 'fact:new:add' ? error.text : undefined}
            onSave={async body => { if (await onAdd(body)) setAdding(false); }}
          />
        ) : selected ? (
          <FactForm
            key={`${selected.factId}|${selected.sourceMatches}|${JSON.stringify(factDraftOf(selected))}`}
            heading={selected.title}
            status={factState(selected)}
            meta={[
              factCategoryLabel(selected.category),
              selected.origin === 'ai' ? 'AI đề xuất' : 'Tự viết',
              selected.isApproved && selected.approvedAt ? `Duyệt lúc ${new Date(selected.approvedAt).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })}` : '',
            ].filter(Boolean).join(' · ')}
            initial={factDraftOf(selected)}
            segments={segments} editable={editable} readOnly={isConfirmed} onDirtyChange={onDirtyChange}
            isChanged={draft => factDraftChanged(draft, selected)}
            // Dữ kiện lệch truyện được lưu lại dù không sửa chữ: lưu là cách gắn lại với đoạn căn cứ hiện tại.
            canSaveUnchanged={!selected.sourceMatches}
            saveLabel={action === `fact:${selected.factId}:save` ? 'Đang lưu…' : 'Lưu thay đổi'}
            error={error?.action.startsWith(`fact:${selected.factId}:`) ? error.text : undefined}
            onSave={async body => { if (await onUpdate(selected.factId, body)) setSelectedId(selected.factId); }}
            actions={changed => <>
              <button type="button" className={selected.isApproved ? 'btn btn-s' : 'btn btn-ok'}
                disabled={!editable || changed || (!selected.isApproved && !selected.sourceMatches)}
                onClick={() => void approve(selected, !selected.isApproved)}>
                {selected.isApproved ? <X className="ic" aria-hidden /> : <Check className="ic" aria-hidden />}
                {action === `fact:${selected.factId}:approve` ? selected.isApproved ? 'Đang bỏ duyệt…' : 'Đang duyệt…' : selected.isApproved ? 'Bỏ duyệt' : 'Duyệt dữ kiện'}
              </button>
              <button type="button" className="btn btn-no stw-delete" disabled={!editable} onClick={() => onDelete(selected.factId)}>
                <Trash2 className="ic" aria-hidden />Xoá
              </button>
            </>}
            hint={changed => changed
              ? selected.isApproved ? 'Lưu thay đổi sẽ đưa dữ kiện về Chờ duyệt.' : 'Lưu thay đổi trước khi duyệt.'
              : !selected.sourceMatches ? 'Truyện đã đổi. Xem lại đoạn căn cứ rồi lưu thay đổi để duyệt lại.' : ''}
          />
        ) : <div className="stw-detail stw-none" />}
      </div>
    </div>
  );
}

function FactForm({ heading, status, meta, initial, segments, editable, readOnly = false, isChanged, canSaveUnchanged = false, saveLabel, error, onSave, actions, hint, onDirtyChange }: {
  heading: string;
  status?: [string, string];
  meta?: string;
  initial: FactDraft;
  segments: StorytellingEvidenceSegmentDto[];
  editable: boolean;
  readOnly?: boolean;
  isChanged: (draft: FactDraft) => boolean;
  canSaveUnchanged?: boolean;
  saveLabel: string;
  error?: string;
  onSave: (body: UpsertStorytellingFactRequest) => void;
  actions?: (changed: boolean) => ReactNode;
  hint?: (changed: boolean) => string;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const changed = isChanged(draft);
  useEffect(() => { onDirtyChange(changed); }, [changed, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);
  const set = (patch: Partial<FactDraft>) => setDraft(v => ({ ...v, ...patch }));
  const evidence = segments.filter(s => draft.evidenceSegmentIds.includes(s.segmentId));
  const lastEvidence = evidence[evidence.length - 1];
  const canSave = editable && (changed || canSaveUnchanged) && !!draft.title.trim() && !!draft.statement.trim() && evidence.length > 0;
  const note = hint?.(changed);

  return (
    <form className="stw-detail" onSubmit={event => {
      event.preventDefault();
      // Đoạn căn cứ không còn trong truyện thì bỏ khỏi danh sách gửi đi.
      if (canSave) onSave(toRequest({ ...draft, evidenceSegmentIds: evidence.map(s => s.segmentId) }));
    }}>
      <header className="stw-head">
        <h4>{heading}</h4>
        {status && <span className={`pill ${status[0]}`}>{status[1]}</span>}
        {meta && <small>{meta}</small>}
      </header>

      <div className="stw-fields">
        <label className="stw-field">Loại dữ kiện
          <select className="inp" value={draft.category} disabled={!editable} onChange={e => set({ category: e.target.value })}>
            {FACT_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
        <label className="stw-field">Tiêu đề ngắn
          <input className="inp" type="text" maxLength={100} required value={draft.title} disabled={!editable} onChange={e => set({ title: e.target.value })} />
        </label>
      </div>
      <label className="stw-field">Nội dung dữ kiện
        <textarea className="inp" rows={3} maxLength={300} required value={draft.statement} disabled={!editable} onChange={e => set({ statement: e.target.value })} />
      </label>
      <section className="stw-evidence" aria-label="Đoạn truyện làm căn cứ">
        <h5>Đoạn truyện làm căn cứ</h5>
        {lastEvidence
          ? <p className="sub">Người kể dùng dữ kiện này khi bé nghe tới {segmentPlace(lastEvidence)}. Nội dung không nên nhắc chuyện xảy ra sau đoạn đó.</p>
          : <p className="notice warn" data-inline-notice role="status">Chọn ít nhất một đoạn truyện làm căn cứ.</p>}
        {evidence.map(seg => <blockquote key={seg.segmentId}><b>{segmentPlace(seg)}</b>{seg.text}</blockquote>)}
        {!readOnly && (
          <details open={initial.evidenceSegmentIds.length === 0 || undefined}>
            <summary>Chọn đoạn căn cứ</summary>
            {segments.map(seg => (
              <label key={seg.segmentId} className="stw-pick">
                <input type="checkbox" checked={draft.evidenceSegmentIds.includes(seg.segmentId)} disabled={!editable}
                  onChange={() => set({
                    evidenceSegmentIds: draft.evidenceSegmentIds.includes(seg.segmentId)
                      ? draft.evidenceSegmentIds.filter(id => id !== seg.segmentId)
                      : [...draft.evidenceSegmentIds, seg.segmentId],
                  })} />
                <span><b>{segmentPlace(seg)}</b> {seg.text}</span>
              </label>
            ))}
          </details>
        )}
      </section>

      <label className="stw-field">Từ khoá (cách nhau bằng dấu phẩy, tối đa 6)
        <input className="inp" type="text" value={draft.keywords} disabled={!editable} onChange={e => set({ keywords: e.target.value })} />
      </label>

      {!readOnly && (
        <footer className="stw-actions">
          {error && <p className="notice err" role="alert" data-inline-notice>{error}</p>}
          {note && <p className="sub" role="status">{note}</p>}
          <div>
            <button type="submit" className="btn btn-s" disabled={!canSave}><Save className="ic" aria-hidden />{saveLabel}</button>
            {actions?.(changed)}
          </div>
        </footer>
      )}
    </form>
  );
}

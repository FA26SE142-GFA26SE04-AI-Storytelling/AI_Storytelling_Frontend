'use client';

import { useState } from 'react';
import { Check, Plus, Sparkles, Trash2, X } from 'lucide-react';
import type {
  StorytellingEvidenceSegmentDto,
  StorytellingFactCategory,
  StorytellingFactDto,
  UpsertStorytellingFactRequest,
} from '@/app/types/aiStory';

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

function parseKeywords(raw: string): string[] {
  return raw.split(',').map(s => s.trim()).filter(Boolean).slice(0, 6);
}

function segmentLabel(seg: StorytellingEvidenceSegmentDto): string {
  const preview = seg.text.trim().length > 90 ? `${seg.text.trim().slice(0, 90)}…` : seg.text.trim();
  return `Cảnh ${seg.sceneIndex + 1} · Đoạn ${seg.segmentOrder + 1}: ${preview}`;
}

export default function StorytellingFactsSection({
  facts,
  segments,
  isConfirmed,
  editable,
  onSuggest,
  onAdd,
  onUpdate,
  onApprove,
  onDelete,
}: {
  facts: StorytellingFactDto[];
  segments: StorytellingEvidenceSegmentDto[];
  isConfirmed: boolean;
  editable: boolean;
  onSuggest: () => void;
  onAdd: (body: UpsertStorytellingFactRequest) => void;
  onUpdate: (factId: string, body: UpsertStorytellingFactRequest) => void;
  onApprove: (factId: string, approved: boolean) => void;
  onDelete: (factId: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [newCategory, setNewCategory] = useState<StorytellingFactCategory>('Character');
  const [newTitle, setNewTitle] = useState('');
  const [newStatement, setNewStatement] = useState('');
  const [newKeywords, setNewKeywords] = useState('');
  const [newSegments, setNewSegments] = useState<number[]>(() => (segments[0] ? [segments[0].segmentId] : []));

  const segmentById = new Map(segments.map(s => [s.segmentId, s]));
  const approvedCount = facts.filter(f => f.isApproved && f.sourceMatches).length;
  const staleCount = facts.filter(f => !f.sourceMatches).length;

  function toggleSegment(list: number[], id: number): number[] {
    return list.includes(id) ? list.filter(x => x !== id) : [...list, id].sort((a, b) => a - b);
  }

  function handleAddSubmit(event: React.FormEvent) {
    event.preventDefault();
    const title = newTitle.trim();
    const statement = newStatement.trim();
    if (!editable || !title || !statement || newSegments.length === 0) return;
    onAdd({
      category: newCategory,
      title,
      statement,
      keywords: parseKeywords(newKeywords),
      evidenceSegmentIds: newSegments,
    });
    setAdding(false);
    setNewTitle('');
    setNewStatement('');
    setNewKeywords('');
  }

  return (
    <div className="storytelling-facts" aria-label="Dữ kiện căn cứ của truyện">
      <div className="sec-h">
        <span>Dữ kiện căn cứ ({approvedCount}/{facts.length} đã duyệt)</span>
      </div>
      {staleCount > 0 && (
        <p className="notice err" data-inline-notice role="status">
          Có {staleCount} dữ kiện bị ảnh hưởng do nội dung truyện thay đổi. Hãy kiểm tra đoạn căn cứ, lưu lại và duyệt lại trước khi xác nhận gói.
        </p>
      )}
      {!isConfirmed && (
        <div className="pane-tools">
          <button type="button" className="btn btn-s" disabled={!editable || segments.length === 0} onClick={onSuggest}>
            <Sparkles aria-hidden="true" size={16} />
            Đề xuất dữ kiện bằng AI
          </button>
          <button
            type="button"
            className="btn btn-s"
            disabled={!editable || segments.length === 0}
            onClick={() => {
              if (!adding && newSegments.length === 0 && segments[0]) setNewSegments([segments[0].segmentId]);
              setAdding(v => !v);
            }}
          >
            <Plus aria-hidden="true" size={16} />
            {adding ? 'Đóng biểu mẫu' : 'Thêm dữ kiện'}
          </button>
        </div>
      )}

      {adding && !isConfirmed && (
        <form onSubmit={handleAddSubmit} aria-label="Thêm dữ kiện mới">
          <label>
            Loại dữ kiện
            <select value={newCategory} onChange={e => setNewCategory(e.target.value as StorytellingFactCategory)} disabled={!editable}>
              {FACT_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </label>
          <label>
            Tiêu đề ngắn
            <input type="text" maxLength={100} required value={newTitle} onChange={e => setNewTitle(e.target.value)} disabled={!editable} />
          </label>
          <label>
            Nội dung dữ kiện
            <textarea maxLength={300} required value={newStatement} onChange={e => setNewStatement(e.target.value)} disabled={!editable} />
          </label>
          <label>
            Từ khóa (cách nhau bằng dấu phẩy)
            <input type="text" value={newKeywords} onChange={e => setNewKeywords(e.target.value)} disabled={!editable} />
          </label>
          <fieldset>
            <legend>Đoạn truyện làm căn cứ (chọn ít nhất 1)</legend>
            {segments.map(seg => (
              <label key={seg.segmentId} className="row">
                <input
                  type="checkbox"
                  checked={newSegments.includes(seg.segmentId)}
                  disabled={!editable}
                  onChange={() => setNewSegments(prev => toggleSegment(prev, seg.segmentId))}
                />
                <span>{segmentLabel(seg)}</span>
              </label>
            ))}
          </fieldset>
          <button type="submit" className="btn btn-p" disabled={!editable || newSegments.length === 0}>
            Lưu dữ kiện mới
          </button>
        </form>
      )}

      {facts.length === 0 && (
        <p>Chưa có dữ kiện căn cứ nào. Bạn có thể bấm «Đề xuất dữ kiện bằng AI» hoặc tự thêm nhân vật, sự kiện, nguyên nhân, kết quả và bài học.</p>
      )}

      {facts.map(fact => (
        <FactCard
          key={fact.factId}
          fact={fact}
          segments={segments}
          segmentById={segmentById}
          isConfirmed={isConfirmed}
          editable={editable}
          onUpdate={onUpdate}
          onApprove={onApprove}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
}

function FactCard({
  fact,
  segments,
  segmentById,
  isConfirmed,
  editable,
  onUpdate,
  onApprove,
  onDelete,
}: {
  fact: StorytellingFactDto;
  segments: StorytellingEvidenceSegmentDto[];
  segmentById: Map<number, StorytellingEvidenceSegmentDto>;
  isConfirmed: boolean;
  editable: boolean;
  onUpdate: (factId: string, body: UpsertStorytellingFactRequest) => void;
  onApprove: (factId: string, approved: boolean) => void;
  onDelete: (factId: string) => void;
}) {
  const contentSig = `${fact.category}|${fact.title}|${fact.statement}|${(fact.keywords ?? []).join(',')}|${fact.evidenceSegmentIds.join(',')}`;
  const [syncedSig, setSyncedSig] = useState(contentSig);
  const [category, setCategory] = useState(fact.category);
  const [title, setTitle] = useState(fact.title);
  const [statement, setStatement] = useState(fact.statement);
  const [keywords, setKeywords] = useState((fact.keywords ?? []).join(', '));
  const [selectedSegments, setSelectedSegments] = useState<number[]>(fact.evidenceSegmentIds);

  if (syncedSig !== contentSig) {
    setSyncedSig(contentSig);
    setCategory(fact.category);
    setTitle(fact.title);
    setStatement(fact.statement);
    setKeywords((fact.keywords ?? []).join(', '));
    setSelectedSegments(fact.evidenceSegmentIds);
  }

  const hasUnsavedChanges = category !== fact.category || title.trim() !== fact.title
    || statement.trim() !== fact.statement
    || JSON.stringify(parseKeywords(keywords)) !== JSON.stringify(fact.keywords ?? [])
    || selectedSegments.length !== fact.evidenceSegmentIds.length
    || selectedSegments.some(id => !fact.evidenceSegmentIds.includes(id));

  const evidenceList = fact.evidenceSegmentIds
    .map(id => segmentById.get(id))
    .filter((s): s is StorytellingEvidenceSegmentDto => !!s);

  function toggle(id: number) {
    setSelectedSegments(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id].sort((a, b) => a - b)));
  }

  function handleSave(event: React.FormEvent) {
    event.preventDefault();
    if (!editable || !title.trim() || !statement.trim() || selectedSegments.length === 0) return;
    onUpdate(fact.factId, {
      category,
      title: title.trim(),
      statement: statement.trim(),
      keywords: parseKeywords(keywords),
      evidenceSegmentIds: selectedSegments,
    });
  }

  const statusText = !fact.sourceMatches
    ? 'Cần duyệt lại (nội dung đã đổi)'
    : fact.isApproved
      ? 'Đã duyệt'
      : 'Chờ duyệt';

  return (
    <details data-fact-id={fact.factId} data-approved={fact.isApproved ? 'true' : 'false'}>
      <summary>
        <span>[{factCategoryLabel(fact.category)}] {fact.title}</span>
        <span className="badge"> · {statusText}</span>
        {fact.origin === 'ai' && <span className="badge"> · AI đề xuất</span>}
      </summary>
      <div>
        <p><strong>Đoạn truyện làm căn cứ:</strong></p>
        {evidenceList.length > 0 ? (
          <ul>
            {evidenceList.map(seg => (
              <li key={seg.segmentId}>Cảnh {seg.sceneIndex + 1} · Đoạn {seg.segmentOrder + 1}: «{seg.text}»</li>
            ))}
          </ul>
        ) : (
          <p>Đoạn căn cứ trước đó không còn tồn tại. Hãy chọn lại đoạn truyện phù hợp.</p>
        )}

        <form onSubmit={handleSave}>
          <label>
            Loại dữ kiện
            <select value={category} onChange={e => setCategory(e.target.value)} disabled={!editable}>
              {FACT_CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </label>
          <label>
            Tiêu đề
            <input type="text" maxLength={100} required value={title} onChange={e => setTitle(e.target.value)} disabled={!editable} />
          </label>
          <label>
            Nội dung dữ kiện
            <textarea maxLength={300} required value={statement} onChange={e => setStatement(e.target.value)} disabled={!editable} />
          </label>
          <label>
            Từ khóa
            <input type="text" value={keywords} onChange={e => setKeywords(e.target.value)} disabled={!editable} />
          </label>
          {!isConfirmed && segments.length > 0 && (
            <fieldset>
              <legend>Chọn đoạn căn cứ</legend>
              {segments.map(seg => (
                <label key={seg.segmentId} className="row">
                  <input
                    type="checkbox"
                    checked={selectedSegments.includes(seg.segmentId)}
                    disabled={!editable}
                    onChange={() => toggle(seg.segmentId)}
                  />
                  <span>{segmentLabel(seg)}</span>
                </label>
              ))}
            </fieldset>
          )}
          {!isConfirmed && (
            <div className="pane-tools">
              <button type="submit" className="btn btn-s" disabled={!editable || selectedSegments.length === 0}>
                Lưu dữ kiện
              </button>
              <button
                type="button"
                className={fact.isApproved ? 'btn btn-s' : 'btn btn-ok'}
                disabled={!editable || (!fact.isApproved && (!fact.sourceMatches || hasUnsavedChanges))}
                onClick={() => onApprove(fact.factId, !fact.isApproved)}
              >
                {fact.isApproved ? <X aria-hidden="true" size={16} /> : <Check aria-hidden="true" size={16} />}
                {fact.isApproved ? 'Bỏ duyệt' : 'Duyệt dữ kiện'}
              </button>
              {hasUnsavedChanges && !fact.isApproved && <span role="status">L?u d? ki?n tr??c khi duy?t.</span>}
              <button type="button" className="btn btn-no" disabled={!editable} onClick={() => onDelete(fact.factId)}>
                <Trash2 aria-hidden="true" size={16} />
                Xoá dữ kiện
              </button>
            </div>
          )}
        </form>
      </div>
    </details>
  );
}

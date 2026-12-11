'use client';

import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { aiStoryCreationService as api } from '@/app/services/aiStoryCreationService';
import type { StorytellingPackageDto, StorytellingUnansweredDto } from '@/app/types/aiStory';
import { parsePhrases, questionKindLabel, type StorytellingConversation } from './useStorytellingPackage';

const MAX_PHRASES = 6;

export function PhrasesField({ value, disabled, onChange }: { value: string; disabled: boolean; onChange: (value: string) => void }) {
  return (
    <label className="stw-field">Bé có thể hỏi (mỗi dòng một cách hỏi, tối đa {MAX_PHRASES})
      <textarea className="inp" rows={3} required value={value} disabled={disabled} onChange={e => onChange(e.target.value)}
        placeholder={'Nhím Nâu đeo cặp màu gì?\nCặp của Nhím Nâu màu nào?'} />
    </label>
  );
}

/** Người tạo tự viết một câu hỏi–đáp; máy chủ tạo giọng đọc luôn khi lưu. */
export function QuestionForm({ conversation, pack, sceneId, onDone, onDirtyChange }: {
  conversation: StorytellingConversation;
  pack: StorytellingPackageDto;
  sceneId: number;
  onDone: (added: boolean) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { storyId, action, error, run } = conversation;
  const scenes = [...new Map(pack.items.map(item => [item.sceneId, item.sceneIndex]))].sort((a, b) => a[1] - b[1]);
  const [scene, setScene] = useState(sceneId);
  const [phrases, setPhrases] = useState('');
  const [answer, setAnswer] = useState('');
  const asked = parsePhrases(phrases);
  const dirty = !!phrases.trim() || !!answer.trim();
  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);
  const sceneText = (pack.segments ?? []).filter(s => s.sceneId === scene).map(s => s.text).join('\n');
  const tooMany = asked.length > MAX_PHRASES;

  return (
    <form className="stw-detail" onSubmit={async event => {
      event.preventDefault();
      if (await run('question:add', () => api.addStorytellingQuestion(storyId, { sceneId: scene, phrases: asked, answer: answer.trim() }))) onDone(true);
    }}>
      <header className="stw-head"><h4>Thêm câu hỏi</h4><small>Người kể chỉ đáp câu này sau khi bé đã nghe tới phần đó.</small></header>
      <label className="stw-field">Cảnh
        <select className="inp" value={scene} disabled={!!action} onChange={e => setScene(Number(e.target.value))}>
          {scenes.map(([id, index]) => <option key={id} value={id}>Cảnh {index + 1}</option>)}
        </select>
      </label>
      {sceneText && <section className="stw-evidence" aria-label="Nội dung cảnh"><blockquote>{sceneText}</blockquote></section>}
      <PhrasesField value={phrases} disabled={!!action} onChange={setPhrases} />
      <label className="stw-field">Người kể nói
        <textarea className="inp" rows={3} maxLength={300} required value={answer} disabled={!!action} onChange={e => setAnswer(e.target.value)} />
      </label>
      <footer className="stw-actions">
        {error?.action === 'question:add' && <p className="notice err" role="alert" data-inline-notice>{error.text}</p>}
        {tooMany && <p className="sub" role="status">Mỗi câu hỏi tối đa {MAX_PHRASES} cách hỏi.</p>}
        <div>
          <button type="submit" className="btn btn-p" disabled={!!action || asked.length === 0 || tooMany || !answer.trim()}>
            <Save className="ic" aria-hidden />{action === 'question:add' ? 'Đang tạo giọng đọc…' : 'Lưu và tạo giọng đọc'}
          </button>
          <button type="button" className="btn btn-g" disabled={!!action} onClick={() => onDone(false)}>Huỷ</button>
        </div>
      </footer>
    </form>
  );
}

/** Loại câu bé hỏi mà chưa có lời đáp trong 90 ngày; chỉ có số lượng, không có lời bé. */
export function UnansweredQuestions({ storyId, canAdd, onPick }: { storyId: number; canAdd: boolean; onPick: (sceneId: number) => void }) {
  const [rows, setRows] = useState<StorytellingUnansweredDto[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    void api.getUnansweredStorytellingQuestions(storyId)
      .then(r => { if (alive) { setRows(r.data ?? null); setFailed(!r.success); } })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [storyId]);

  if (failed) return <p className="sub" role="status">Chưa tải được danh sách câu bé hỏi chưa có lời đáp.</p>;
  if (!rows?.length) return null;
  return (
    <details className="stw-unanswered">
      <summary>Bé đã hỏi {rows.reduce((sum, row) => sum + row.count, 0)} lần mà chưa có lời đáp</summary>
      <p className="sub">Chỉ đếm loại câu hỏi trong 90 ngày, không lưu lời bé nói.</p>
      <ul>
        {rows.slice(0, 12).map(row => (
          <li key={`${row.sceneId}:${row.questionKind}`}>
            <span>Cảnh {row.sceneIndex + 1}: {questionKindLabel(row.questionKind)} <b>({row.count} lần)</b></span>
            {canAdd && <button type="button" className="btn btn-g" onClick={() => onPick(row.sceneId)}>Thêm câu cho cảnh này</button>}
          </li>
        ))}
      </ul>
    </details>
  );
}

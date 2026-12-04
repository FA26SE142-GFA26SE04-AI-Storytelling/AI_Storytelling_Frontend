'use client';
import { useState } from 'react';
import { Check, Loader2, RefreshCw, Sparkles } from 'lucide-react';
import { confirmDialog } from '@/app/lib/confirm';
import { useRiseIn } from '@/app/lib/motion';
import type * as B from '@/app/types/backendContracts';
import type { AssistanceSelection } from '@/app/features/story-workflow/assistanceSelection';
import { useOutlineExpansion } from '@/app/features/story-workflow/useOutlineExpansion';
import { OUTLINE_GROUPS, insertOutlineDraft, normalizeOutline, outlineError } from './outlineModel';
import { issueText } from './issueText';

export default function OutlineExpansionPanel({ story, outline, snapshot, selection, targetChildProfileId, disabled, onApply }: {
  story: Pick<B.CreatorDraftDto, 'storyId' | 'revisionToken' | 'selectedVersionId'>;
  outline: B.OutlineInput; snapshot: B.EditorSnapshot; selection: AssistanceSelection | null;
  targetChildProfileId: number | null;
  disabled: boolean; onApply: (next: B.EditorSnapshot, ref: B.AssistanceReference) => void;
}) {
  const h = useOutlineExpansion(story.storyId);
  const draftRef = useRiseIn<HTMLDivElement>('.as-quote', [h.expansion?.expansionId ?? 0], { distance: 8 });
  const [group, setGroup] = useState('');
  const [goal, setGoal] = useState('');
  const [source, setSource] = useState<{ snapshot: B.EditorSnapshot; revisionToken: string; cursor: number } | null>(null);
  const [inserted, setInserted] = useState<number[]>([]);
  /** Các phần dàn ý đã có đoạn AI được chèn vào bài (giữ qua các lần viết lại và đổi phần). */
  const [insertedGroups, setInsertedGroups] = useState<string[]>([]);
  const [localError, setLocalError] = useState('');
  const sections = normalizeOutline(outline).sections;
  const selected = sections.find(s => s.supportGroup === group);
  const task = h.expansion;
  const stale = !!source && (source.snapshot.title !== snapshot.title || source.snapshot.content !== snapshot.content || source.revisionToken !== story.revisionToken);
  const applied = !!task && inserted.includes(task.expansionId);
  const start = () => {
    const error = outlineError(outline);
    if (error || !selected) { setLocalError(error ?? 'Hãy chọn đoạn đã có ý.'); return; }
    const cursor = selection?.snapshot.content === snapshot.content && selection.snapshot.title === snapshot.title ? selection.start : snapshot.content.length;
    setSource({ snapshot: { ...snapshot }, revisionToken: story.revisionToken, cursor });
    setLocalError('');
    void h.start({ operationId: crypto.randomUUID(), revisionToken: story.revisionToken, baseVersionId: story.selectedVersionId,
      outline: normalizeOutline(outline), sectionKey: group, editorSnapshot: { ...snapshot }, cursorIndex: cursor,
      goal: goal.trim() || null, constraints: { keep: [], avoid: [] }, targetChildProfileId });
  };
  const close = async () => {
    if (!task || (!applied && !(await confirmDialog('Bỏ bản nháp AI này? Đoạn chưa được chèn vào bài.')))) return;
    await h.close();
  };
  const insert = () => {
    if (!task?.result?.text || !source || stale || applied) return;
    onApply(insertOutlineDraft(snapshot, task.result.text, source.cursor), { taskId: task.expansionId, stepId: 0, usage: 'SectionDraftUsed' });
    setInserted(v => [...v, task.expansionId]);
    setInsertedGroups(v => v.includes(task.sectionKey) ? v : [...v, task.sectionKey]);
  };
  const stage = task?.status === 'Ready' ? 3 : task?.isRunning ? 2 : 1;
  return <section className="pa-assist" aria-label="AI viết đoạn từ dàn ý">
    <h3>AI viết đoạn từ dàn ý</h3>
    <p className="sub">AI viết từng đoạn theo ý của bạn. Chỉ khi bạn chèn và lưu, đoạn văn mới vào bài.</p>
    <ol className="as-stepper" aria-label="Các bước viết đoạn">{['Chọn đoạn', 'AI viết', 'Xem và chèn'].map((label, i) => <li key={label} className={i + 1 < stage ? 'done' : i + 1 === stage ? 'on' : ''}><span className="as-dot">{i + 1 < stage ? <Check className="ic" /> : i + 1}</span>{label}</li>)}</ol>
    <div className="ol-chips" role="radiogroup" aria-label="Chọn phần dàn ý">
      {OUTLINE_GROUPS.map(([key, label]) => { const filled = sections.some(s => s.supportGroup === key); return <button type="button" role="radio" aria-checked={group === key} className={`pa-guide-chip${group === key ? ' on' : ''}`} key={key} disabled={!filled || disabled || h.busy || !!task?.isRunning} onClick={() => setGroup(key)}>{insertedGroups.includes(key) ? <Check className="ic" aria-hidden /> : null}{label}{insertedGroups.includes(key) && <span className="sr-only"> (đã chèn)</span>}</button>; })}
    </div>
    <label className="field">Bạn muốn AI chú ý gì?<textarea className="inp" rows={2} maxLength={2000} value={goal} onChange={e => setGoal(e.target.value)} placeholder="Ví dụ: Giữ giọng kể nhẹ nhàng" /></label>
    {(localError || h.message || task?.errorCode) && <p className="notice warn" role="status" data-inline-notice>{localError || issueText(task?.errorCode || h.message)}</p>}
    {h.uncertain && <button type="button" className="btn btn-s" disabled={h.busy} onClick={() => void h.retry()}><RefreshCw className="ic" />Thử lại</button>}
    {h.timedOut && <p className="notice warn" role="status" data-inline-notice>Đã dừng theo dõi tự động. Bấm Tải lại để kiểm tra kết quả.</p>}
    {task?.isRunning && <div className="as-running"><Loader2 className="ic as-spin" aria-hidden /><span className="grow">AI đang viết, thường mất vài chục giây.</span><button type="button" className="btn btn-s" disabled={h.cancelBusy || h.busy || h.uncertain} onClick={() => void h.cancel()}>Hủy</button></div>}
    {task?.status === 'Ready' && task.result && <div ref={draftRef} className="ol-draft" aria-live="polite">
      <blockquote className="as-quote">{task.result.text}</blockquote>
      <p className="ol-covered">Đã bao quát {task.result.coveredLineKeys.length}/{sections.find(s => s.supportGroup === task.sectionKey)?.lines.length ?? 0} ý của bạn</p>
      {task.result.warnings.map((w, i) => <p className="notice warn" key={i} data-inline-notice>{w}</p>)}
      {!!task.result.assumptions.length && <details><summary>AI đã giả định gì?</summary><ul>{task.result.assumptions.map((a, i) => <li key={i}>{a}</li>)}</ul></details>}
      {stale && !applied && <p className="notice warn" role="status" data-inline-notice>Nội dung bài đã thay đổi, bấm Viết lại để AI đọc bản hiện tại.</p>}
      {applied && <p className="notice ok" role="status" data-inline-notice>Đã chèn vào bài. Hãy đọc lại rồi bấm Lưu.</p>}
      <div className="row"><button type="button" className="btn btn-ok" disabled={disabled || stale || applied} onClick={insert}><Check className="ic" />{applied ? 'Đã chèn' : 'Chèn vào bài'}</button><button type="button" className="btn btn-s" disabled={disabled || h.busy || h.uncertain} onClick={start}><RefreshCw className="ic" />Viết lại</button><button type="button" className="btn btn-g" disabled={h.busy || h.uncertain} onClick={() => void close()}>Bỏ bản này</button></div>
    </div>}
    {task?.status === 'Failed' && <div className="row"><button type="button" className="btn btn-s" disabled={h.busy || disabled} onClick={start}>Thử lại</button><button type="button" className="btn btn-g" onClick={h.refresh}>Tải lại</button></div>}
    {task?.status === 'Open' && !h.busy && <button type="button" className="btn btn-s" onClick={h.refresh}>Tải lại</button>}
    {(!task || !task.isRunning) && <button type="button" className="btn btn-gold" disabled={!selected || disabled || h.busy || h.uncertain || h.timedOut} onClick={start}><Sparkles className="ic" />Viết đoạn này</button>}
  </section>;
}

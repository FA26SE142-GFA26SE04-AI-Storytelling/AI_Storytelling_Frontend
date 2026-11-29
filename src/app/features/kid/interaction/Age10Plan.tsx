'use client';
import { useState } from 'react';
import { ArrowRight, Check, Plus, Scale, ThumbsUp } from 'lucide-react';
import type { ListeningAttemptResult } from '@/app/types/childReading';
import { BoardCard, Pool, type Assign, toPlacements, useBoard } from './Age10Board';
import { instructionClip, type BodyEntry, type BodyProps } from './kit';
import { Listen } from './parts';
import Spoken from './Spoken';

type PlanStep = NonNullable<ListeningAttemptResult['planSteps']>[number];

/**
 * Kế hoạch giải quyết vấn đề: xếp N thẻ (N thuộc allowedPlanLengths) liền từ Bước 1. Thẻ khó làm / thứ tự cần xem lại được đánh dấu
 * vàng (không nói "sai"); hết lượt thì xếp theo kế hoạch mẫu, mỗi bước hiện điểm tốt và điều cần cân nhắc.
 */
function Age10PlanBody({ kit }: BodyProps) {
  const { q } = kit;
  const cards = q.planCards ?? [];
  const total = q.planSlots ?? 3;
  const allowed = q.allowedPlanLengths ?? [total];
  const minLen = Math.min(...allowed);
  const [done, setDone] = useState(false);
  const [steps, setSteps] = useState<PlanStep[]>([]);
  // Lần chấm chưa đạt (còn lượt): giữ nguyên các thẻ để bé thấy chỗ cần xem lại; dấu vàng mất khi thẻ rời ô đã chấm.
  const [graded, setGraded] = useState<{ assign: Assign; infeasible: number[]; firstDiv: number | null } | null>(null);
  const board = useBoard(kit, true, done);

  let filled = 0;
  while (filled < total && board.at(`slot:${filled + 1}`).length) filled++;
  // Thẻ nằm sau một ô trống thì Backend từ chối: chỉ gửi khi mọi thẻ đã đặt đều liền từ Bước 1.
  const canSubmit = !kit.busy && allowed.includes(filled) && Object.keys(board.assign).length === filled;

  const send = async () => {
    const r = await kit.submit({ placements: toPlacements(board.assign) }, {
      after: res => (res.planSteps ?? []).flatMap(s => [{ url: s.positiveAudioUrl, id: `pos:${s.optionId}` }, { url: s.limitationAudioUrl, id: `lim:${s.optionId}` }]),
    });
    if (!r) return;
    if (r.planSteps?.length) setSteps(r.planSteps);
    if (r.canRetry) { setGraded({ assign: board.assign, infeasible: r.infeasibleOptionIds ?? [], firstDiv: r.firstDivergence ?? null }); return; }
    setGraded(null);
    const model = r.revealed ? r.modelPlanOptionIds?.map((oid, i) => ({ edgeIndex: 0, cardOptionId: oid, slotKey: `slot:${i + 1}` })) : null;
    board.apply(Object.keys(board.assign).map(Number), model ?? null);
    setDone(true); kit.finish();
  };

  return <div className="kid-plan" data-drop-root="">
    <div className="kid-plan-prompt">
      <Spoken kit={kit} id="problem" text={q.prompt ?? ''} className="kid-plan-prompt-text" />
      <Listen kit={kit} clip={{ url: q.audioUrls?.prompt, id: 'problem', text: q.prompt, timings: q.audioWordTimings?.prompt }} label="Nghe vấn đề" />
    </div>
    <div className="kid-plan-track">
      {Array.from({ length: total }, (_, i) => i + 1).map(n => {
        const key = `slot:${n}`, slot = board.dd.slot(key), id = board.at(key)[0], card = cards.find(c => c.id === id);
        const same = id != null && graded?.assign[id] === key;
        const bad = same && graded.infeasible.includes(id), review = same && !bad && graded.firstDiv != null && n - 1 >= graded.firstDiv;   // firstDivergence tính từ 0 (ô n = chỉ số n - 1)
        return <div key={key} className="kid-plan-step">
          <ArrowRight className={`kid-plan-arrow${n === 1 ? ' is-first' : ''}`} aria-hidden="true" />
          <div className="kid-plan-slot" data-drop={slot['data-drop']} data-armed={slot['data-armed']} data-review={review || undefined} onClick={slot.onClick}>
            <b className="kid-plan-label">{`Bước ${n}`}{n > minLen && ' (tuỳ chọn)'}</b>
            {card ? <BoardCard kit={kit} board={board} card={card} done={done} state={bad ? 'info' : done ? 'ok' : undefined} /> : <Plus className="kid-slot-plus" aria-hidden="true" />}
            {bad && <span className="kid-plan-flag">Khó làm được</span>}
            {review && <span className="kid-plan-flag">Xem lại thứ tự</span>}
          </div>
        </div>;
      })}
    </div>
    <Pool kit={kit} board={board} cards={cards} done={done} />
    {done && steps.length > 0 && <div className="kid-plan-notes">
      {steps.map(s => <div key={s.optionId} className="kid-plan-note">
        <b className="kid-plan-note-title">{cards.find(c => c.id === s.optionId)?.text}</b>
        <div className="kid-sides">
          {s.positive && <div className="kid-side is-good" data-reading={kit.reading === `pos:${s.optionId}` || undefined}><ThumbsUp aria-hidden="true" /><p>{s.positive}</p></div>}
          {s.limitation && <div className="kid-side is-think" data-reading={kit.reading === `lim:${s.optionId}` || undefined}><Scale aria-hidden="true" /><p>{s.limitation}</p></div>}
        </div>
      </div>)}
    </div>}
    {!done && <div className="kid-actions">
      <button type="button" className="kid-btn3d is-gold" disabled={!canSubmit} onClick={() => void send()}><Check aria-hidden="true" />Xong</button>
    </div>}
  </div>;
}

/** Hàng trên là câu hướng dẫn; vấn đề (prompt) nằm ở thẻ nổi bật trong sân khấu. */
export const problemPlan: BodyEntry = {
  Body: Age10PlanBody, heading: 'instruction',
  intro: q => [instructionClip(q), { url: q.audioUrls?.prompt, id: 'problem', text: q.prompt, timings: q.audioWordTimings?.prompt }],
};

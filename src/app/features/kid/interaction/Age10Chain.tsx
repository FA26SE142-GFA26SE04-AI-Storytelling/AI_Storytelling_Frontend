'use client';
import { useState } from 'react';
import { ArrowDown, Check, Flag, Plus } from 'lucide-react';
import type { ListeningAttemptResult } from '@/app/types/childReading';
import { BoardCard, Pool, toPlacements, useBoard } from './Age10Board';
import { questionClip, type BodyEntry, type BodyProps } from './kit';
import { Explain, Listen } from './parts';

const SLOTS = ['slot:1', 'slot:2', 'slot:3'];
type Done = Pick<ListeningAttemptResult, 'chainSentences' | 'distractorExplanations'>;

/** Chuỗi nguyên nhân – kết quả: sự kiện mở đầu cố định, bé xếp 3 thẻ nối tiếp; xong thì đọc các câu "vì… nên…" và vì sao thẻ còn lại không thuộc chuỗi. */
function Age10ChainBody({ kit }: BodyProps) {
  const { q } = kit;
  const cards = q.chainCards ?? [];
  const [done, setDone] = useState<Done | null>(null);
  const [matched, setMatched] = useState<number[]>([]);
  const board = useBoard(kit, true, !!done);

  const send = async () => {
    const r = await kit.submit({ placements: toPlacements(board.assign) }, {
      after: res => (res.chainSentences ?? []).map(s => ({ url: s.audioUrl, id: `chain:${s.effectOptionId}` })),
    });
    if (!r) return;
    const ok = (r.linkResults ?? []).filter(l => l.matched).map(l => l.cardOptionId);
    setMatched(ok);
    board.apply(ok, r.revealed ? r.modelPlacements : null);
    if (!r.canRetry) { setDone({ chainSentences: r.chainSentences, distractorExplanations: r.distractorExplanations }); kit.finish(); }
  };

  return <div className="kid-chain" data-drop-root="">
    <div className="kid-chain-track">
      <div className="kid-chain-start">
        <Flag className="kid-chain-start-icon" aria-hidden="true" />
        <span className="kid-chain-start-text">{q.chainStart}</span>
        <Listen kit={kit} clip={{ url: q.audioUrls?.text, id: 'start' }} label="Nghe sự kiện mở đầu" />
      </div>
      {SLOTS.map(key => {
        const slot = board.dd.slot(key), id = board.at(key)[0], card = cards.find(c => c.id === id);
        return <div key={key} className="kid-chain-step">
          <ArrowDown className="kid-chain-arrow" aria-hidden="true" />
          <div className="kid-chain-slot" data-drop={slot['data-drop']} data-armed={slot['data-armed']} onClick={slot.onClick}>
            {card ? <BoardCard kit={kit} board={board} card={card} done={!!done} state={matched.includes(card.id) ? 'ok' : done ? 'info' : undefined} /> : <Plus className="kid-slot-plus" aria-hidden="true" />}
          </div>
        </div>;
      })}
    </div>
    <Pool kit={kit} board={board} cards={cards} done={!!done} />
    {done?.chainSentences?.map(s => <div key={s.effectOptionId} className="kid-chain-sentence" data-reading={kit.reading === `chain:${s.effectOptionId}` || undefined}>
      <p>{s.text}</p>
      <Listen kit={kit} clip={{ url: s.audioUrl, id: `chain:${s.effectOptionId}` }} label="Nghe câu nối" />
    </div>)}
    {!!done?.distractorExplanations?.length && <div className="kid-chain-extra">
      <h3 className="kid-chain-extra-title">Vì sao các thẻ còn lại không thuộc chuỗi?</h3>
      {done.distractorExplanations.map(d => <Explain key={d.optionId} kit={kit} audio={d.audioUrl} text={`${cards.find(c => c.id === d.optionId)?.text ?? ''}: ${d.text}`} />)}
    </div>}
    {!done && <div className="kid-actions">
      <button type="button" className="kid-btn3d is-gold" disabled={kit.busy || SLOTS.some(k => !board.at(k).length)} onClick={() => void send()}><Check aria-hidden="true" />Xong</button>
    </div>}
  </div>;
}

/** Hàng trên là câu hỏi (prompt); sự kiện mở đầu (đọc bằng tiếng "text") nằm ở đầu chuỗi. */
export const consequenceChain: BodyEntry = {
  Body: Age10ChainBody,
  intro: q => [questionClip(q), { url: q.audioUrls?.text, id: 'start' }],
};

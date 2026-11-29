'use client';
import { useState } from 'react';
import { Check, Plus } from 'lucide-react';
import SafeImage from '@/app/components/SafeImage';
import type { InteractionMapNode, ListeningAttemptResult } from '@/app/types/childReading';
import { BoardCard, Pool, toPlacements, useBoard } from './Age10Board';
import { questionClip, type BodyEntry, type BodyProps, type Kit } from './kit';
import { Listen } from './parts';

type CardResult = NonNullable<ListeningAttemptResult['cardResults']>[number];

function Who({ kit, node }: { kit: Kit; node?: InteractionMapNode }) {
  return <div className="kid-compare-subject">
    <SafeImage src={node?.imageUrl} alt="" className="kid-compare-avatar" />
    <b className="kid-compare-name">{node?.name}</b>
    <Listen kit={kit} clip={{ url: node?.audioUrl, id: node?.id }} label={`Nghe tên ${node?.name ?? ''}`} />
  </div>;
}

/** Bảng so sánh: xếp mọi thẻ đặc điểm vào "chỉ có ở A", "cả hai", "chỉ có ở B". Thẻ chưa đúng về chỗ chọn để xếp lại (1 lần). */
function Age10CompareBody({ kit }: BodyProps) {
  const { q } = kit;
  const [a, b] = q.subjects ?? [];
  const cards = q.compareCards ?? [];
  const [done, setDone] = useState(false);
  const [results, setResults] = useState<CardResult[]>([]);
  const board = useBoard(kit, false, done);
  const matched = new Set(results.filter(r => r.matched).map(r => r.cardOptionId));
  const columns = [
    { key: 'column:1', title: `Chỉ có ở ${a?.name ?? ''}` },
    { key: 'column:2', title: 'Cả hai', middle: true },
    { key: 'column:3', title: `Chỉ có ở ${b?.name ?? ''}` },
  ];

  const send = async () => {
    const r = await kit.submit({ placements: toPlacements(board.assign) }, {
      after: res => (res.cardResults ?? []).map(c => ({ url: c.feedbackAudioUrl, id: c.cardOptionId })),
    });
    if (!r) return;
    const graded = r.cardResults ?? [];
    setResults(graded);
    board.apply(graded.filter(c => c.matched).map(c => c.cardOptionId), r.revealed ? r.modelPlacements : null);
    if (!r.canRetry) { setDone(true); kit.finish(); }
  };

  return <div className="kid-compare" data-drop-root="">
    <div className="kid-compare-subjects"><Who kit={kit} node={a} /><Who kit={kit} node={b} /></div>
    <div className="kid-compare-grid">
      {columns.map(col => {
        const slot = board.dd.slot(col.key);
        const ids = board.at(col.key);
        return <div key={col.key} className={`kid-compare-col${col.middle ? ' is-middle' : ''}`} data-drop={slot['data-drop']} data-armed={slot['data-armed']} onClick={slot.onClick}>
          <h3 className="kid-compare-col-title">{col.title}</h3>
          <div className="kid-compare-col-body">
            {ids.map(id => {
              const card = cards.find(c => c.id === id);
              return card && <BoardCard key={id} kit={kit} board={board} card={card} done={done} state={matched.has(id) ? 'ok' : done ? 'info' : undefined} />;
            })}
            {!ids.length && <Plus className="kid-slot-plus" aria-hidden="true" />}
          </div>
        </div>;
      })}
    </div>
    <Pool kit={kit} board={board} cards={cards} done={done} />
    {done && results.some(r => r.feedback) && <div className="kid-stage-card kid-compare-notes">
      {results.filter(r => r.feedback).map(r => <div key={r.cardOptionId} className="kid-compare-note" data-reading={kit.reading === r.cardOptionId || undefined}>
        <p><b>{cards.find(c => c.id === r.cardOptionId)?.text}:</b> {r.feedback}</p>
        <Listen kit={kit} clip={{ url: r.feedbackAudioUrl, id: r.cardOptionId }} label="Nghe giải thích" />
      </div>)}
    </div>}
    {!done && <div className="kid-actions">
      <button type="button" className="kid-btn3d is-gold" disabled={kit.busy || !cards.length || cards.some(c => board.assign[c.id] == null)} onClick={() => void send()}><Check aria-hidden="true" />Xong</button>
    </div>}
  </div>;
}

export const compareTable: BodyEntry = { Body: Age10CompareBody, intro: q => [questionClip(q)] };

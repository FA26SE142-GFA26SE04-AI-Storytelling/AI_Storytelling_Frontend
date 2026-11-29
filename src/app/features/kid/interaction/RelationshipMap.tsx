'use client';
import { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import SafeImage from '@/app/components/SafeImage';
import type { InteractionMapNode, ListeningAttemptResult } from '@/app/types/childReading';
import { Explain } from './parts';
import { useDragDrop } from './useDragDrop';
import { instructionClip, type BodyEntry, type BodyProps } from './kit';

type EdgeResult = NonNullable<ListeningAttemptResult['edgeResults']>[number];

/** Ô nhãn của một đường nối A → B; gỡ các ô chưa hợp sau khi chấm, giữ ô đã đúng (Backend không cho đổi ô đã đúng). */
export function afterGrade(place: Record<number, number>, results: EdgeResult[]): Record<number, number> {
  const next: Record<number, number> = {};
  for (const e of results) {
    if (e.matched) next[e.edgeIndex] = place[e.edgeIndex];
    else if (e.acceptedCardOptionId != null) next[e.edgeIndex] = e.acceptedCardOptionId;   // hết lượt: hệ thống đặt thẻ hợp
  }
  return next;
}

/**
 * Bản đồ mối quan hệ: mỗi đường nối có hướng hiện thành một hàng "A → [ô nhãn to] → B" (dùng được cả màn hẹp), thẻ quan hệ
 * kéo (hoặc chạm thẻ rồi chạm ô) vào ô; một thẻ dùng được cho nhiều đường. Đủ ô thì gửi placements. Ô chưa hợp bật lại
 * (thử lại 1 lần), ô đúng / hết lượt hiện giải thích theo sự kiện trong truyện.
 */
function RelationshipMapBody({ kit }: BodyProps) {
  const { q } = kit;
  const nodes = q.nodes ?? [], edges = q.edges ?? [], cards = q.cards ?? [];
  const [place, setPlace] = useState<Record<number, number>>({});
  const [results, setResults] = useState<EdgeResult[] | null>(null);
  const [done, setDone] = useState(false);
  const locked = (i: number) => !!results?.find(e => e.edgeIndex === i && e.matched) || done;
  const card = (id?: number) => cards.find(c => c.id === id);
  const dd = useDragDrop({
    disabled: kit.busy || done,
    onDrop: (id, key) => { const i = Number(key); if (!locked(i)) setPlace(p => ({ ...p, [i]: id })); },
    onTap: id => { void kit.play([{ url: card(id)?.audioUrl, id }]); },
  });
  const send = async () => {
    const r = await kit.submit({ placements: edges.map(e => ({ edgeIndex: e.index, cardOptionId: place[e.index] })) }, {
      after: res => (res.edgeResults ?? []).map(e => ({ url: e.explanationAudioUrl })),
    });
    if (!r) return;
    const graded = r.edgeResults ?? [];
    setResults(graded);
    setPlace(p => afterGrade(p, graded));
    if (!r.canRetry) { setDone(true); kit.finish(); }
  };
  const node = (id: number) => nodes.find(n => n.id === id);
  const who = (n?: InteractionMapNode) => <span className="kid-node"><SafeImage src={n?.imageUrl} alt="" /><b>{n?.name}</b></span>;

  return <>
    <div className="kid-map" data-drop-root="">
      {edges.map(e => {
        const res = results?.find(x => x.edgeIndex === e.index), c = card(place[e.index]);
        const slot = dd.slot(String(e.index));
        return <div key={e.index} className="kid-map-row">
          {who(node(e.fromNodeId))}
          <ArrowRight aria-hidden="true" className="kid-map-arrow" />
          <button type="button" className="kid-map-slot" data-drop={slot['data-drop']} data-armed={slot['data-armed']}
            data-state={res ? (res.matched ? 'ok' : done ? 'info' : 'retry') : undefined} disabled={locked(e.index) || kit.busy}
            aria-label={`Quan hệ từ ${node(e.fromNodeId)?.name} đến ${node(e.toNodeId)?.name}${c ? `: ${c.text}` : ''}`}
            onClick={() => { if (dd.selected != null) slot.onClick(); else if (c) setPlace(p => { const n = { ...p }; delete n[e.index]; return n; }); }}>
            {c ? <span className="kid-card-text">{c.text}</span> : <span className="kid-map-empty" aria-hidden="true">?</span>}
          </button>
          <ArrowRight aria-hidden="true" className="kid-map-arrow" />
          {who(node(e.toNodeId))}
          {res?.explanation && <div className="kid-map-why"><Explain kit={kit} text={res.explanation} audio={res.explanationAudioUrl} /></div>}
        </div>;
      })}
      {!done && <div className="kid-pool">
        {cards.map(c => <button key={c.id} type="button" className="kid-card" data-reading={kit.reading === c.id || undefined} {...dd.card(c.id)}>
          <span className="kid-card-text">{c.text}</span>
        </button>)}
      </div>}
    </div>
    {!done && <div className="kid-actions">
      <button type="button" className="kid-btn3d is-gold" disabled={kit.busy || edges.some(e => place[e.index] == null)} onClick={() => void send()}><Check aria-hidden="true" />Xong</button>
    </div>}
  </>;
}

export const relationshipMap: BodyEntry = { Body: RelationshipMapBody, intro: q => [instructionClip(q)] };

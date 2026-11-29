'use client';
import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, Handshake, Plus } from 'lucide-react';
import SafeImage from '@/app/components/SafeImage';
import type { InteractionTrack, ListeningAttemptResult } from '@/app/types/childReading';
import { BoardCard, Pool, toPlacements, useBoard } from './Age10Board';
import { questionClip, type BodyEntry, type BodyProps } from './kit';
import { Explain, Listen } from './parts';

type Done = Pick<ListeningAttemptResult, 'crossExplanation' | 'crossExplanationAudioUrl' | 'crossLinks'>;

/** Hai hành trình song song: sự kiện có sẵn là thẻ chữ (có loa), ô trống và "Điểm gặp nhau" bé xếp thẻ vào. Xong thì giải thích hai hành trình nối nhau thế nào. */
function Age10TracksBody({ kit }: BodyProps) {
  const { q } = kit;
  const tracks = q.tracks ?? [], cards = q.cards ?? [], meet = q.meetingSlot ?? 'meet';
  const keys = [...tracks.flatMap(t => t.events.flatMap(e => e.slotKey ? [e.slotKey] : [])), meet];
  const [done, setDone] = useState<Done | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const board = useBoard(kit, true, !!done);
  const subject = (id: number) => q.subjects?.find(s => s.id === id);
  const name = (row: number) => subject(tracks.find(t => t.row === row)?.subjectOptionId ?? -1)?.name ?? `Hàng ${row}`;

  const send = async () => {
    const r = await kit.submit({ placements: toPlacements(board.assign) }, { after: res => [{ url: res.crossExplanationAudioUrl, id: 'cross' }] });
    if (!r) return;
    const graded = r.slotResults ?? [];
    setMatched(graded.filter(s => s.matched).map(s => s.slotKey));
    board.apply(graded.filter(s => s.matched).map(s => s.cardOptionId), r.revealed ? r.modelPlacements : null);
    if (!r.canRetry) { setDone({ crossExplanation: r.crossExplanation, crossExplanationAudioUrl: r.crossExplanationAudioUrl, crossLinks: r.crossLinks }); kit.finish(); }
  };

  const drop = (key: string, cls: string, icon?: boolean) => {
    const slot = board.dd.slot(key), id = board.at(key)[0], card = cards.find(c => c.id === id);
    return <div key={key} className={cls} data-drop={slot['data-drop']} data-armed={slot['data-armed']} onClick={slot.onClick}>
      {card ? <BoardCard kit={kit} board={board} card={card} done={!!done} state={matched.includes(key) ? 'ok' : done ? 'info' : undefined} />
        : icon ? <Handshake className="kid-slot-plus" aria-hidden="true" /> : <Plus className="kid-slot-plus" aria-hidden="true" />}
    </div>;
  };
  const row = (t: InteractionTrack) => <div key={t.row} className="kid-track">
    <div className="kid-track-who"><SafeImage src={subject(t.subjectOptionId)?.imageUrl} alt="" /><b>{name(t.row)}</b></div>
    <div className="kid-track-events">
      {t.events.map(e => e.slotKey ? drop(e.slotKey, 'kid-track-slot') : <div key={e.position} className="kid-track-event" data-reading={kit.reading === `ev:${t.row}:${e.position}` || undefined}>
        <span>{e.text}</span>
        <Listen kit={kit} clip={{ url: e.audioUrl, id: `ev:${t.row}:${e.position}`, text: e.text, timings: e.wordTimings }} label="Nghe sự kiện" />
      </div>)}
    </div>
  </div>;

  return <div className="kid-tracks" data-drop-root="">
    {tracks.slice(0, 1).map(row)}
    <div className="kid-track-meet"><b className="kid-track-meet-title">Điểm gặp nhau</b>{drop(meet, 'kid-track-slot is-meet', true)}</div>
    {tracks.slice(1).map(row)}
    <Pool kit={kit} board={board} cards={cards} done={!!done} />
    {done?.crossExplanation && <Explain kit={kit} text={done.crossExplanation} audio={done.crossExplanationAudioUrl} />}
    {done?.crossLinks?.length ? <div className="kid-track-links">
      {done.crossLinks.map(l => <span key={`${l.fromRow}-${l.toRow}`} className="kid-track-link">
        {l.toRow > l.fromRow ? <ArrowDown aria-hidden="true" /> : <ArrowUp aria-hidden="true" />}{`${name(l.fromRow)} → ${name(l.toRow)}`}
      </span>)}
    </div> : null}
    {!done && <div className="kid-actions">
      <button type="button" className="kid-btn3d is-gold" disabled={kit.busy || keys.some(k => !board.at(k).length)} onClick={() => void send()}><Check aria-hidden="true" />Xong</button>
    </div>}
  </div>;
}

export const parallelTracks: BodyEntry = { Body: Age10TracksBody, intro: q => [questionClip(q)] };

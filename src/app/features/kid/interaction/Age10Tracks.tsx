'use client';
import { useState, type CSSProperties } from 'react';
import { ArrowLeft, ArrowRight, Check, Handshake, Plus } from 'lucide-react';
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
  // Mỗi hành trình là một cột dọc: sự kiện xếp từ trên xuống theo thời gian, thẻ rộng cả cột nên câu dài không bị dựng đứng.
  const lane = (t: InteractionTrack) => <section key={t.row} className="kid-track" aria-label={`Hành trình của ${name(t.row)}`}>
    <div className="kid-track-who"><SafeImage src={subject(t.subjectOptionId)?.imageUrl} alt="" /><b>{name(t.row)}</b></div>
    <ol className="kid-track-events">
      {t.events.map(e => <li key={e.position} className="kid-track-step">
        {e.slotKey ? drop(e.slotKey, 'kid-track-slot') : <div className="kid-track-event" data-reading={kit.reading === `ev:${t.row}:${e.position}` || undefined}>
          <span>{e.text}</span>
          <Listen kit={kit} clip={{ url: e.audioUrl, id: `ev:${t.row}:${e.position}`, text: e.text, timings: e.wordTimings }} label="Nghe sự kiện" />
        </div>}
      </li>)}
    </ol>
  </section>;
  const ready = !keys.some(k => !board.at(k).length);

  return <div className="kid-tracks" data-drop-root="">
    <div className="kid-track-lanes" style={{ '--lanes': Math.max(tracks.length, 1) } as CSSProperties}>{tracks.map(lane)}</div>
    <div className="kid-track-meet"><b className="kid-track-meet-title"><Handshake aria-hidden="true" />Điểm gặp nhau</b>{drop(meet, 'kid-track-slot is-meet', true)}</div>
    {done?.crossExplanation && <Explain kit={kit} text={done.crossExplanation} audio={done.crossExplanationAudioUrl} />}
    {done?.crossLinks?.length ? <div className="kid-track-links">
      {done.crossLinks.map(l => <span key={`${l.fromRow}-${l.toRow}`} className="kid-track-link">
        {l.toRow > l.fromRow ? <ArrowRight aria-hidden="true" /> : <ArrowLeft aria-hidden="true" />}{`${name(l.fromRow)} → ${name(l.toRow)}`}
      </span>)}
    </div> : null}
    {/* Khay thẻ và nút Xong dính ở đáy khung: cuộn tới đâu cũng còn thấy thẻ để kéo vào ô. */}
    {!done && <div className="kid-track-dock">
      {!ready && <p className="kid-track-hint">Kéo thẻ vào ô trống, hoặc chạm thẻ rồi chạm ô.</p>}
      <Pool kit={kit} board={board} cards={cards} done={!!done} />
      <div className="kid-actions">
        <button type="button" className="kid-btn3d is-gold" disabled={kit.busy || !ready} onClick={() => void send()}><Check aria-hidden="true" />Xong</button>
      </div>
    </div>}
  </div>;
}

export const parallelTracks: BodyEntry = { Body: Age10TracksBody, intro: q => [questionClip(q)] };

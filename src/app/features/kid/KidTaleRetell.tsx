'use client';
import { useState } from 'react';
import { Mic, Send, Square, Star, Volume2 } from 'lucide-react';
import Frog from '@/app/components/brand/Frog';
import { showToast } from '@/app/lib/toast';
import { childReadingService } from '@/app/services/childReadingService';
import { RETELL_MAX_BYTES, RETELL_MAX_SECONDS, type StorytellingRetellLevel, type StorytellingRetellResult } from '@/app/types/childReading';
import { clock, Sent } from './KidSummary';
import { useTaleTalk } from './useTaleTalk';

const STARS: Record<StorytellingRetellLevel, number> = { GREAT: 3, GOOD: 2, STARTED: 1, LISTENING: 0 };
const speechOf = (d: StorytellingRetellResult) => ({ text: d.text, audioUrl: d.audioUrl, replyKey: d.replyKey });

/** Bé kể lại truyện cho Tale: Tale nghe, khen theo mức bé nhớ, gợi ý đoạn còn thiếu và mời kể tiếp. */
export default function KidTaleRetell({ token, sessionId, active, say, hush, onClosed }: { token: string; sessionId: number; active: boolean; say: (text: string) => void; hush: () => void; onClosed?: () => void }) {
  const [told, setTold] = useState<number[]>([]);
  const [sending, setSending] = useState(false);
  const [sentText, setSentText] = useState('');
  const talk = useTaleTalk<StorytellingRetellResult>({
    active, maxBytes: RETELL_MAX_BYTES, maxSeconds: RETELL_MAX_SECONDS, say, hush, speechOf, onClosed,
    send: async (audio, signal) => {
      const r = await childReadingService.storytellingRetell(token, sessionId, audio, told, signal);
      if (r.success && r.data) setTold(r.data.toldSceneIds);
      return r;
    },
  });
  const level = talk.speech ? talk.data?.level ?? null : null;
  const stars = level ? STARS[level] : 0;
  const complete = !!talk.data && talk.data.sceneCount > 0 && told.length >= talk.data.sceneCount;

  const sendParents = async () => {
    if (!talk.blob || sending) return;
    setSending(true);
    const r = await childReadingService.summaryRecording(token, sessionId, talk.blob);
    setSending(false);
    if (r.success && r.data) setSentText(r.data.message); else showToast(r.message, 'err');
  };

  return <section className="kid-tale-talk" aria-label="Kể lại cho Tale nghe" aria-busy={talk.busy}>
    <Frog mood={talk.busy || talk.recording ? 'think' : stars > 0 ? 'happy' : 'idle'} size={84} />
    {stars > 0 && <p className="kid-tale-stars" role="img" aria-label={`${stars} trên 3 sao`}>
      {[1, 2, 3].map(n => <Star key={n} className={n <= stars ? 'on' : ''} aria-hidden="true" />)}
    </p>}
    <p className="kid-tale-line" role="status">
      {talk.recording ? 'Tale đang nghe em kể…' : talk.busy ? 'Tale đang nghĩ…' : talk.speech?.text ?? 'Em nhớ gì thì kể cho Tale nghe nhé.'}
    </p>
    <div className="kid-actions">
      {talk.recording
        ? <button type="button" className="kid-btn3d is-gold" onClick={talk.stop}><Square aria-hidden="true" />Kể xong ({clock(talk.seconds)})</button>
        : <button type="button" className="kid-btn3d is-sky" disabled={talk.busy} onClick={() => void talk.start()}><Mic aria-hidden="true" />{complete ? 'Kể lại lần nữa' : told.length ? 'Kể tiếp' : 'Bấm để kể'}</button>}
      {talk.speech && !talk.recording && !talk.busy && <button type="button" className="kid-btn3d is-sky kid-btn-icon" aria-label="Nghe lại lời Tale" title="Nghe lại lời Tale" onClick={talk.replay}><Volume2 aria-hidden="true" /></button>}
      {level && talk.blob && !talk.recording && !talk.busy && !sentText && <button type="button" className="kid-btn3d is-gold" disabled={sending} onClick={() => void sendParents()}><Send aria-hidden="true" />Gửi bố mẹ nghe</button>}
    </div>
    {sentText && <Sent text={sentText} />}
  </section>;
}

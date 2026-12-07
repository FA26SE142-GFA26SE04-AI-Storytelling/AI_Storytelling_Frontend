'use client';
import { useEffect, useRef, useState } from 'react';
import SafeImage from '@/app/components/SafeImage';
import { bounce, shake } from '@/app/lib/motion';
import type { InteractionLetterOption, ListeningStepsRequest } from '@/app/types/childReading';
import LetterTrace from './LetterTrace';
import VoiceTry from './VoiceTry';
import { questionClip, type BodyEntry, type BodyProps } from './kit';

type Step = ListeningStepsRequest['sound'];

/**
 * Tên nhân vật và chữ cái: chọn chữ còn thiếu (chọn lại 1 lần) → đọc to theo âm mẫu và tô chữ theo nét mờ (cùng lúc, thứ tự tùy bé) → khen.
 * Bước đọc âm và tô chữ chỉ ghi "đã thử"/"bỏ qua" qua listeningSteps, gửi SAU attempt chọn chữ (Backend trả 409 nếu chưa chọn);
 * bé đóng hộp giữa chừng thì bước chưa làm ghi là bỏ qua.
 */
function CharacterLetterBody({ kit }: BodyProps) {
  const { q } = kit;
  const letters = q.letterOptions ?? [];
  const [phase, setPhase] = useState<'pick' | 'practice' | 'done'>('pick');
  const [tried, setTried] = useState<number[]>([]);
  const [letter, setLetter] = useState<InteractionLetterOption | null>(null);
  const [matched, setMatched] = useState(false);
  const steps = useRef<{ picked: boolean; sent: boolean; sound?: Step; trace?: Step; praise?: string | null }>({ picked: false, sent: false });
  const sendSteps = () => {
    const s = steps.current;
    if (!s.picked || s.sent) return;
    s.sent = true;
    void kit.steps({ sound: s.sound ?? 'skipped', trace: s.trace ?? 'skipped' });
  };
  const sendRef = useRef(sendSteps);
  useEffect(() => { sendRef.current = sendSteps; });
  useEffect(() => () => sendRef.current(), []);

  const pick = async (o: InteractionLetterOption, el: HTMLElement) => {
    const r = await kit.submit({ optionId: o.id }, { lead: [{ url: o.soundAudioUrl, id: o.id }] });
    if (!r) return;
    steps.current.picked = true;
    if (r.canRetry) { shake(el); setTried(v => [...v, o.id]); return; }
    steps.current.praise = r.matched ? r.feedback : null;
    setLetter(r.matched ? o : letters.find(l => l.id === r.correctOptionId) ?? o);
    setMatched(r.matched === true);
    requestAnimationFrame(() => bounce(document.querySelector<HTMLElement>('.kid-stage .kid-name-unit.is-blank')));
    setPhase('practice');
  };
  // Đọc to và tô chữ hiện cùng lúc, bé làm cái nào trước cũng được; xong cả hai mới khen.
  const partDone = (part: 'sound' | 'trace', t: boolean) => {
    steps.current[part] = t ? 'tried' : 'skipped';
    if (!steps.current.sound || !steps.current.trace) return;
    sendSteps();
    setPhase('done');
    kit.say(steps.current.praise || 'Bé làm tốt lắm!', 'ok', kit.q.audioUrls?.match);
    kit.finish();
  };

  return <>
    <div className="kid-stage-pic is-letter" data-compact={phase !== 'pick' || undefined}>
      {q.characterImageUrl && <SafeImage src={q.characterImageUrl} alt={q.characterName ?? ''} className="kid-letter-hero" />}
      <div className="kid-name" aria-label={q.maskedName ?? undefined}>
        {(q.nameUnits ?? []).map((u, i) => u == null
          ? <span key={i} className="kid-name-unit is-blank display" data-state={letter ? (matched ? 'ok' : 'info') : undefined}>{letter?.text ?? '?'}</span>
          : !u.trim() ? <span key={i} className="kid-name-space" aria-hidden />
          : <span key={i} className="kid-name-unit display">{u}</span>)}
      </div>
    </div>
    {phase === 'pick' && <div className="kid-letters">
      {letters.map(o => <button key={o.id} type="button" className="kid-letter display" data-state={tried.includes(o.id) ? 'tried' : undefined}
        data-reading={kit.reading === o.id || undefined} disabled={kit.busy || tried.includes(o.id)} onClick={e => void pick(o, e.currentTarget)}>{o.text}</button>)}
    </div>}
    {/* Giữ lại khi xong để chữ vừa tô nhấp nháy xanh trước khi hộp tự đóng. */}
    {phase !== 'pick' && letter &&<div className="kid-stage-card kid-letter-practice">
      <VoiceTry kit={kit} plain text={letter.text} sample={{ url: letter.soundAudioUrl, id: 'sound' }} maxRetries={q.maxVoiceRetries ?? 2}
        onDone={t => partDone('sound', t)} />
      <LetterTrace kit={kit} letter={letter.text} onDone={t => partDone('trace', t)} />
    </div>}
  </>;
}

export const characterLetter: BodyEntry = {
  Body: CharacterLetterBody,
  intro: q => [questionClip(q), { url: q.audioUrls?.name, id: 'name' }],
};

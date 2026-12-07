'use client';
import { useRef, useState } from 'react';
import { ArrowRight, UserRound } from 'lucide-react';
import { shake } from '@/app/lib/motion';
import type { InteractionLine } from '@/app/types/childReading';
import Spoken from './Spoken';
import VoiceTry from './VoiceTry';
import { Listen } from './parts';
import { useDragDrop } from './useDragDrop';
import type { BodyEntry, BodyProps } from './kit';

const same = (a?: string | null, b?: string | null) => (a ?? '').trim().toLowerCase() === (b ?? '').trim().toLowerCase();
const lineClip = (l: InteractionLine) => ({ url: l.audioUrl, id: l.id, text: l.text, timings: l.wordTimings });

/**
 * Đọc luân phiên: bé chọn vai (gửi attempt {speaker} NGAY lúc chọn, vì Backend chỉ chấm lời của vai đã chọn — chưa chọn thì
 * read-aloud-practice trả 409). Hệ thống đọc lời vai kia (chữ sáng theo giọng); tới lượt bé thì lời sáng lên, bé nhấn mic,
 * chấm mềm theo từng lượt (lineId), có Bỏ qua. Hết đoạn thì khen, trừ khi bé bỏ qua mọi lượt của mình.
 */
function AlternateReadingBody({ kit }: BodyProps) {
  const { q } = kit;
  const lines = q.lines ?? [];
  const [speaker, setSpeaker] = useState<string | null>(null);
  const [at, setAt] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [done, setDone] = useState(false);
  const tried = useRef(false);   // bé đã nói ít nhất một lượt (bấm Bỏ qua mọi lượt thì không khen)

  const go = async (i: number, me: string) => {
    if (kit.closed()) return;
    const line = lines[i];
    if (!line) {
      setAt(lines.length); setDone(true);
      if (tried.current) kit.say('Bé đọc hay quá!', 'ok', q.audioUrls?.match);
      else kit.say('Không sao, mình đọc tiếp nhé!', 'info');
      kit.finish();
      return;
    }
    setAt(i);
    if (same(line.speaker, me)) return;   // lượt của bé: chờ VoiceTry
    setPlaying(true);
    const heard = await kit.play([lineClip(line)]);
    setPlaying(false);
    if (heard) void go(i + 1, me);   // bị ngắt (bé bấm thứ khác) thì chờ bé bấm "Tiếp"
  };
  const choose = async (name: string) => {
    const r = await kit.submit({ speaker: name }, { quiet: true });
    if (!r) return;
    // Mở lại giữa chừng: Backend giữ vai đã chọn lần trước.
    const me = r.speaker ?? name;
    setSpeaker(me);
    void go(0, me);
  };

  if (!speaker) return <div className="kid-stage-card kid-roles">
    {(q.characters ?? []).map(c => <button key={c} type="button" className="kid-role" disabled={kit.busy} onClick={() => void choose(c)}>
      <UserRound aria-hidden="true" /><span className="kid-card-text">{c}</span>
    </button>)}
  </div>;

  return <div className="kid-stage-card kid-dialog">
    {lines.map((l, i) => {
      const mine = same(l.speaker, speaker), current = i === at;
      return <div key={l.id} className="kid-line" data-me={mine || undefined} data-current={current || undefined} data-past={i < at || undefined}>
        <b className="kid-line-who">{l.speaker}{mine ? ' (bé)' : ''}</b>
        {current && mine && !done
          ? <VoiceTry key={l.id} kit={kit} text={l.text} sample={lineClip(l)} lineId={l.id} maxRetries={q.maxVoiceRetries ?? 2} onDone={t => { if (t) tried.current = true; void go(i + 1, speaker); }} />
          : <Spoken kit={kit} id={l.id} text={l.text} className="kid-line-text" />}
        {current && !mine && !playing && !done && <button type="button" className="kid-btn3d is-sky kid-btn-icon" aria-label="Tiếp" title="Tiếp" onClick={() => void go(i + 1, speaker)}><ArrowRight aria-hidden="true" /></button>}
      </div>;
    })}
  </div>;
}

/**
 * Nối nguyên nhân và kết quả: kéo thẻ "chuyện xảy ra" vào thẻ "vì sao" (hoặc chạm rồi chạm). Mỗi lần gửi một cặp;
 * cặp đúng sáng xanh, chưa đúng thì thẻ bật lại (thử lại 1 lần), hết lượt thì hệ thống nối sẵn (matchedCauseOptionId).
 * Xong cả 3 (completed) thì đọc lại thành câu "Vì… nên…".
 */
function CauseEffectBody({ kit }: BodyProps) {
  const { q } = kit;
  const effects = q.effects ?? [], causes = q.causes ?? [];
  const [pairs, setPairs] = useState<Record<number, { cause: number; ok: boolean }>>({});
  const [chain, setChain] = useState<{ effectOptionId: number; text: string; audioUrl?: string | null }[] | null>(null);
  const audioOf = (id: number) => [...effects, ...causes].find(c => c.id === id)?.audioUrl;
  const link = async (effectId: number, causeId: number) => {
    if (pairs[effectId] || chain) return;
    const r = await kit.submit({ optionId: effectId, targetOptionId: causeId }, {
      lead: [{ url: audioOf(effectId), id: effectId }],
      after: res => res.completed ? (res.chainSentences ?? []).map(c => ({ url: c.audioUrl, id: `chain${c.effectOptionId}` })) : [],
    });
    if (!r) return;
    if (r.canRetry) { shake(document.querySelector<HTMLElement>(`.kid-stage [data-id="${effectId}"]`)); return; }
    // Đúng hoặc hết lượt: Backend nói cặp đúng (cả khi mở lại mà thẻ đã xong từ trước).
    setPairs(p => ({ ...p, [effectId]: { cause: r.matchedCauseOptionId ?? causeId, ok: r.matched === true } }));
    if (r.completed) { setChain(r.chainSentences ?? []); kit.finish(); }
  };
  const dd = useDragDrop({ disabled: kit.busy || !!chain, onDrop: (id, key) => void link(id, Number(key)), onTap: id => { void kit.play([{ url: audioOf(id), id }]); } });
  const pairOf = (causeId: number) => Object.entries(pairs).find(([, p]) => p.cause === causeId);

  return <>
    <div className="kid-pairs" data-drop-root="">
      {effects.some(e => !pairs[e.id]) && <div className="kid-pairs-col">
        <h3 className="kid-pairs-h display">Chuyện xảy ra</h3>
        {effects.filter(e => !pairs[e.id]).map(e => <button key={e.id} type="button" className="kid-card" data-id={e.id} disabled={!!chain}
          data-reading={kit.reading === e.id || undefined} {...dd.card(e.id)}><span className="kid-card-text">{e.text}</span></button>)}
      </div>}
      <div className="kid-pairs-col">
        <h3 className="kid-pairs-h display">Vì sao</h3>
        {causes.map(c => {
          const paired = pairOf(c.id), effect = paired && effects.find(e => e.id === Number(paired[0]));
          return <div key={c.id} className="kid-cause" data-state={paired ? (paired[1].ok ? 'ok' : 'info') : undefined}>
            <button type="button" className="kid-cause-drop" disabled={!!paired || !!chain} aria-label={`Nối vào: ${c.text}`} {...dd.slot(String(c.id))}>
              <span className="kid-card-text">{c.text}</span>
            </button>
            <Listen kit={kit} clip={{ url: c.audioUrl, id: c.id }} label={`Nghe: ${c.text}`} />
            {effect && <span className="kid-cause-effect">{effect.text}</span>}
          </div>;
        })}
      </div>
    </div>
    {chain && chain.length > 0 && <div className="kid-stage-card kid-chain">
      {chain.map(c => <Spoken key={c.effectOptionId} kit={kit} id={`chain${c.effectOptionId}`} text={c.text} className="kid-chain-line" />)}
    </div>}
  </>;
}

export const alternateReading: BodyEntry = { Body: AlternateReadingBody };
export const causeEffect: BodyEntry = { Body: CauseEffectBody, intro: q => [{ url: q.audioUrls?.instruction, id: 'prompt', text: q.instruction }] };

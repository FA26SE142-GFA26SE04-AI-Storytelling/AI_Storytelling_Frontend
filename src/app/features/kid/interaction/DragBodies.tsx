'use client';
import { useState } from 'react';
import { Check, RotateCcw, Volume2 } from 'lucide-react';
import SafeImage from '@/app/components/SafeImage';
import { bounce, shake } from '@/app/lib/motion';
import OrderBoard from './OrderBoard';
import VoiceTry from './VoiceTry';
import { useDragDrop } from './useDragDrop';
import { canRetry, type BodyEntry, type BodyProps, type Clip } from './kit';

const byData = (id: number | string) => document.querySelector<HTMLElement>(`.kid-stage [data-id="${id}"]`);

/**
 * Làm theo hành động nhân vật: kéo một vật vào chỗ đích (hoặc chạm vật rồi chạm đích).
 * Chưa đúng thì vật quay về chỗ cũ, thử lại 1 lần; hết lượt thì hệ thống làm mẫu (đặt vật đúng vào đích).
 */
function FollowActionBody({ kit }: BodyProps) {
  const { q } = kit;
  const items = q.actionItems ?? [];
  const target = q.actionTarget;
  const [inside, setInside] = useState<number | null>(null);
  const [ok, setOk] = useState(false);
  const [done, setDone] = useState(false);
  const audioOf = (id: number) => items.find(i => i.id === id)?.audioUrl;
  const put = async (id: number) => {
    if (!target || done) return;
    setInside(id);
    const r = await kit.submit({ optionId: id, targetOptionId: target.id });
    if (!r) { setInside(null); return; }
    if (r.canRetry) { setInside(null); requestAnimationFrame(() => shake(byData(id))); return; }
    if (r.matched) setOk(true); else setInside(r.correctOptionId ?? null);
    bounce(byData('target'));
    setDone(true); kit.finish();
  };
  const dd = useDragDrop({ disabled: done || kit.busy, onDrop: id => void put(id), onTap: id => { void kit.play([{ url: audioOf(id), id }]); } });
  const held = items.find(i => i.id === inside);
  // Có ảnh kết quả: khi vật đã vào đích (bé thả đúng, hoặc hệ thống làm mẫu) thì ảnh đích đổi thành MỘT hình đã có vật, không hiện thẻ vật riêng.
  const resultUrl = q.actionResultImageUrl || null;
  const showResult = !!resultUrl && done && inside != null;
  if (!target) return null;
  return <div className="kid-follow" data-drop-root="">
    <div className="kid-stage-pic is-follow">
      <button type="button" className="kid-target" data-id="target" data-state={ok ? 'ok' : undefined} disabled={done} aria-label={`Đặt vào ${target.name}`} {...dd.slot('target')}>
        <SafeImage key={showResult ? 'result' : 'base'} className={showResult ? 'kid-target-result' : undefined}
          src={showResult ? resultUrl : target.imageUrl} alt="" draggable={false} />
        <span className="kid-card-text">{target.name}</span>
      </button>
      {held && !resultUrl && <button type="button" className="kid-target-item" data-reading={kit.reading === held.id || undefined}
        aria-label={`Nghe ${held.name}`} onClick={() => void kit.play([{ url: held.audioUrl, id: held.id }])}>
        <SafeImage src={held.imageUrl} alt="" draggable={false} />
        <span className="kid-card-text">{held.name}</span><Volume2 aria-hidden="true" />
      </button>}
    </div>
    <div className="kid-pool pics">
      {items.filter(i => i.id !== inside).map(i => <button key={i.id} type="button" className="kid-card pic" data-id={i.id} disabled={done}
        data-reading={kit.reading === i.id || undefined} aria-label={i.name} {...dd.card(i.id)}>
        <SafeImage src={i.imageUrl} alt="" draggable={false} /><span className="kid-card-text">{i.name}</span>
      </button>)}
    </div>
  </div>;
}

/**
 * Sắp xếp thẻ (tuổi 7: 3 thẻ tranh vào 3 ô đánh số). Chưa khớp thì các thẻ về chỗ cũ, có nút nghe lại cảnh;
 * hết lượt thì hệ thống xếp mẫu và đọc lại theo thứ tự.
 */
function EventOrderingBody({ kit }: BodyProps) {
  const { q } = kit;
  const cards = q.options;
  const empty = () => cards.map(() => null);
  const [slots, setSlots] = useState<(number | null)[]>(empty);
  const [ok, setOk] = useState(false);
  const [replays, setReplays] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const audioOf = (id: number) => cards.find(c => c.id === id)?.audioUrl;
  const send = async () => {
    const order = slots.filter((v): v is number => v != null);
    const r = await kit.submit({ orderedOptionIds: order }, {
      after: res => res.revealed && res.correctOrderOptionIds ? res.correctOrderOptionIds.map(id => ({ url: audioOf(id), id })) : [],
    });
    if (!r) return;
    // shortcut: Backend không trả thẻ nào đặt sai nên cả 3 thẻ đều về chỗ cũ (đặc tả: chỉ thẻ sai); Backend trả danh sách thẻ sai thì chỉ gỡ các thẻ đó.
    if (canRetry(r)) { setSlots(empty()); setReplays(r.replaySceneIndexes ?? []); return; }
    if (r.revealed && r.correctOrderOptionIds) setSlots(r.correctOrderOptionIds); else setOk(r.matched === true);
    setDone(true); kit.finish();
  };
  return <>
    <OrderBoard kit={kit} cards={cards} slots={slots} onSlots={setSlots} locked={done || kit.busy} state={ok ? 'ok' : null} numbered pics={cards.some(c => c.imageUrl)} />
    {!done && <div className="kid-actions">
      {replays.map(i => <button key={i} type="button" className="kid-btn3d is-sky" onClick={() => kit.replay(i)}><Volume2 aria-hidden="true" />Nghe lại cảnh {i + 1}</button>)}
      <button type="button" className="kid-btn3d is-sky kid-btn-icon" aria-label="Xếp lại" title="Xếp lại" disabled={kit.busy || slots.every(v => v == null)} onClick={() => setSlots(empty())}><RotateCcw aria-hidden="true" /></button>
      <button type="button" className="kid-btn3d is-gold" disabled={kit.busy || slots.some(v => v == null)} onClick={() => void send()}><Check aria-hidden="true" />Xong</button>
    </div>}
  </>;
}

/**
 * Ghép từ thành câu rồi đọc to: chạm thẻ để nghe, kéo vào các ô. Ghép xong hệ thống đọc câu (chữ sáng theo giọng);
 * chưa đúng thì "nghe lạ quá" và ghép lại 1 lần, vẫn chưa đúng thì hiện câu đúng. Sau đó bé đọc to cả câu (có Bỏ qua).
 */
function SentenceBuilderBody({ kit }: BodyProps) {
  const { q } = kit;
  const cards = q.wordCards ?? [];
  const empty = () => Array.from({ length: q.slotCount ?? cards.length }, () => null);
  const [slots, setSlots] = useState<(number | null)[]>(empty);
  const [ok, setOk] = useState(false);
  const [built, setBuilt] = useState<{ text: string; sample: Clip } | null>(null);
  const textOf = (ids: number[]) => ids.map(id => cards.find(c => c.id === id)?.text.trim() ?? '').join(' ');
  const send = async () => {
    const order = slots.filter((v): v is number => v != null);
    const box: { sample: Clip | null } = { sample: null };
    const r = await kit.submit({ orderedOptionIds: order }, {
      after: res => {
        if (res.canRetry) return [];
        box.sample = { url: res.sentenceAudioUrl, id: 'sentence', text: textOf(res.matched ? order : res.correctOrderOptionIds ?? order), timings: res.sentenceWordTimings };
        return [box.sample];
      },
    });
    if (!r) return;
    if (r.canRetry) { setSlots(empty()); return; }
    if (r.matched) setOk(true); else if (r.correctOrderOptionIds) setSlots(r.correctOrderOptionIds);
    if (box.sample) setBuilt({ text: box.sample.text ?? '', sample: box.sample });
  };
  return <>
    <OrderBoard kit={kit} cards={cards} slots={slots} onSlots={setSlots} locked={!!built || kit.busy} state={ok ? 'ok' : null} />
    {built
      ? <div className="kid-stage-card"><VoiceTry kit={kit} text={built.text} sample={built.sample} maxRetries={q.maxVoiceRetries ?? 2} onDone={() => kit.finish()} /></div>
      : <div className="kid-actions">
        <button type="button" className="kid-btn3d is-sky kid-btn-icon" aria-label="Xếp lại" title="Xếp lại" disabled={kit.busy || slots.every(v => v == null)} onClick={() => setSlots(empty())}><RotateCcw aria-hidden="true" /></button>
        <button type="button" className="kid-btn3d is-gold" disabled={kit.busy || slots.some(v => v == null)} onClick={() => void send()}><Check aria-hidden="true" />Xong</button>
      </div>}
  </>;
}

export const followAction: BodyEntry = { Body: FollowActionBody };
export const eventOrdering: BodyEntry = { Body: EventOrderingBody };
export const sentenceBuilder: BodyEntry = { Body: SentenceBuilderBody };

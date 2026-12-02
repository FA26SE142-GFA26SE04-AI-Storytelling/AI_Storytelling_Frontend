'use client';
import { useRef, useState } from 'react';
import { Hand, Lightbulb } from 'lucide-react';
import SafeImage from '@/app/components/SafeImage';
import { bounce, shake } from '@/app/lib/motion';
import type { InteractionOption } from '@/app/types/childReading';
import { Explain, Listen } from './parts';
import { questionClip, type BodyEntry, type BodyProps } from './kit';

const mark = (i: number) => String.fromCharCode(65 + i);

/** Câu đố logic: nghe các dữ kiện đánh số rồi chọn một đáp án; sai lần 1 thì chọn lại, xong thì dữ kiện đã dùng sáng xanh và có lời giải thích. */
function Age10PuzzleBody({ kit }: BodyProps) {
  const { q } = kit;
  const facts = q.facts ?? [], options = q.options ?? [];
  const gridRef = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  const [tried, setTried] = useState<number[]>([]);
  const [right, setRight] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const [usedFacts, setUsedFacts] = useState<number[]>([]);
  const [explain, setExplain] = useState<{ text: string; audio: string | null } | null>(null);
  const pics = options.some(o => o.imageUrl);

  const pick = async (o: InteractionOption, el: HTMLElement) => {
    setChosen(o.id);
    const r = await kit.submit({ optionId: o.id }, { after: res => [{ url: res.explanationAudioUrl }] });
    if (!r) { setChosen(null); return; }
    if (r.usedFactOptionIds?.length) setUsedFacts(r.usedFactOptionIds);
    if (r.explanation) setExplain({ text: r.explanation, audio: r.explanationAudioUrl ?? null });
    if (r.canRetry) { shake(el); setTried(v => [...v, o.id]); setChosen(null); return; }
    const ok = r.matched === true ? o.id : r.correctOptionId ?? null;
    setRight(ok);
    if (r.matched === false) setChosen(null);
    if (ok != null) bounce(gridRef.current?.querySelector<HTMLElement>(`[data-id="${ok}"]`) ?? null);
    setDone(true);
    kit.finish();
  };

  return <>
    {facts.length > 0 && <section className="kid-puzzle-group" aria-labelledby="kid-puzzle-hints">
      <h3 id="kid-puzzle-hints" className="kid-puzzle-group-title hints"><Lightbulb aria-hidden="true" />Gợi ý</h3>
      <ol className="kid-puzzle-facts">
        {facts.map((f, i) => <li key={f.id} className="kid-puzzle-fact" data-state={usedFacts.includes(f.id) ? 'ok' : undefined} data-reading={kit.reading === f.id || undefined}>
          <span className="kid-puzzle-fact-num" aria-hidden="true">{i + 1}</span>
          <span className="kid-puzzle-fact-text">{f.text}</span>
          <Listen kit={kit} clip={{ url: f.audioUrl, id: f.id, text: f.text, timings: f.wordTimings }} label={`Nghe gợi ý ${i + 1}`} />
        </li>)}
      </ol>
    </section>}
    <section className="kid-puzzle-group" aria-labelledby="kid-puzzle-answers">
      <h3 id="kid-puzzle-answers" className="kid-puzzle-group-title answers"><Hand aria-hidden="true" />Chọn câu trả lời</h3>
      <div ref={gridRef} className={`kid-answer-grid${pics ? ' pics' : ''}`}>
        {options.map((o, i) => <div key={o.id} className="kid-answer-cell">
          <button type="button" className={`kid-answer${pics ? ' pic' : ''}`} data-id={o.id} aria-pressed={chosen === o.id}
            data-reading={kit.reading === o.id || undefined} data-state={right === o.id ? 'ok' : tried.includes(o.id) ? 'tried' : undefined}
            disabled={kit.busy || done || tried.includes(o.id)} onClick={e => void pick(o, e.currentTarget)}>
            {o.imageUrl && <SafeImage src={o.imageUrl} alt="" />}
            <span className="kid-answer-body">
              <span className="kid-answer-mark" aria-hidden="true">{mark(i)}</span>
              <span className="kid-answer-text">{o.text}</span>
            </span>
          </button>
          <Listen kit={kit} clip={{ url: o.audioUrl, id: o.id }} label={`Nghe đáp án ${mark(i)}`} />
        </div>)}
      </div>
    </section>
    {explain && <Explain kit={kit} text={explain.text} audio={explain.audio} />}
  </>;
}

/** Đọc câu hỏi, rồi từng dữ kiện, rồi từng đáp án A, B, C theo đúng thứ tự trên màn hình. */
export const logicPuzzle: BodyEntry = {
  Body: Age10PuzzleBody,
  intro: q => [questionClip(q),
    ...(q.facts ?? []).map(f => ({ url: f.audioUrl, id: f.id, text: f.text, timings: f.wordTimings })),
    ...(q.options ?? []).map(o => ({ url: o.audioUrl, id: o.id }))],
};

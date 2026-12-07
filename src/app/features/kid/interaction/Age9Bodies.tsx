'use client';
import { useState } from 'react';
import { Check, Scale, Sparkles, ThumbsDown, ThumbsUp, TrendingUp } from 'lucide-react';
import { shake } from '@/app/lib/motion';
import type { InteractionCard, ListeningAttemptRequest, ListeningAttemptResult } from '@/app/types/childReading';
import FreeAnswer from './FreeAnswer';
import Spoken from './Spoken';
import { Explain, Listen } from './parts';
import { instructionClip, type BodyEntry, type BodyProps, type Kit } from './kit';

const VERDICT_ICON: Record<string, typeof ThumbsUp> = { reasonable: ThumbsUp, notYet: ThumbsDown, couldBeBetter: TrendingUp };
const textClip = (kit: Kit, id: string, text?: string | null) => ({ url: kit.q.audioUrls?.text, id, text, timings: kit.q.audioWordTimings?.text });
export const modelEditorClips = (result: ListeningAttemptResult) => (result.modelSentenceAudioUrls ?? []).map((url, index) => ({
  url, id: result.modelKeptOptionIds?.[index],
}));

/** Một lựa chọn soạn sẵn (lý do, kết quả "nếu… thì…"): thẻ chữ có loa riêng. */
function CardChoice({ kit, card, picked, disabled, onPick }: { kit: Kit; card: InteractionCard; picked: boolean; disabled: boolean; onPick: () => void }) {
  return <div className="kid-answer-cell">
    <button type="button" className="kid-answer" aria-pressed={picked} data-reading={kit.reading === card.id || undefined} disabled={disabled} onClick={onPick}>
      <span className="kid-answer-body"><span className="kid-answer-text">{card.text}</span></span>
    </button>
    <Listen kit={kit} clip={{ url: card.audioUrl, id: card.id }} label={`Nghe: ${card.text}`} />
  </div>;
}

/**
 * Phiên tòa nhân vật: nghe tình huống → chọn nhận định → chọn 1 lý do soạn sẵn, hoặc gõ / nói ý riêng.
 * Không nói đúng sai: hiện hai mặt (điểm tốt, điều cần cân nhắc) theo lý do; ý riêng thì Backend cảm ơn.
 */
function CharacterTrialBody({ kit }: BodyProps) {
  const { q } = kit;
  const [verdict, setVerdict] = useState<string | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<ListeningAttemptResult | null>(null);
  const send = async (body: ListeningAttemptRequest) => {
    const r = await kit.submit({ verdict: verdict!, ...body }, { quiet: true });
    if (!r) { setPicked(null); return; }
    setResult(r);
    kit.say(r.feedback || 'Mình cùng xem hai mặt của việc này nhé.', r.feedback ? 'ok' : 'info');
    void kit.play([{ url: r.feedbackAudioUrl }, { url: r.positiveAudioUrl, id: 'positive' }, { url: r.limitationAudioUrl, id: 'limitation' }]);
    kit.finish();
  };
  const done = !!result;
  return <>
    <div className="kid-stage-card kid-passage">
      <Spoken kit={kit} id="situation" text={q.situation ?? ''} className="kid-passage-text" />
      <Listen kit={kit} clip={textClip(kit, 'situation', q.situation)} label="Nghe tình huống" />
    </div>
    <div className="kid-verdicts" role="group" aria-label="Bé thấy việc này thế nào?">
      {(q.verdicts ?? []).map(v => {
        const Icon = VERDICT_ICON[v.code] ?? Sparkles;
        return <button key={v.code} type="button" className="kid-verdict" aria-pressed={verdict === v.code} disabled={done || kit.busy} onClick={() => setVerdict(v.code)}>
          <Icon aria-hidden="true" /><span>{v.label}</span>
        </button>;
      })}
    </div>
    {verdict && !done && <>
      <div className="kid-answer-grid">
        {(q.reasons ?? []).map(c => <CardChoice key={c.id} kit={kit} card={c} picked={picked === c.id} disabled={kit.busy}
          onPick={() => { setPicked(c.id); void send({ reasonOptionId: c.id }); }} />)}
      </div>
      {q.allowsFreeAnswer && <FreeAnswer kit={kit} maxLength={q.freeAnswerMaxLength ?? 100} onText={t => void send({ freeText: t })} onVoice={() => void send({ freeVoice: true })} />}
    </>}
    {result && (result.positive || result.limitation) && <div className="kid-sides">
      {result.positive && <div className="kid-side is-good" data-reading={kit.reading === 'positive' || undefined}><ThumbsUp aria-hidden="true" /><p>{result.positive}</p></div>}
      {result.limitation && <div className="kid-side is-think" data-reading={kit.reading === 'limitation' || undefined}><Scale aria-hidden="true" /><p>{result.limitation}</p></div>}
    </div>}
  </>;
}

/** "Nếu… thì…": chọn 1 kết quả soạn sẵn (Backend giải thích) hoặc gõ / nói ý riêng (Backend cảm ơn, không chấm). */
function WhatIfBody({ kit }: BodyProps) {
  const { q } = kit;
  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const send = async (body: ListeningAttemptRequest) => {
    const r = await kit.submit(body);
    if (!r) { setPicked(null); return; }
    setDone(true); kit.finish();
  };
  return <>
    <div className="kid-stage-card kid-passage">
      <Spoken kit={kit} id="question" text={q.question ?? ''} className="kid-passage-text" />
      <Listen kit={kit} clip={textClip(kit, 'question', q.question)} label="Nghe câu hỏi" />
    </div>
    <div className="kid-answer-grid">
      {(q.outcomes ?? []).map(c => <CardChoice key={c.id} kit={kit} card={c} picked={picked === c.id} disabled={done || kit.busy}
        onPick={() => { setPicked(c.id); void send({ optionId: c.id }); }} />)}
    </div>
    {q.allowsFreeAnswer && !done && <FreeAnswer kit={kit} maxLength={q.freeAnswerMaxLength ?? 100} onText={t => void send({ freeText: t })} onVoice={() => void send({ freeVoice: true })} />}
  </>;
}

/**
 * Tìm chi tiết vô lý: nghe/đọc phần kể lại, chạm câu nghi bị đổi, rồi chọn chi tiết đúng; gửi sentenceIndex + optionId.
 * Chưa đúng thì gợi ý và làm lại 1 lần (câu chọn đúng thì giữ), hết lượt thì câu và chi tiết đúng sáng lên kèm giải thích.
 */
function FindWrongDetailBody({ kit }: BodyProps) {
  const { q } = kit;
  const sentences = q.retoldSentences ?? [];
  const [sentence, setSentence] = useState<number | null>(null);
  const [right, setRight] = useState<{ sentence: number | null; option: number | null } | null>(null);
  const [tried, setTried] = useState<number[]>([]);
  const [explain, setExplain] = useState<{ text: string; audio: string | null } | null>(null);
  const pick = async (optionId: number, el: HTMLElement) => {
    if (sentence == null) return;
    const r = await kit.submit({ sentenceIndex: sentence, optionId }, { after: res => [{ url: res.explanationAudioUrl }] });
    if (!r) return;
    // shortcut: sourceSpan là vị trí trong CẢ truyện, nội dung web chỉ có vị trí trong từng cảnh nên chưa tô được đoạn gốc,
    // chỉ hiện giải thích; Backend trả thêm vị trí đầu cảnh (hoặc span theo cảnh) thì tô bằng Marked.
    if (r.explanation) setExplain({ text: r.explanation, audio: r.explanationAudioUrl ?? null });
    if (r.canRetry) { shake(el); setTried(v => [...v, optionId]); if (!r.sentenceCorrect) setSentence(null); return; }
    setRight(r.matched ? { sentence, option: optionId } : { sentence: r.correctSentenceIndex ?? null, option: r.correctOptionId ?? null });
    kit.finish();
  };
  const done = !!right;
  return <>
    <div className="kid-stage-card kid-retold">
      <div className="kid-retold-list" role="group" aria-label="Phần kể lại">
        {sentences.map(s => <button key={s.index} type="button" className="kid-sentence" aria-pressed={sentence === s.index}
          data-state={right?.sentence === s.index ? 'ok' : undefined} disabled={done || kit.busy} onClick={() => setSentence(s.index)}>{s.text}</button>)}
      </div>
      <Listen kit={kit} clip={{ url: q.audioUrls?.text, id: 'retold' }} label="Nghe phần kể lại" />
    </div>
    <div className="kid-answer-grid" data-armed={sentence != null || undefined}>
      {q.options.map(o => <div key={o.id} className="kid-answer-cell">
        <button type="button" className="kid-answer" data-id={o.id} data-state={right?.option === o.id ? 'ok' : tried.includes(o.id) ? 'tried' : undefined}
          data-reading={kit.reading === o.id || undefined} disabled={done || kit.busy || sentence == null || tried.includes(o.id)} onClick={e => void pick(o.id, e.currentTarget)}>
          <span className="kid-answer-body"><span className="kid-answer-text">{o.text}</span></span>
        </button>
        <Listen kit={kit} clip={{ url: o.audioUrl, id: o.id }} label={`Nghe: ${o.text}`} />
      </div>)}
    </div>
    {explain && <Explain kit={kit} text={explain.text} audio={explain.audio} />}
  </>;
}

/**
 * Biên tập viên nhí: chạm để bỏ / giữ lại từng câu, giữ keepLimit câu. Chưa đủ ý chính thì gợi ý và sửa lại 1 lần;
 * đúng hoặc hết lượt thì hiện đoạn mẫu (câu nên giữ sáng xanh, câu ý chính còn thiếu sáng vàng), đọc đoạn mẫu và lý do.
 */
function StoryEditorBody({ kit }: BodyProps) {
  const { q } = kit;
  const list = q.editSentences ?? [];
  const limit = q.keepLimit ?? 3;
  const [removed, setRemoved] = useState<number[]>([]);
  const [result, setResult] = useState<ListeningAttemptResult | null>(null);
  const kept = list.filter(s => !removed.includes(s.id)).map(s => s.id);
  const send = async () => {
    const r = await kit.submit({ keptOptionIds: kept }, { after: modelEditorClips });
    if (!r) return;
    if (r.canRetry) { if (r.tooLong) kit.say(`Đoạn còn dài, bé giữ ${limit} câu thôi nhé.`, 'hint'); return; }
    setResult(r);
    if (r.modelKeptOptionIds) setRemoved(list.filter(s => !r.modelKeptOptionIds!.includes(s.id)).map(s => s.id));
    kit.finish();
  };
  const explainOf = (id: number) => result?.explanations?.find(e => e.optionId === id);
  return <>
    <div className="kid-stage-card kid-editor">
      {list.map(s => {
        const off = removed.includes(s.id), ex = explainOf(s.id);
        return <div key={s.id} className="kid-edit-row">
          <button type="button" className="kid-sentence" aria-pressed={!off} data-off={off || undefined}
            data-reading={kit.reading === s.id || undefined}
            data-state={result ? (result.missingMainOptionIds?.includes(s.id) ? 'info' : !off ? 'ok' : undefined) : undefined}
            disabled={!!result || kit.busy} onClick={() => setRemoved(v => off ? v.filter(x => x !== s.id) : [...v, s.id])}>{s.text}</button>
          {ex && <p className="kid-edit-why">{ex.text}<Listen kit={kit} clip={{ url: ex.audioUrl }} label="Nghe vì sao" /></p>}
        </div>;
      })}
    </div>
    {!result && <div className="kid-actions">
      <span className="kid-keep display" data-over={kept.length > limit || undefined}>{kept.length}/{limit}</span>
      <button type="button" className="kid-btn3d is-gold" disabled={kit.busy || kept.length === 0} onClick={() => void send()}><Check aria-hidden="true" />Xong</button>
    </div>}
  </>;
}

const withText = (q: Parameters<NonNullable<BodyEntry['intro']>>[0], id: string, text?: string | null) =>
  [instructionClip(q), { url: q.audioUrls?.text, id, text, timings: q.audioWordTimings?.text }];
export const characterTrial: BodyEntry = { Body: CharacterTrialBody, heading: 'instruction', intro: q => withText(q, 'situation', q.situation) };
export const whatIf: BodyEntry = { Body: WhatIfBody, heading: 'instruction', intro: q => withText(q, 'question', q.question) };
export const findWrongDetail: BodyEntry = { Body: FindWrongDetailBody, heading: 'instruction', intro: q => withText(q, 'retold') };
export const storyEditor: BodyEntry = { Body: StoryEditorBody, heading: 'instruction', intro: q => [
  instructionClip(q), ...(q.editSentences ?? []).map(sentence => ({ url: sentence.audioUrl, id: sentence.id })),
] };

'use client';
import { useState } from 'react';
import SafeImage from '@/app/components/SafeImage';
import { bounce, shake } from '@/app/lib/motion';
import type { InteractionOption, InteractionSpeaker } from '@/app/types/childReading';
import Spoken from './Spoken';
import { Explain, Listen, Marked, ScenePicture } from './parts';
import { choiceIntro, questionClip, shownOptions, toneOf, type BodyEntry, type BodyProps } from './kit';

const mark = (i: number) => String.fromCharCode(65 + i);
const flash = (root: HTMLElement | null, id: number) => bounce(root?.querySelector<HTMLElement>(`[data-id="${id}"]`) ?? null);
/** Cảm xúc Backend trả (ThoughtBubble) → mặt cười để nhân vật "biểu lộ"; lạ thì không hiện mặt, chỉ hiện chữ. */
const EMOJI: Record<string, string> = { 'vui': '😄', 'buồn': '😢', 'sợ': '😨', 'ngạc nhiên': '😲', 'giận': '😠', 'lo lắng': '😟', 'tự hào': '😎', 'háo hức': '🤩' };

/**
 * Điểm dừng (Checkpoint) và Đoán tiếp bằng tranh (PicturePrediction): chạm 1 thẻ.
 * Checkpoint nghĩa đen (maxChoices 2): chưa đúng thì gợi ý "nhìn lại tranh" và cho chọn lại 1 lần, hết lượt thì thẻ đúng sáng lên.
 * Đoán tranh tuổi 6 (graded = false): chỉ lưu lựa chọn.
 * Tuổi 8 cùng kiểu chạm 1 trong 3 (chọn lại 1 lần, hết lượt lộ đáp án): Suy luận (đoạn truyện có đọc to, trả lời xong tô sáng
 * manh mối + giải thích), Đặt tên cảnh (tranh cảnh + giải thích), Bong bóng suy nghĩ (tranh + bong bóng, nhân vật biểu lộ cảm xúc).
 */
function ChoiceBody({ kit }: BodyProps) {
  const { q } = kit;
  // Thứ tự đã xáo (cố định theo câu hỏi, cùng thứ tự với tiếng đọc A, B, C), để bé không học thuộc vị trí.
  const [options] = useState(() => shownOptions(q));
  const [chosen, setChosen] = useState<number | null>(null);
  const [tried, setTried] = useState<number[]>([]);
  const [right, setRight] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const [clues, setClues] = useState<{ start: number; end: number }[] | null>(null);
  const [explain, setExplain] = useState<{ text: string | null; audio: string | null } | null>(null);
  const [emotion, setEmotion] = useState<string | null>(null);
  const predict = q.type === 'PicturePrediction', infer = q.type === 'InferenceQuestion', thought = q.type === 'ThoughtBubble';
  const ownPicture = q.type === 'SceneTitle' || thought;
  const pics = predict || options.some(o => o.imageUrl);

  const pick = async (o: InteractionOption, el: HTMLElement) => {
    setChosen(o.id);
    // Chọn xong không đọc lại đáp án để tiếng phản hồi không bị cắt; muốn nghe thì bấm nút loa của thẻ.
    const r = await kit.submit({ optionId: o.id }, { after: res => [{ url: res.explanationAudioUrl }] });
    if (!r) { setChosen(null); return; }
    if (r.clueSpans?.length) setClues(r.clueSpans);
    if (r.explanation) setExplain({ text: r.explanation, audio: r.explanationAudioUrl ?? null });
    if (r.revealEmotion) setEmotion(r.revealEmotion);
    if (!r.feedback && o.feedback) kit.say(o.feedback, toneOf(r));
    if (r.canRetry) { shake(el); setTried(v => [...v, o.id]); setChosen(null); return; }
    const ok = r.matched === true ? o.id : r.correctOptionId ?? null;
    setRight(ok);
    // Hết lượt: thẻ bé chọn không còn sáng như đáp án, chỉ thẻ đúng sáng xanh.
    if (r.matched === false) setChosen(null);
    if (ok != null) flash(el.closest('.kid-answer-grid'), ok);
    setDone(true); kit.finish();
  };

  return <>
    {infer
      ? <div className="kid-stage-card kid-passage">
        {clues ? <Marked text={q.passage ?? ''} spans={clues} /> : <Spoken kit={kit} id="passage" text={q.passage ?? ''} className="kid-passage-text" />}
        <Listen kit={kit} clip={{ url: q.audioUrls?.text, id: 'passage', text: q.passage, timings: q.audioWordTimings?.text }} label="Nghe đoạn truyện" />
      </div>
      : !predict && <ScenePicture kit={kit} src={ownPicture ? q.sceneImageUrl ?? null : undefined}>
        {emotion && <span className="kid-emotion" role="img" aria-label={`Bạn ấy đang ${emotion}`}>
          {EMOJI[emotion.trim().toLowerCase()] && <b aria-hidden="true">{EMOJI[emotion.trim().toLowerCase()]}</b>}{emotion}
        </span>}
      </ScenePicture>}
    <div className={`kid-answer-grid${pics ? ' pics' : ''}${predict ? ' is-stage' : ''}${thought ? ' is-thought' : ''}`}>
      {options.map((o, i) => <div key={o.id} className="kid-answer-cell">
        <button type="button" className={`kid-answer${pics ? ' pic' : ''}`} data-id={o.id} aria-pressed={chosen === o.id}
          data-reading={kit.reading === o.id || undefined} data-state={right === o.id ? 'ok' : tried.includes(o.id) ? 'tried' : undefined}
          disabled={kit.busy || done || tried.includes(o.id)} onClick={e => void pick(o, e.currentTarget)}>
          {pics && <SafeImage src={o.imageUrl} alt="" />}
          <span className="kid-answer-body"><span className="kid-answer-mark" aria-hidden="true">{mark(i)}</span><span className="kid-answer-text">{o.text}</span></span>
        </button>
        <Listen kit={kit} clip={{ url: o.audioUrl, id: o.id }} label={`Nghe đáp án ${mark(i)}`} />
      </div>)}
    </div>
    {explain && <Explain kit={kit} text={explain.text} audio={explain.audio} />}
  </>;
}

/** Chạm vào nhân vật nói câu đó: đúng thì nhân vật nhảy mừng, chưa đúng thì lắc đầu nhẹ và cho chọn lại 1 lần. */
function WhoSaidItBody({ kit }: BodyProps) {
  const { q } = kit;
  const speakers = q.speakers ?? [];
  const [tried, setTried] = useState<number[]>([]);
  const [right, setRight] = useState<number | null>(null);
  const line = { url: q.audioUrls?.text, id: 'line', text: q.speakerLine, timings: q.audioWordTimings?.text };

  const pick = async (s: InteractionSpeaker, el: HTMLElement) => {
    const r = await kit.submit({ optionId: s.id }, { lead: [{ url: s.nameAudioUrl, id: s.id }] });
    if (!r) return;
    if (r.canRetry) { shake(el); setTried(v => [...v, s.id]); return; }
    const ok = r.matched === true ? s.id : r.correctOptionId ?? null;
    setRight(ok ?? -1);   // -1: đã xong nhưng Backend không nói ai
    if (ok != null) flash(el.closest('.kid-cast'), ok);
    kit.finish();
  };

  return <div className="kid-stage-pic is-cast">
    {q.speakerLine && <div className="kid-bubble">
      <Spoken kit={kit} id="line" text={q.speakerLine} />
      <Listen kit={kit} clip={line} label="Nghe câu thoại" className="kid-bubble-listen" />
    </div>}
    <div className="kid-cast">
      {speakers.map(s => <button key={s.id} type="button" className="kid-cast-member" data-id={s.id}
        data-state={right === s.id ? 'ok' : tried.includes(s.id) ? 'tried' : undefined} data-reading={kit.reading === s.id || undefined}
        disabled={kit.busy || right != null || tried.includes(s.id)} onClick={e => void pick(s, e.currentTarget)}>
        <SafeImage src={s.imageUrl} alt="" />
        <span className="kid-cast-name">{s.name}</span>
      </button>)}
    </div>
  </div>;
}

export const choice: BodyEntry = { Body: ChoiceBody, intro: choiceIntro };
/** Suy luận: đọc câu hỏi trước, rồi đoạn truyện, rồi từng đáp án A, B, C theo đúng thứ tự trên màn hình. */
export const inference: BodyEntry = {
  Body: ChoiceBody,
  intro: q => {
    const [question, ...answers] = choiceIntro(q);
    return [question, { url: q.audioUrls?.text, id: 'passage', text: q.passage, timings: q.audioWordTimings?.text }, ...answers];
  },
};
export const whoSaidIt: BodyEntry = {
  Body: WhoSaidItBody,
  intro: q => [questionClip(q), { url: q.audioUrls?.text, id: 'line', text: q.speakerLine, timings: q.audioWordTimings?.text }],
};

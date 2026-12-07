'use client';
import { useState } from 'react';
import { Check, Volume2 } from 'lucide-react';
import Spoken from './Spoken';
import VoiceTry from './VoiceTry';
import { ScenePicture } from './parts';
import { questionClip, type BodyEntry, type BodyProps } from './kit';

/** Câu trả lời ngắn của bé tối đa 100 ký tự (giới hạn của backend). */
const ANSWER_MAX = 100;

/**
 * Nói theo nhân vật. Tuổi 6 (maxVoiceRetries): nghe mẫu (chữ sáng theo giọng), bé nhấn mic, chữ chưa rõ sáng vàng để đọc lại;
 * đọc xong hoặc bấm Bỏ qua thì vẫn gửi attempt (Backend tính đã tham gia, cùng phiên không hỏi lại; đồng bộ Mobile). Bỏ qua khi chưa nói lần nào thì không khen. Tuổi khác / bố mẹ tắt giọng nói: nghe mẫu rồi bấm "Bé nói xong rồi".
 */
function RolePlayBody({ kit }: BodyProps) {
  const { q } = kit;
  const [sent, setSent] = useState(false);
  const voice = q.maxVoiceRetries != null && kit.voiceOn;
  const model = { url: q.modelAudioUrl, id: 'model', text: q.modelSentence, timings: q.audioWordTimings?.text };
  // tried=false: bé bấm Bỏ qua mà chưa nói lần nào. Vẫn gửi attempt (Backend tính đã tham gia) nhưng không hiện/đọc lời khen.
  const done = async (tried = true) => {
    if (await kit.submit({}, { quiet: !tried })) {
      if (!tried) kit.say('Không sao, mình đọc tiếp nhé!', 'info');
      setSent(true); kit.finish();
    }
  };
  return <>
    <ScenePicture kit={kit} />
    <div className="kid-stage-card kid-roleplay">
      {q.characterName && <b className="kid-roleplay-who display">{q.characterName}</b>}
      {voice
        ? <VoiceTry kit={kit} text={q.modelSentence ?? ''} sample={model} maxRetries={q.maxVoiceRetries ?? 2} onDone={tried => void done(tried)} />
        : <>
          <Spoken kit={kit} id="model" text={q.modelSentence ?? ''} className="kid-roleplay-line" />
          <div className="kid-actions">
            <button type="button" className="kid-btn3d is-sky" disabled={!q.modelAudioUrl} onClick={() => void kit.play([model])}><Volume2 aria-hidden="true" />Nghe mẫu</button>
            {!sent && <button type="button" className="kid-btn3d is-gold" disabled={kit.busy} onClick={() => void done()}><Check aria-hidden="true" />Bé nói xong rồi</button>}
          </div>
        </>}
    </div>
  </>;
}

/** Điền chữ còn thiếu: nghe nguyên câu ngắn (audioUrls.text) rồi gõ chữ; chưa khớp thì Backend gợi ý chữ cần điền. */
function FillBlankBody({ kit }: BodyProps) {
  const { q } = kit;
  const [answer, setAnswer] = useState('');
  const [suggested, setSuggested] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const send = async () => {
    const r = await kit.submit({ answer: answer.trim() });
    if (!r) return;
    setSent(true); setSuggested(r.suggestedAnswer); kit.finish();
  };
  return <div className="kid-stage-card kid-fill">
    <p className="kid-roleplay-line">{q.maskedSentence}</p>
    {/* Thiếu audio thì backend đã ẩn bài. */}
    <button type="button" className="kid-btn3d is-sky" disabled={!q.audioUrls?.text} onClick={() => void kit.play([{ url: q.audioUrls?.text }])}><Volume2 aria-hidden="true" />Nghe câu</button>
    {q.hint && <p className="kid-hint">Gợi ý: {q.hint}</p>}
    {q.hint && q.audioUrls?.hint && <button type="button" className="kid-btn3d is-sky" onClick={() => void kit.play([{ url: q.audioUrls.hint }])}><Volume2 aria-hidden="true" />Nghe gợi ý</button>}
    {suggested && <p className="kid-hint">Chữ cần điền là: <b>{suggested}</b></p>}
    {!sent && <div className="kid-actions">
      <input className="inp" aria-label="Chữ bé điền" maxLength={ANSWER_MAX} value={answer} onChange={e => setAnswer(e.target.value)} />
      <button type="button" className="kid-btn3d is-gold" disabled={kit.busy || !answer.trim()} onClick={() => void send()}><Check aria-hidden="true" />Xong</button>
    </div>}
  </div>;
}

export const rolePlay: BodyEntry = {
  Body: RolePlayBody,
  // Tuổi 6: giọng mẫu đọc ngay sau câu hướng dẫn, chữ sáng theo giọng.
  intro: q => [questionClip(q), ...(q.maxVoiceRetries != null ? [{ url: q.modelAudioUrl, id: 'model', text: q.modelSentence, timings: q.audioWordTimings?.text }] : [])],
};
export const fillBlank: BodyEntry = { Body: FillBlankBody };

'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { shuffle } from '@/app/lib/shuffle';
import { ArrowLeft, Check, ChevronRight, Flag, Lightbulb, Mic, RotateCcw, SkipForward, Volume2 } from 'lucide-react';
import IconButton from '@/app/components/IconButton';
import { childQuizService } from '@/app/services/childReadingService';
import type { ChildQuiz, ChildQuizResult, QuizAnswerResult, QuizQuestion } from '@/app/types/childReading';
import Frog from '@/app/components/brand/Frog';
import { showToast } from '@/app/lib/toast';
import { useRecorder } from './useRecorder';
import { KID_FEATURE, useKidFeature } from './kidFeatures';
import { useNarrator } from './useNarrator';

const pct = (v: number | null | undefined) => (v == null ? '—' : `${Math.round(v)}%`);

/** Lời đọc to sau khi trả lời: lời khen, hoặc lời động viên kèm gợi ý. */
export const feedbackOf = (a: QuizAnswerResult) => {
  const hint = a.isCorrect ? '' : a.hint?.trim();
  return hint ? `Chưa khớp rồi. Gợi ý: ${hint}` : a.feedback || (a.isCorrect ? 'Đúng rồi!' : 'Mình thử nghĩ lại nhé.');
};

/** Câu khen thu sẵn khi làm xong câu đố ("Bé làm xong câu đố rồi, giỏi quá!"), cùng giọng kể truyện. */
const DONE_CLIP = '/audio/after-reading/quiz-done.wav';

/** Giọng kể truyện của câu hỏi rồi từng đáp án theo thứ tự đang hiện. Thiếu một file thì trả null để cả câu dùng một giọng. */
export function questionClips(q: QuizQuestion, shown: string[]): string[] | null {
  const urls = [q.questionAudioUrl, ...shown.map(c => q.choiceAudios?.find(a => a.index === q.choices.indexOf(c))?.audioUrl)];
  return urls.every((url): url is string => !!url) ? urls : null;
}

/** Giọng kể truyện của lời sau khi trả lời: gợi ý nếu có, không thì lời khen hoặc động viên. */
export function feedbackClips(a: QuizAnswerResult): string[] | null {
  const url = !a.isCorrect && a.hint?.trim() ? a.hintAudioUrl : a.feedbackAudioUrl;
  return url ? [url] : null;
}

export function QuizFeedback({ answer, sayButton }: { answer: QuizAnswerResult; sayButton?: React.ReactNode }) {
  return <div className={`kid-quiz-feedback ${answer.isCorrect ? 'ok' : 'try'}`} role="status">
    <Frog mood={answer.isCorrect ? 'happy' : 'think'} size={56} />
    <p>{feedbackOf(answer)}{answer.expGained > 0 ? ` +${answer.expGained} EXP` : ''}</p>
    {sayButton}
  </div>;
}

/**
 * Câu đố sau khi đọc: từng câu một, bé có thể bỏ qua; backend chỉ khen hoặc gợi ý, không lộ đáp án.
 * Trả lời chưa đúng thì bé xem gợi ý rồi thử lại tới khi đúng. Lần thử lại gửi kèm isRetry: phần trăm và EXP chỉ theo câu trả lời đầu.
 */
export default function KidQuiz({ token, sessionId, onDone, onLibrary }: { token: string; sessionId: number; onDone: (exp: number, badges: string[]) => void; onLibrary?: () => void }) {
  const [quiz, setQuiz] = useState<ChildQuiz | null>(null);
  const [index, setIndex] = useState(0);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState('');
  const [answer, setAnswer] = useState<QuizAnswerResult | null>(null);
  // Đang thử lại câu vừa trả lời chưa đúng; `hint` rỗng khi câu chưa có gợi ý được duyệt.
  const [retry, setRetry] = useState<{ hint: string; audioUrl?: string | null } | null>(null);
  const [result, setResult] = useState<ChildQuizResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const gained = useRef({ exp: 0, badges: [] as string[] });
  // Câu tự luận: bé có thể bấm mic để nói; lời nói được chuyển thành chữ điền vào ô, bé xem lại rồi mới gửi.
  const voiceOn = useKidFeature(KID_FEATURE.voice);
  const rec = useRecorder(1_000_000, 20);
  const [listening, setListening] = useState(false);
  const sentAudio = useRef<Blob | null>(null);
  // Đáp án của từng câu đã xáo trộn: xáo khi tải câu đố và xáo lại khi bé làm lại, để không học thuộc vị trí.
  const [shuffled, setShuffled] = useState<string[][]>([]);
  const reshuffle = (q: ChildQuiz) => setShuffled(q.questions.map(item => shuffle(item.choices)));
  const choices = shuffled[index] ?? quiz?.questions[index]?.choices ?? [];

  useEffect(() => {
    const controller = new AbortController();
    void childQuizService.get(token, sessionId, controller.signal).then(r => {
      if (controller.signal.aborted) return;
      if (r.success && r.data) { setQuiz(r.data); setShuffled(r.data.questions.map(item => shuffle(item.choices))); } else setNote(r.message);
    });
    return () => controller.abort();
  }, [token, sessionId]);
  useEffect(() => { if (note) showToast(note, 'err'); }, [note]);
  useEffect(() => {
    if (rec.state === 'denied') showToast('Bé cần cho phép dùng micro để nói nhé.', 'warn');
    else if (rec.state === 'unsupported') showToast('Máy này chưa ghi âm được, bé gõ câu trả lời nhé.', 'warn');
  }, [rec.state]);
  useEffect(() => {
    const blob = rec.blob;
    if (!listening || rec.state !== 'ready' || !blob || sentAudio.current === blob) return;
    sentAudio.current = blob;
    void childQuizService.transcribe(token, sessionId, blob).then(r => {
      if (r.success && r.data?.text.trim()) setText(r.data.text.trim().slice(0, 200));
      else showToast(r.success ? 'Mình nghe chưa rõ, bé nói lại nhé.' : r.message, r.success ? 'warn' : 'err');
    }).finally(() => setListening(false));
  }, [listening, rec.state, rec.blob, token, sessionId]);
  const recording = rec.state === 'recording';

  // Đọc to cho bé chưa đọc thạo: câu hỏi kèm các đáp án, lời khen/gợi ý sau khi trả lời, rồi kết quả cuối.
  // Nội dung đổi (sang câu mới, có phản hồi, có kết quả) thì tự đọc một lần; nút loa để nghe lại.
  const { speak, stop, speaking } = useNarrator();
  const current = quiz?.questions[index];
  const sayText = result
    ? `Bé trả lời đúng ${result.correct} trên ${result.totalQuestions} câu.`
    : answer
      ? feedbackOf(answer)
      : current ? [current.question, ...choices.map((c, i) => `${String.fromCharCode(65 + i)}, ${c}.`)].join(' ') : '';
  const clips = result ? [DONE_CLIP] : answer ? feedbackClips(answer) : current ? questionClips(current, choices) : null;
  // Chuỗi thay cho mảng để effect chỉ chạy lại khi nội dung đổi.
  const clipKey = clips?.join('\n') ?? '';
  const say = useCallback(() => { if (sayText) speak(sayText, { clips: clipKey ? clipKey.split('\n') : null, rate: 0.85 }); }, [sayText, clipKey, speak]);
  useEffect(() => {
    const id = window.setTimeout(say, 400);
    return () => { window.clearTimeout(id); stop(); };
  }, [say, stop]);
  const sayButton = <button type="button" className={`kid-btn3d is-sky kid-btn-icon${speaking ? ' is-on' : ''}`} aria-label="Nghe lại" title="Nghe lại" onClick={say}><Volume2 aria-hidden="true" /></button>;

  const transcribing = listening && (rec.state === 'converting' || rec.state === 'ready');

  const finish = async () => {
    setBusy(true);
    const r = await childQuizService.result(token, sessionId);
    setBusy(false);
    if (r.success && r.data) setResult(r.data); else setNote(r.message);
    onDone(gained.current.exp, gained.current.badges);
  };
  const next = () => {
    rec.stop(); setListening(false);
    setAnswer(null); setRetry(null); setText(''); setNote(''); setPicked('');
    if (quiz && index < quiz.questions.length - 1) setIndex(index + 1); else void finish();
  };
  const send = async (value: string) => {
    if (busy || !quiz || !value.trim()) return;
    stop(); setBusy(true); setNote(''); setPicked(value.trim());
    const r = await childQuizService.answer(token, sessionId, quiz.questions[index].quizItemId, value.trim(), !!retry);
    setBusy(false);
    if (!r.success || !r.data) { setNote(r.message); setPicked(''); return; }
    gained.current = { exp: gained.current.exp + r.data.expGained, badges: [...gained.current.badges, ...r.data.newBadges] };
    setAnswer(r.data);
  };
  const tryAgain = () => { const hint = answer?.hint?.trim(); setRetry(hint ? { hint, audioUrl: answer?.hintAudioUrl } : retry ?? { hint: '' }); setAnswer(null); setText(''); setPicked(''); };
  const restart = () => { if (quiz) reshuffle(quiz); setResult(null); setIndex(0); setAnswer(null); setRetry(null); setText(''); setPicked(''); gained.current = { exp: 0, badges: [] }; };

  // Lỗi chi tiết đã báo bằng toast; ở đây chỉ còn ếch và một câu ngắn.
  if (!quiz) return <section className="kid-quiz kid-story-finish" role="status"><Frog mood="think" size={96} /><p>{note ? 'Chưa mở được câu đố.' : 'Đang mở câu đố…'}</p></section>;
  if (!quiz.questions.length) return <section className="kid-quiz"><p>Truyện này chưa có câu đố.</p></section>;
  if (result) return <section className="kid-quiz kid-story-finish">
    <Frog mood="happy" size={80} />
    <div className="kid-after-ask"><h3 className="display">Bé trả lời đúng {result.correct}/{result.totalQuestions} câu</h3>{sayButton}</div>
    {result.answered < result.totalQuestions && <p>Bé đã bỏ qua {result.totalQuestions - result.answered} câu.</p>}
    <p>Lần này: {pct(result.currentPercent)} · Tốt nhất: {pct(result.bestPercent)}</p>
    <div className="kid-quiz-footer">
      {onLibrary && <button type="button" className="kid-btn3d is-sky" onClick={onLibrary}><ArrowLeft aria-hidden="true" />Trở về</button>}
      <button type="button" className="kid-btn3d is-gold" disabled={busy} onClick={restart}><RotateCcw aria-hidden="true" />Làm lại câu đố</button>
    </div>
  </section>;

  const q = quiz.questions[index];
  const answered = !!answer || !!retry;
  return <section className="kid-quiz">
    <p className="kid-quiz-progress display">Câu {index + 1}/{quiz.questions.length}{quiz.bestPercent != null ? ` · Tốt nhất ${pct(quiz.bestPercent)}` : ''}</p>
    <div className="kid-after-ask"><h3 className="display">{q.question}</h3>{!answer && sayButton}</div>
    {!answer && retry?.hint && <div className="kid-quiz-hint">
      <Lightbulb aria-hidden="true" /><p><b>Gợi ý:</b> {retry.hint}</p>
      <button type="button" className="kid-btn3d is-sky kid-btn-icon" aria-label="Nghe gợi ý" title="Nghe gợi ý" onClick={() => speak(`Gợi ý: ${retry.hint}`, { clips: retry.audioUrl ? [retry.audioUrl] : null, rate: 0.85 })}><Volume2 aria-hidden="true" /></button>
    </div>}
    {choices.length > 0 && <div className="kid-quiz-choices">{choices.map((c, i) => {
      // Backend không lộ đáp án: chỉ tô màu lựa chọn bé đã chọn, xanh nếu đúng, đỏ nếu sai.
      const mine = !!answer && c === picked;
      return <button key={c} className={`kid-choice${mine ? (answer!.isCorrect ? ' right' : ' wrong') : ''}`} disabled={busy || !!answer} onClick={() => void send(c)}><span className="kid-choice-letter" aria-hidden="true">{String.fromCharCode(65 + i)}</span><span className="kid-choice-text">{c}</span></button>;
    })}</div>}
    {!answer && !q.choices.length && (<form className="row" onSubmit={e => { e.preventDefault(); void send(text); }}>
        <input className="inp" aria-label="Câu trả lời của bé" maxLength={200} value={text} disabled={recording || transcribing} onChange={e => setText(e.target.value)} />
        {voiceOn && <button type="button" className={`kid-btn3d is-sky kid-btn-icon kid-read-aloud-btn${recording ? ' kid-read-aloud-btn--recording' : transcribing ? ' kid-read-aloud-btn--busy' : ''}`}
          aria-label={recording ? 'Dừng nói' : 'Bé nói'} title={recording ? 'Dừng nói' : 'Bé nói'} disabled={busy || (transcribing && !recording)}
          onClick={() => { if (recording) { rec.stop(); return; } stop(); setListening(true); void rec.start(); }}><Mic aria-hidden="true" /></button>}
        <IconButton icon={Check} label="Trả lời" type="submit" iconClassName="" className="kid-btn3d is-sky kid-btn-icon" disabled={busy || recording || transcribing || !text.trim()} />
      </form>)}
    {answer && <QuizFeedback answer={answer} sayButton={sayButton} />}
    <div className="kid-quiz-footer">
      {answer && onLibrary && <button type="button" className="kid-btn3d is-sky" onClick={onLibrary}><ArrowLeft aria-hidden="true" />Trở về</button>}
      {answer && !answer.isCorrect && <button type="button" className="kid-btn3d is-gold" disabled={busy} onClick={tryAgain}><RotateCcw aria-hidden="true" />Thử lại</button>}
      {index < quiz.questions.length - 1
        ? <button type="button" className={`kid-btn3d ${answer?.isCorrect ? 'is-gold' : 'is-sky'}`} disabled={busy} onClick={next}>{answered ? <>Câu tiếp<ChevronRight aria-hidden="true" /></> : <><SkipForward aria-hidden="true" />Bỏ qua câu này</>}</button>
        : <button type="button" className={`kid-btn3d ${answer?.isCorrect ? 'is-gold' : 'is-sky'}`} disabled={busy} onClick={next}><Flag aria-hidden="true" />{answered ? 'Xem kết quả' : 'Bỏ qua và xem kết quả'}</button>}
    </div>
  </section>;
}

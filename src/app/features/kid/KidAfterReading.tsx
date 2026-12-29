'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, HelpCircle, Puzzle, Volume2, X } from 'lucide-react';
import { useCountUp, useSwap } from '@/app/lib/motion';
import { AuthedImage } from '@/app/components/AuthedMedia';
import { childQuizService, childRewardsService } from '@/app/services/childReadingService';
import type { ChildBadge, ReadingCompleted, ReadingContent, ReadingScene } from '@/app/types/childReading';
import KidQuiz from './KidQuiz';
import KidReflection from './KidReflection';
import KidSummary, { QUESTIONS_TITLE } from './KidSummary';
import KidTaleAsk from './KidTaleAsk';
import KidTaleRetell from './KidTaleRetell';
import { storytellingVoiceModeAllows } from './useStorytellingTurn';
import { useDialog } from './useDialog';
import Frog from '@/app/components/brand/Frog';
import { KID_FEATURE, useKidFeature } from './kidFeatures';
import { parseWordTimings } from './scenePictures';
import { useNarrator } from './useNarrator';

/** Câu đố hiện trong cửa sổ nổi giữa màn hình: đóng bằng nút X, Esc hoặc bấm ra ngoài. */
function QuizPopup({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  const ref = useDialog<HTMLDivElement>(onClose);
  return <div className="kid-quiz-backdrop" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="kid-quiz-modal" role="dialog" aria-modal="true" aria-label="Câu đố về truyện" ref={ref} tabIndex={-1}>
      <button type="button" className="kid-btn3d is-pink kid-btn-icon kid-quiz-close" aria-label="Đóng câu đố" onClick={onClose}><X aria-hidden="true" /></button>
      {children}
    </div>
  </div>;
}

/** Tiêu đề câu hỏi kèm nút loa: bé 6–7 tuổi chưa đọc thạo nên bấm loa để nghe câu hỏi (file thu sẵn cùng giọng kể truyện). */
function AskTitle({ text, onSay, speaking }: { text: string; onSay: (text: string) => void; speaking: boolean }) {
  return <div className="kid-after-ask">
    <h3 className="display">{text}</h3>
    <button type="button" className={`kid-btn3d is-sky kid-btn-icon${speaking ? ' is-on' : ''}`} aria-label="Nghe câu hỏi" title="Nghe câu hỏi" onClick={() => onSay(text)}><Volume2 aria-hidden="true" /></button>
  </div>;
}

export type AfterPage = 'lesson' | 'retell' | 'ask' | 'feeling' | 'favorite' | 'quiz';

/**
 * Các trang sau khi đọc: bài học (nếu truyện có), rồi tối đa 5 trang: kể lại → hỏi → mức thích → tranh thích nhất → câu đố.
 * Trang của chức năng bố mẹ đang tắt thì bỏ; hỏi bố mẹ luôn có vì là chức năng cốt lõi.
 */
export function afterPages({ lesson = false, voice, reflection, quiz }: { lesson?: boolean; voice: boolean; reflection: boolean; quiz: boolean }): AfterPage[] {
  return [...(lesson ? ['lesson' as const] : []), ...(voice ? ['retell' as const] : []), 'ask', ...(reflection ? ['feeling' as const, 'favorite' as const] : []), ...(quiz ? ['quiz' as const] : [])];
}

/** Bé nói chuyện với Tale được không: máy chủ bật, bố mẹ cho dùng micro để hỏi và không phải truyện trước giờ ngủ. */
export function taleListens(content: ReadingContent | null | undefined, voice: boolean): boolean {
  return voice && !!content?.storytellingConversationEnabled && !content.storytellingBedtimeMode
    && storytellingVoiceModeAllows(content.storytellingVoiceInputMode, 'CHILD');
}

export function afterTitle(page: AfterPage, tale: boolean): string {
  switch (page) {
    case 'lesson': return LESSON_TITLE;
    case 'retell': return tale ? 'Bé kể lại cho Tale nghe nhé' : 'Bé kể lại cho bố mẹ nghe nhé';
    case 'ask': return tale ? 'Bé hỏi Tale về truyện nhé' : QUESTIONS_TITLE;
    case 'feeling': return 'Bé thấy truyện này thế nào?';
    case 'favorite': return 'Tranh bé thích nhất';
    case 'quiz': return 'Câu đố về truyện';
  }
}

const LESSON_TITLE = 'Bài học từ truyện';
const LESSON_INTRO = `${LESSON_TITLE}. `;

/** Chữ giao cho máy đọc: file thu sẵn đã có câu mở đầu, giọng máy thì phải tự nói "Bài học từ truyện". */
export const lessonSpeech = (text: string, recorded: boolean) => recorded ? text : LESSON_INTRO + text;

/** Vị trí chữ đang đọc trong bài học trên màn; đang nói câu mở đầu thì chưa tô chữ nào. */
export function lessonCharAt(charIndex: number | null, recorded: boolean): number | null {
  if (charIndex === null || recorded) return charIndex;
  return charIndex < LESSON_INTRO.length ? null : charIndex - LESSON_INTRO.length;
}

/** Bài học nói với bé, tự đọc to một lần (tô chữ đang đọc). Bé bấm "Tiếp theo" lúc nào cũng được, không phải nghe hết. */
export function KidLesson({ text, at, speaking, onReplay, onNext }: { text: string; at: number | null; speaking: boolean; onReplay: () => void; onNext: () => void }) {
  const end = at === null ? 0 : at + (/^\S+/.exec(text.slice(at))?.[0].length ?? 0);
  return <section className="kid-lesson" aria-label={LESSON_TITLE}>
    <div className="kid-after-ask">
      <h3 className="display">{LESSON_TITLE}</h3>
      <button type="button" className={`kid-btn3d is-sky kid-btn-icon${speaking ? ' is-on' : ''}`} aria-label="Nghe lại bài học" title="Nghe lại" onClick={onReplay}><Volume2 aria-hidden="true" /></button>
    </div>
    <p className="kid-lesson-text">{at === null ? text : <>{text.slice(0, at)}<mark>{text.slice(at, end)}</mark>{text.slice(end)}</>}</p>
    <button type="button" className="kid-btn3d is-gold" onClick={onNext}>Tiếp theo<ChevronRight aria-hidden="true" /></button>
  </section>;
}

/** File thu sẵn của tiêu đề, cùng giọng kể truyện. Sửa chữ tiêu đề thì phải thu lại file; câu chưa có file thì đọc bằng giọng trình duyệt. */
export const TITLE_CLIPS: Record<string, string> = Object.fromEntries(([
  ['retell', 'retell'], ['ask', 'questions'], ['feeling', 'think'], ['favorite', 'favorite'], ['quiz', 'quiz'],
] as const).map(([page, name]) => [afterTitle(page, false), `/audio/after-reading/${name}.wav`]));

/**
 * Sau khi bé đọc xong (trong popup): một thẻ gọn vừa một màn, nội dung dài thì cuộn trong thẻ.
 * Trên là phần thưởng (nếu có), giữa là các trang của `afterPages`, dưới là thanh điều hướng có chấm tiến độ.
 * Các trang chỉ ẩn đi (không gỡ) để lật qua lại không mất bản ghi hay bước đang làm.
 */
/** Cột phải: ếch chúc mừng, vòng % đã đọc chạy lên và EXP đếm từ +0 (cột trái là bìa truyện); đọc lại không được EXP thì ẩn chip. */
function AfterStats({ percent, exp }: { percent: number; exp: number }) {
  const shownPercent = useCountUp(percent, 1200, 250);
  const shownExp = useCountUp(exp, 1000, 700);
  return <aside className="kid-after-stats">
      <div className="kid-after-cheer"><Frog mood="happy" size={72} /><p className="display">Giỏi quá!</p></div>
      <div className="kid-after-ring" role="img" aria-label={`Đã đọc ${percent}% truyện`}>
        <svg viewBox="0 0 36 36" aria-hidden="true">
          <circle className="track" cx="18" cy="18" r="15" pathLength={100} />
          <circle className="fill" cx="18" cy="18" r="15" pathLength={100} strokeDasharray={`${shownPercent} 100`} />
        </svg>
        <b className="display">{shownPercent}%</b>
      </div>
      {exp > 0 && <p className="kid-after-exp display" role="status" aria-label={`Bé nhận được ${exp} EXP`}>+{shownExp} <small>EXP</small></p>}
  </aside>;
}

export default function KidAfterReading({ token, completed, scenes = [], onLibrary, cover, title, content, percent = 100, lessonMessage, lessonAudioUrl, lessonWordTimingsJson }: { content?: ReadingContent | null; token: string; completed: ReadingCompleted; scenes?: ReadingScene[]; onLibrary?: () => void; cover?: string | null; title?: string; percent?: number; lessonMessage?: string | null; lessonAudioUrl?: string | null; lessonWordTimingsJson?: string | null }) {
  const quizOn = useKidFeature(KID_FEATURE.quiz);
  const reflectionOn = useKidFeature(KID_FEATURE.reflection);
  const voiceOn = useKidFeature(KID_FEATURE.voice);
  const [quiz, setQuiz] = useState(false);
  const [rawPage, setPage] = useState(0);
  const [dir, setDir] = useState(1);
  // Truyện không có câu đố (API trả danh sách câu rỗng) thì bỏ trang câu đố ở cuối.
  const [hasQuiz, setHasQuiz] = useState(true);
  const [askParents, setAskParents] = useState(false);
  const [taleClosed, setTaleClosed] = useState(false);
  const tale = taleListens(content, voiceOn) && !taleClosed;
  const lesson = lessonMessage?.trim() || null;
  // `page` là vị trí trong danh sách trang đang bật, `cur` là tên trang.
  const visible = afterPages({ lesson: !!lesson, voice: voiceOn, reflection: reflectionOn, quiz: quizOn && hasQuiz });
  const pages = visible.length;
  const page = Math.min(rawPage, pages - 1);
  const cur = visible[page];
  const swap = useSwap<HTMLDivElement>(page, dir);
  const go = (p: number) => { setDir(p > page ? 1 : -1); setPage(p); };
  const onNext = () => { if (page < pages - 1) go(page + 1); };
  const [exp, setExp] = useState(completed.expGained);
  const [badgeCodes, setBadgeCodes] = useState<string[]>(completed.newBadges);
  const [badges, setBadges] = useState<ChildBadge[]>([]);

  // Chỉ có mã huy hiệu trong kết quả: lấy tên từ bảng phần thưởng của bé.
  useEffect(() => {
    if (!badgeCodes.length) return;
    const controller = new AbortController();
    void childRewardsService.get(token, controller.signal).then(r => { if (!controller.signal.aborted && r.success) setBadges(r.data?.badges ?? []); });
    return () => controller.abort();
  }, [token, badgeCodes.length]);

  // Mỗi lần sang trang có tiêu đề câu hỏi thì tự đọc to câu hỏi một lần; rời trang thì dừng đọc.
  const { speak, stop, speaking, charIndex } = useNarrator();
  const say = useCallback((text: string) => {
    const clip = TITLE_CLIPS[text];
    speak(text, { clips: clip ? [clip] : null, rate: 0.85 });
  }, [speak]);
  // Trang thắc mắc chỉ có tiêu đề khi truyện có cảnh (KidSummary ẩn cả phần hỏi nếu không có tranh).
  const askText = cur === 'lesson' ? null : cur === 'ask' && !tale && scenes.length === 0 ? null : afterTitle(cur, tale);
  useEffect(() => {
    if (!askText) return;
    const id = window.setTimeout(() => say(askText), 400);
    return () => { window.clearTimeout(id); stop(); };
  }, [askText, say, stop]);
  const timings = useMemo(() => parseWordTimings(lessonWordTimingsJson ?? null)
    .map(t => ({ word: t.word, startMs: t.start * 1000, endMs: (t.end ?? t.start + 0.4) * 1000 })), [lessonWordTimingsJson]);
  const sayLesson = useCallback(() => {
    if (lesson) speak(lessonSpeech(lesson, !!lessonAudioUrl), { audioUrl: lessonAudioUrl, timings, rate: 0.85 });
  }, [lesson, lessonAudioUrl, timings, speak]);
  useEffect(() => {
    if (cur !== 'lesson' || !lesson) return;
    const id = window.setTimeout(sayLesson, 400);
    return () => { window.clearTimeout(id); stop(); };
  }, [cur, lesson, sayLesson, stop]);
  useEffect(() => { if (quiz) stop(); }, [quiz, stop]);

  const newBadges = badgeCodes.map(code => badges.find(b => b.code === code)?.name ?? code);

  useEffect(() => {
    if (!quizOn) return;
    const controller = new AbortController();
    void childQuizService.get(token, completed.sessionId, controller.signal).then(r => {
      if (controller.signal.aborted || !r.success || !r.data || r.data.questions.length) return;
      setHasQuiz(false);
    });
    return () => controller.abort();
  }, [quizOn, token, completed.sessionId]);

  return <div className="kid-finish-card kid-after-card">
    <span className="kid-after-cover"><AuthedImage src={cover ?? null} alt={title ? `Bìa truyện ${title}` : 'Bìa truyện'} /></span>
    <div className="kid-after-main">
    {(newBadges.length > 0 || completed.roadmapStepCompleted) && <div className="kid-after-intro">
      {newBadges.length > 0 && <p className="kid-reward-line display" role="status">
        Huy hiệu mới: <b>{newBadges.join(', ')}</b>!
      </p>}
      {completed.roadmapStepCompleted && <p>Bé đã đi thêm một bước trong hành trình đọc!</p>}
    </div>}
    <div className="kid-after-page" ref={swap}>
      {lesson && <div hidden={cur !== 'lesson'}>
        <KidLesson text={lesson} at={cur === 'lesson' ? lessonCharAt(charIndex, !!lessonAudioUrl) : null} speaking={speaking} onReplay={sayLesson} onNext={onNext} />
      </div>}
      {voiceOn && <div hidden={cur !== 'retell'}>
        <AskTitle text={afterTitle('retell', tale)} onSay={say} speaking={speaking} />
        {tale
          ? <KidTaleRetell token={token} sessionId={completed.sessionId} active={cur === 'retell' && !quiz} say={say} hush={stop} onClosed={() => setTaleClosed(true)} />
          : <KidSummary part="voice" token={token} sessionId={completed.sessionId} scenes={scenes} />}
      </div>}
      <div hidden={cur !== 'ask'}>
        {tale && content && <>
          <AskTitle text={afterTitle('ask', tale)} onSay={say} speaking={speaking} />
          <KidTaleAsk token={token} content={content} active={cur === 'ask' && !quiz} say={say} hush={stop} onClosed={() => setTaleClosed(true)} />
          {scenes.length > 0 && <button type="button" className="kid-btn3d is-sky" aria-expanded={askParents} onClick={() => setAskParents(v => !v)}><HelpCircle aria-hidden="true" />Hỏi bố mẹ</button>}
        </>}
        {(!tale || askParents) && <KidSummary part="questions" token={token} sessionId={completed.sessionId} scenes={scenes} onSay={say} saying={speaking} />}
      </div>
      {reflectionOn && <div hidden={cur !== 'feeling' && cur !== 'favorite'}>
        <AskTitle text={afterTitle(cur === 'favorite' ? 'favorite' : 'feeling', tale)} onSay={say} speaking={speaking} />
        <KidReflection token={token} sessionId={completed.sessionId} scenes={scenes} step={cur === 'favorite' ? 'favorite' : 'feeling'} onNext={onNext} />
      </div>}
      {quizOn && hasQuiz && <div hidden={cur !== 'quiz'}>
        <AskTitle text={afterTitle('quiz', tale)} onSay={say} speaking={speaking} />
        <button type="button" className="kid-btn3d is-gold kid-quiz-open" onClick={() => setQuiz(true)}><Puzzle aria-hidden="true" />Làm câu đố về truyện</button>
      </div>}
    </div>
    <nav className="kid-story-navigation kid-after-nav" aria-label="Trang sau khi đọc">
      <button type="button" className="kid-side-nav kid-btn3d is-sky" aria-label="Phần trước" title="Phần trước" disabled={page === 0} onClick={() => go(page - 1)}><ChevronLeft aria-hidden="true" /></button>
      <ol className="kid-reflection-dots" aria-label={`Bước ${page + 1} trên ${pages}`}>
        {visible.map((p, i) => (
          <li key={p} className={i === page ? 'on' : i < page ? 'past' : ''} aria-current={i === page ? 'step' : undefined}>
            <span className="sr-only">{afterTitle(p, tale)}</span>
          </li>
        ))}
      </ol>
      <button type="button" className="kid-side-nav kid-btn3d is-sky" aria-label="Phần sau" title="Phần sau" disabled={page === pages - 1} onClick={() => go(page + 1)}><ChevronRight aria-hidden="true" /></button>
      {onLibrary && <button type="button" className="kid-btn3d is-gold kid-after-lib" aria-label="Trở về" title="Trở về" onClick={onLibrary}><ArrowLeft aria-hidden="true" /><span className="kid-after-lib-text">Trở về</span></button>}
    </nav>
    </div>
    <AfterStats percent={percent} exp={exp} />
    {quiz && quizOn && <QuizPopup onClose={() => setQuiz(false)}>
      <KidQuiz token={token} sessionId={completed.sessionId} onLibrary={onLibrary} onDone={(gained, codes) => { setExp(v => v + gained); setBadgeCodes(v => [...v, ...codes]); }} />
    </QuizPopup>}
  </div>;
}

'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Puzzle, Volume2, X } from 'lucide-react';
import { useCountUp, useSwap } from '@/app/lib/motion';
import { AuthedImage } from '@/app/components/AuthedMedia';
import { childQuizService, childRewardsService } from '@/app/services/childReadingService';
import type { ChildBadge, ReadingCompleted, ReadingScene } from '@/app/types/childReading';
import KidQuiz from './KidQuiz';
import KidReflection from './KidReflection';
import KidSummary, { QUESTIONS_TITLE } from './KidSummary';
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

/** Tiêu đề câu hỏi kèm nút loa: bé 6–7 tuổi chưa đọc thạo nên bấm loa để nghe câu hỏi (giọng tiếng Việt của trình duyệt). */
function AskTitle({ text, onSay, speaking }: { text: string; onSay: (text: string) => void; speaking: boolean }) {
  return <div className="kid-after-ask">
    <h3 className="display">{text}</h3>
    <button type="button" className={`kid-btn3d is-sky kid-btn-icon${speaking ? ' is-on' : ''}`} aria-label="Nghe câu hỏi" title="Nghe câu hỏi" onClick={() => onSay(text)}><Volume2 aria-hidden="true" /></button>
  </div>;
}

/** Trang bài học đứng trước mọi trang khác nên mang số -1: các trang cũ giữ nguyên số 0–6. */
const LESSON = -1;
const LESSON_TITLE = 'Bài học từ truyện';

/** Bài học nói với bé, tự đọc to một lần (tô chữ đang đọc). Chưa nghe xong thì nút "Tiếp theo" còn khoá. */
export function KidLesson({ text, at, speaking, heard, onReplay, onNext }: { text: string; at: number | null; speaking: boolean; heard: boolean; onReplay: () => void; onNext: () => void }) {
  const end = at === null ? 0 : at + (/^\S+/.exec(text.slice(at))?.[0].length ?? 0);
  return <section className="kid-lesson" aria-label={LESSON_TITLE}>
    <div className="kid-after-ask">
      <h3 className="display">{LESSON_TITLE}</h3>
      <button type="button" className={`kid-btn3d is-sky kid-btn-icon${speaking ? ' is-on' : ''}`} aria-label="Nghe lại bài học" title="Nghe lại" onClick={onReplay}><Volume2 aria-hidden="true" /></button>
    </div>
    <p className="kid-lesson-text">{at === null ? text : <>{text.slice(0, at)}<mark>{text.slice(at, end)}</mark>{text.slice(end)}</>}</p>
    <button type="button" className="kid-btn3d is-gold" disabled={!heard} onClick={onNext}>Tiếp theo<ChevronRight aria-hidden="true" /></button>
  </section>;
}

/** Sau trang bài học là tối đa 7 trang trong popup sau khi đọc: cảm nhận 4 trang, ghi âm, thắc mắc, câu đố (trang của chức năng bị tắt thì ẩn). */
const TITLES = [
  'Bé thấy truyện này thế nào?',
  'Truyện làm bé cảm thấy gì?',
  'Tranh bé thích nhất',
  'Điều gì bé thích ở tranh này?',
  'Bé kể lại cho bố mẹ nghe nhé',
  'Chỗ nào bé còn thắc mắc?',
  'Câu đố về truyện',
];

/**
 * Sau khi bé đọc xong (trong popup): một thẻ gọn vừa một màn, nội dung dài thì cuộn trong thẻ.
 * Trên là phần thưởng (nếu có), giữa là các trang (bài học nếu có → cảm nhận 4 trang → kể lại → thắc mắc → câu đố), dưới là thanh điều hướng có chấm tiến độ.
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

export default function KidAfterReading({ token, completed, scenes = [], onLibrary, cover, title, percent = 100, lessonMessage, lessonAudioUrl, lessonWordTimingsJson }: { token: string; completed: ReadingCompleted; scenes?: ReadingScene[]; onLibrary?: () => void; cover?: string | null; title?: string; percent?: number; lessonMessage?: string | null; lessonAudioUrl?: string | null; lessonWordTimingsJson?: string | null }) {
  const quizOn = useKidFeature(KID_FEATURE.quiz);
  const reflectionOn = useKidFeature(KID_FEATURE.reflection);
  const voiceOn = useKidFeature(KID_FEATURE.voice);
  const [quiz, setQuiz] = useState(false);
  const [rawPage, setPage] = useState(0);
  const [dir, setDir] = useState(1);
  // Truyện không có câu đố (API trả danh sách câu rỗng) thì bỏ trang câu đố ở cuối.
  const [hasQuiz, setHasQuiz] = useState(true);
  // Chỉ giữ trang của chức năng bố mẹ đang bật; `page` là vị trí trong danh sách này, `cur` là trang gốc (-1 là bài học, 0–6).
  const lesson = lessonMessage?.trim() || null;
  const lead = lesson ? 1 : 0;
  const visible = [...(lesson ? [LESSON] : []), ...(reflectionOn ? [0, 1, 2, 3] : []), ...(voiceOn ? [4] : []), 5, ...(quizOn && hasQuiz ? [6] : [])];
  const pages = visible.length;
  const page = Math.min(rawPage, pages - 1);
  const cur = visible[page];
  const step = Math.max(0, Math.min(cur, 3)) as 0 | 1 | 2 | 3;
  const touched = useRef(false);
  const swap = useSwap<HTMLDivElement>(page, dir);
  const go = (p: number) => { setDir(p > page ? 1 : -1); setPage(p); };
  const userGo = (p: number) => { touched.current = true; go(p); };
  const onNext = () => userGo(page + 1);
  // KidReflection đếm bước từ 0; có trang bài học đứng trước thì vị trí lùi thêm một. Bé chưa làm bước nào (0) thì ở lại nghe bài học.
  const onGoto = (p: number) => userGo(p + lead);
  const onResume = useCallback((p: number) => { if (!touched.current && p > 0) { setDir(1); setPage(p + lead); } }, [lead]);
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
  const say = useCallback((text: string) => speak(text, { rate: 0.85 }), [speak]);
  // Trang thắc mắc chỉ có tiêu đề khi truyện có cảnh (KidSummary ẩn cả phần hỏi nếu không có tranh).
  const askText = cur === LESSON ? null : cur === 5 ? (scenes.length > 0 ? QUESTIONS_TITLE : null) : TITLES[cur];
  useEffect(() => {
    if (!askText) return;
    const id = window.setTimeout(() => say(askText), 400);
    return () => { window.clearTimeout(id); stop(); };
  }, [askText, say, stop]);
  // Nghe xong, hoặc không phát được tiếng, thì mở nút sang trang; nghe lại không khoá nữa.
  const [heard, setHeard] = useState(false);
  const timings = useMemo(() => parseWordTimings(lessonWordTimingsJson ?? null)
    .map(t => ({ word: t.word, startMs: t.start * 1000, endMs: (t.end ?? t.start + 0.4) * 1000 })), [lessonWordTimingsJson]);
  const sayLesson = useCallback(() => {
    if (lesson) speak(lesson, { audioUrl: lessonAudioUrl, timings, rate: 0.85, onEnd: () => setHeard(true) });
  }, [lesson, lessonAudioUrl, timings, speak]);
  useEffect(() => {
    if (cur !== LESSON || !lesson) return;
    const id = window.setTimeout(sayLesson, 400);
    // Có máy không báo đã đọc xong (thiếu giọng tiếng Việt): mở khoá theo thời gian đọc ước tính để bé không bị kẹt.
    const unlock = window.setTimeout(() => setHeard(true), 5000 + lesson.split(/\s+/).length * 700);
    return () => { window.clearTimeout(id); window.clearTimeout(unlock); stop(); };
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
      {lesson && <div hidden={cur !== LESSON}>
        <KidLesson text={lesson} at={cur === LESSON ? charIndex : null} speaking={speaking} heard={heard} onReplay={sayLesson} onNext={onNext} />
      </div>}
      {/* Trang cảm nhận đứng ngay sau trang bài học nên vị trí (trừ `lead`) trùng bước của KidReflection; 4 = trang kế tiếp khi resume. */}
      {reflectionOn && <div hidden={cur > 3 || cur < 0}>
        <AskTitle text={TITLES[step]} onSay={say} speaking={speaking} />
        <KidReflection
          token={token}
          sessionId={completed.sessionId}
          scenes={scenes}
          step={step}
          onNext={onNext}
          onGoto={onGoto}
          onResume={onResume}
        />
      </div>}
      {voiceOn && <div hidden={cur !== 4}>
        <AskTitle text={TITLES[4]} onSay={say} speaking={speaking} />
        <KidSummary part="voice" token={token} sessionId={completed.sessionId} scenes={scenes} />
      </div>}
      <div hidden={cur !== 5}>
        <KidSummary part="questions" token={token} sessionId={completed.sessionId} scenes={scenes} onSay={say} saying={speaking} />
      </div>
      {quizOn && hasQuiz && <div hidden={cur !== 6}>
        <AskTitle text={TITLES[6]} onSay={say} speaking={speaking} />
        <button type="button" className="kid-btn3d is-gold kid-quiz-open" onClick={() => setQuiz(true)}><Puzzle aria-hidden="true" />Làm câu đố về truyện</button>
      </div>}
    </div>
    <nav className="kid-story-navigation kid-after-nav" aria-label="Trang sau khi đọc">
      <button type="button" className="kid-side-nav kid-btn3d is-sky" aria-label="Phần trước" title="Phần trước" disabled={page === 0} onClick={() => userGo(page - 1)}><ChevronLeft aria-hidden="true" /></button>
      <ol className="kid-reflection-dots" aria-label={`Bước ${page + 1} trên ${pages}`}>
        {visible.map((p, i) => (
          <li key={p} className={i === page ? 'on' : i < page ? 'past' : ''} aria-current={i === page ? 'step' : undefined}>
            <span className="sr-only">{p === LESSON ? LESSON_TITLE : TITLES[p]}</span>
          </li>
        ))}
      </ol>
      <button type="button" className="kid-side-nav kid-btn3d is-sky" aria-label="Phần sau" title="Phần sau" disabled={page === pages - 1 || (cur === LESSON && !heard)} onClick={() => userGo(page + 1)}><ChevronRight aria-hidden="true" /></button>
      {onLibrary && <button type="button" className="kid-btn3d is-gold kid-after-lib" aria-label="Trở về" title="Trở về" onClick={onLibrary}><ArrowLeft aria-hidden="true" /><span className="kid-after-lib-text">Trở về</span></button>}
    </nav>
    </div>
    <AfterStats percent={percent} exp={exp} />
    {quiz && quizOn && <QuizPopup onClose={() => setQuiz(false)}>
      <KidQuiz token={token} sessionId={completed.sessionId} onLibrary={onLibrary} onDone={(gained, codes) => { setExp(v => v + gained); setBadgeCodes(v => [...v, ...codes]); }} />
    </QuizPopup>}
  </div>;
}

'use client';
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from 'react';
import { Check, Drama, Fish, Search, SkipForward, Volume2, X, type LucideIcon } from 'lucide-react';
import Frog from '@/app/components/brand/Frog';
import type { ApiResponse } from '@/app/types/auth';
import type { ListeningAttemptRequest, ListeningAttemptResult, ListeningStepsRequest, ReadAloudResult, ReadingInteraction } from '@/app/types/childReading';
import '@/app/styles/features/kid/kid-interaction.css';
import '@/app/styles/features/kid/kid-worlds.css';
import '@/app/styles/features/kid/kid-world-stage.css';
import { useDialog } from './useDialog';
import { BODIES } from './interaction/bodies';
import Spoken from './interaction/Spoken';
import { useClips } from './interaction/useClips';
import { defaultIntro, fallbackFeedback, questionOf, toneOf, type Kit, type Say } from './interaction/kit';
import { WORLD, type World } from './interaction/worlds';

type Props = {
  interaction: ReadingInteraction;
  busy: boolean;
  /** Gửi câu trả lời; trả về kết quả của backend, hoặc null khi gửi không được. */
  onSubmit: (body: ListeningAttemptRequest, onInvalid?: () => void) => Promise<ListeningAttemptResult | null>;
  /** Bé đã xong (hoặc bỏ qua): đóng cửa sổ và đi tiếp. resume = true khi bé bấm "Đọc tiếp" hoặc "Để sau": giọng kể phát tiếp; đóng hộp (Esc) thì false. */
  onContinue: (resume: boolean) => void;
  /** Bé muốn nghe lại một cảnh (số thứ tự cảnh, bắt đầu từ 0). */
  onReplay: (sceneIndex: number) => void;
  /** Bố mẹ cho dùng giọng nói (đọc to bằng mic). Tắt hoặc thiếu onPractice thì các bước mic tự bỏ qua. */
  voiceOn?: boolean;
  /** Tranh của cảnh vừa nghe, làm sân khấu cho loại không có tranh riêng. */
  sceneImageUrl?: string | null;
  /** Chấm mềm giọng bé đọc (RolePlay, CharacterLetter, SentenceBuilder; AlternateReading kèm lineId). */
  onPractice?: (audio: Blob, lineId?: number) => Promise<ApiResponse<ReadAloudResult>>;
  /** CharacterLetter: ghi bước đọc âm / tô chữ là đã thử hay bỏ qua. */
  onSteps?: (body: ListeningStepsRequest) => Promise<unknown>;
  /** CharacterTrial, WhatIf: lưu ghi âm câu bé tự nói. */
  onFreeAnswer?: (audio: Blob) => Promise<ApiResponse<{ saved: boolean }>>;
};

/** Sau khi hết tiếng phản hồi: chờ thêm rồi tự đọc tiếp. Không có tiếng thì chờ lâu hơn. */
export const AUTO_CONTINUE_AFTER_AUDIO_MS = 1500;
export const AUTO_CONTINUE_SILENT_MS = 4000;
const NO_VOICE: ApiResponse<ReadAloudResult> = { success: false, status: 403, message: 'Bố mẹ đang tắt đọc to.', data: null };

/**
 * "Sân khấu tranh": hàng trên là ếch + câu hỏi (chữ sáng theo giọng) + loa + đóng; giữa là phần thân theo loại
 * (tranh lớn / thẻ / ô thả, xem interaction/bodies.ts); dưới là dải phản hồi (xanh khi đúng, vàng khi gợi ý, không bao giờ "sai")
 * và nút "Để sau" / "Đọc tiếp". Tự đọc câu hỏi khi mở; đóng hoặc bỏ qua thì dừng mọi tiếng.
 */
const BADGE: Record<World, { Icon: LucideIcon; label: string }> = {
  pond: { Icon: Fish, label: 'Câu cá' }, case: { Icon: Search, label: 'Vụ án nhỏ' }, stage: { Icon: Drama, label: 'Sân khấu' },
};

export default function KidInteraction({ interaction: q, busy, onSubmit, onContinue, onReplay, voiceOn = false, sceneImageUrl = null, onPractice, onSteps, onFreeAnswer }: Props) {
  const entry = BODIES[q.type];
  const { player, reading, word } = useClips();
  const [say, setSay] = useState<Say | null>(null);
  const [finished, setFinished] = useState(false);
  const sayKey = useRef(0);
  /** Tắt tiếng ngay khi bé đi tiếp, bỏ qua, nghe lại cảnh hoặc đóng hộp. */
  const leave = (next: () => void) => { player.close(); next(); };
  const ref = useDialog<HTMLDivElement>(() => leave(() => onContinue(false)));
  const intro = (entry?.intro ?? defaultIntro)(q);
  // Loại có câu hỏi là nội dung dài (tình huống, đoạn kể lại): hàng trên chỉ hiện câu hướng dẫn, nội dung nằm ở sân khấu.
  const readOnOpen = useEffectEvent(() => void player.play(intro));
  useEffect(() => { readOnOpen(); }, []);

  // Bé xong tương tác thì tự đọc tiếp: chờ tiếng phản hồi / giải thích đọc hết rồi thêm một nhịp cho bé nhìn kết quả.
  // Chưa có tiếng nào (phản hồi chỉ có chữ) thì chờ lâu hơn để bé đọc kịp. Bé bấm nghe lại giữa chừng thì tính nhịp lại; nút "Đọc tiếp" vẫn dùng được.
  const proceed = useEffectEvent(() => leave(() => onContinue(true)));
  useEffect(() => {
    if (!finished) return;
    let heard = false, idleSince = Date.now();
    const timer = window.setInterval(() => {
      if (player.closed) return;
      if (player.playing) { heard = true; idleSince = Date.now(); return; }
      if (Date.now() - idleSince >= (heard ? AUTO_CONTINUE_AFTER_AUDIO_MS : AUTO_CONTINUE_SILENT_MS)) { window.clearInterval(timer); proceed(); }
    }, 250);
    return () => window.clearInterval(timer);
  }, [finished, player]);

  const show = (text: string, tone: Say['tone']) => setSay({ text, tone, key: ++sayKey.current });
  const kit: Kit = {
    q, busy, voiceOn: voiceOn && !!onPractice, sceneImageUrl, reading, word,
    play: clips => player.play(clips),
    stop: () => player.stop(),
    submit: async (body, opts = {}) => {
      const lead = opts.lead?.some(c => c.url) ? player.play(opts.lead) : Promise.resolve(true);
      const r = await onSubmit(body, opts.onInvalid);
      if (!r || player.closed) return null;
      if (opts.quiet) return r;
      const tone = toneOf(r);
      show(r.feedback || fallbackFeedback(tone), tone);
      const after = typeof opts.after === 'function' ? opts.after(r) : opts.after ?? [];
      // Đọc xong tiếng của thẻ vừa chạm rồi mới đọc phản hồi; bé bấm nghe thứ khác giữa chừng thì thôi.
      void lead.then(ok => { if (ok && !player.closed) void player.play([{ url: r.feedbackAudioUrl }, ...after]); });
      return r;
    },
    say: (text, tone, audio) => {
      if (!text || player.closed) return;
      show(text, tone);
      if (audio) void player.play([{ url: audio }]);
    },
    finish: () => setFinished(true),
    skip: () => leave(() => onContinue(true)),
    replay: i => leave(() => onReplay(i)),
    practice: (audio, lineId) => onPractice ? onPractice(audio, lineId) : Promise.resolve(NO_VOICE),
    steps: body => onSteps ? onSteps(body) : Promise.resolve(null),
    freeAnswer: audio => onFreeAnswer ? onFreeAnswer(audio) : Promise.resolve({ ...NO_VOICE, data: null }),
    closed: () => player.closed,
  };
  const question = entry?.heading === 'instruction' ? q.instruction ?? '' : questionOf(q);
  const Body = entry?.Body;
  const world = WORLD[q.type]; const win = say?.tone === 'ok';
  const badge = world && BADGE[world];

  return <div className="kid-stage-backdrop">
    <div className="kid-stage" role="dialog" aria-modal="true" aria-label="Cùng chơi nhé" ref={ref} tabIndex={-1} data-type={q.type} data-world={world} data-win={win || undefined}>
      {world === 'case' && <span className="kid-case-tab" aria-hidden="true">HỒ SƠ VỤ ÁN</span>}
      <header className="kid-stage-top">
        <Frog mood={say?.tone === 'ok' ? 'happy' : say?.tone === 'hint' ? 'think' : 'idle'} size={60} />
        {badge && <span className="kid-world-badge"><badge.Icon aria-hidden="true" />{badge.label}</span>}
        {question && <div className={`kid-stage-q display${world ? ' is-bubble' : ''}`} role="heading" aria-level={2}><Spoken kit={kit} id="prompt" text={question} /></div>}
        {intro.some(c => c.url) && <button type="button" className="kid-btn3d is-sky kid-btn-icon" aria-label="Nghe câu hỏi" title="Nghe câu hỏi" onClick={() => void player.play(intro)}><Volume2 aria-hidden="true" /></button>}
        <button type="button" className="kid-btn3d is-sky kid-btn-icon kid-stage-close" aria-label="Đóng" title="Đóng" onClick={() => leave(() => onContinue(false))}><X aria-hidden="true" /></button>
      </header>
      <div className="kid-stage-body">{Body && <Body kit={kit} />}</div>
      {say && <p key={say.key} className="kid-stage-say" data-tone={say.tone} role="status">{say.text}</p>}
      {win && world && say && <WorldReward key={`reward-${say.key}`} world={world} />}
      <footer className="kid-stage-foot">
        {finished
          ? <button type="button" className="kid-btn3d is-gold" onClick={() => leave(() => onContinue(true))}><Check aria-hidden="true" />Đọc tiếp</button>
          : <button type="button" className="kid-btn3d is-sky" disabled={busy} onClick={() => leave(() => onContinue(true))}><SkipForward aria-hidden="true" />Để sau</button>}
      </footer>
    </div>
  </div>;
}

export function WorldReward({ world }: { world: World }) {
  // Sân khấu: dùng lại lớp .kid-pond-reward (tuyệt đối, không bắt chuột, ẩn khi giảm chuyển động)
  if (world === 'stage') return <div className="kid-pond-reward" aria-hidden="true">
    <i className="kid-drum" />
    {[0, 1, 2, 3, 4, 5].map(i => <b key={i} className="kid-bloom" style={{ '--i': i } as CSSProperties} />)}
  </div>;
  return world === 'case'
    ? <div className="kid-case-stamp display" aria-hidden="true">ĐÃ TÌM RA!</div>
    : <div className="kid-pond-reward" aria-hidden="true">
        {[0, 1, 2].map(i => <i key={i} className="kid-ripple" style={{ animationDelay: `${i * 0.28}s` }} />)}
        {[0, 1, 2, 3].map(i => <b key={i} className="kid-coin" style={{ '--i': i } as CSSProperties} />)}
      </div>;
}

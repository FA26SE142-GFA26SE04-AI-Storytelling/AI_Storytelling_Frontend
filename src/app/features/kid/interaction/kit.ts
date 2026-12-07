import type { ReactNode } from 'react';
import { shuffle } from '@/app/lib/shuffle';
import type { ApiResponse } from '@/app/types/auth';
import type { ListeningAttemptRequest, ListeningAttemptResult, ListeningStepsRequest, ReadAloudResult, ReadingInteraction } from '@/app/types/childReading';

/** Một đoạn tiếng để đọc; id để tô sáng thẻ/chữ đang đọc, text + timings để chữ sáng theo giọng. */
export type Clip = { url?: string | null; id?: ClipId; text?: string | null; timings?: string | null };
export type ClipId = string | number;
/** ok: xanh (đúng, khen); hint: vàng + rung nhẹ (gợi ý chọn lại); info: vàng nhạt (nói đáp án, ghi nhận). Không bao giờ "sai". */
export type Tone = 'ok' | 'hint' | 'info';
export type Say = { text: string; tone: Tone; key: number };

/** Những gì khung "sân khấu" đưa cho phần thân của từng loại tương tác. */
export interface Kit {
  q: ReadingInteraction;
  busy: boolean;
  /** Bố mẹ bật giọng nói và màn đọc có hàm chấm mic. */
  voiceOn: boolean;
  /** Tranh của cảnh vừa nghe (loại không có tranh riêng dùng làm sân khấu). */
  sceneImageUrl: string | null;
  /** Đoạn tiếng đang phát (id) và chữ đang đọc trong đoạn đó. */
  reading: ClipId | null;
  word: { id: ClipId; start: number; end: number } | null;
  /** Đọc lần lượt; xong hết trả true, bị ngắt (bấm thứ khác, đóng) trả false. */
  play: (clips: Clip[]) => Promise<boolean>;
  stop: () => void;
  /** Gửi câu trả lời, hiện phản hồi và đọc lead → tiếng phản hồi → after. Trả null khi gửi không được hoặc hộp đã đóng. */
  /** onInvalid: Backend trả 400 (vd. câu đã xong ở lần mở trước) thì gọi hàm này, không báo lỗi. */
  submit: (body: ListeningAttemptRequest, opts?: { lead?: Clip[]; after?: Clip[] | ((r: ListeningAttemptResult) => Clip[]); onInvalid?: () => void;
    /** quiet: không hiện / không đọc phản hồi (phần thân tự lo, vd. chọn vai, hai mặt của nhận định). */ quiet?: boolean }) => Promise<ListeningAttemptResult | null>;
  say: (text: string | null | undefined, tone: Tone, audio?: string | null) => void;
  /** Bé đã xong: hiện nút "Đọc tiếp". */
  finish: () => void;
  /** Rời tương tác như "Để sau" (giọng kể đọc tiếp). */
  skip: () => void;
  /** Nghe lại một cảnh (EventOrdering). */
  replay: (sceneIndex: number) => void;
  practice: (audio: Blob, lineId?: number) => Promise<ApiResponse<ReadAloudResult>>;
  steps: (body: ListeningStepsRequest) => Promise<unknown>;
  freeAnswer: (audio: Blob) => Promise<ApiResponse<{ saved: boolean }>>;
  /** Hộp đã đóng: phần thân không phát tiếng, không gửi thêm. */
  closed: () => boolean;
}

export type BodyProps = { kit: Kit };
export type BodyEntry = {
  Body: (p: BodyProps) => ReactNode;
  /** Tiếng tự đọc khi mở và khi bấm loa ở hàng trên; mặc định câu hỏi rồi từng đáp án. */
  intro?: (q: ReadingInteraction) => Clip[];
  /** instruction: hàng trên hiện câu hướng dẫn thay vì prompt (prompt của loại này là nội dung dài). */
  heading?: 'instruction';
};

/** Câu hiện ở hàng trên: câu hỏi hoặc câu hướng dẫn cố định cho bé chưa biết chữ. */
export const questionOf = (q: ReadingInteraction) => q.prompt || q.instruction || q.question || '';
export const questionClip = (q: ReadingInteraction): Clip => q.audioUrls?.prompt
  ? { url: q.audioUrls.prompt, id: 'prompt', text: q.prompt, timings: q.audioWordTimings?.prompt }
  : { url: q.audioUrls?.instruction, id: 'prompt', text: q.prompt ? null : q.instruction };
/** Câu hướng dẫn cố định (đọc ở hàng trên khi heading = instruction). */
export const instructionClip = (q: ReadingInteraction): Clip => ({ url: q.audioUrls?.instruction, id: 'prompt', text: q.instruction });
export const defaultIntro = (q: ReadingInteraction): Clip[] =>
  [questionClip(q), ...q.options.map(o => ({ url: o.audioUrl, id: o.id }))];

/** Bộ số giả ngẫu nhiên cố định theo seed (mulberry32): cùng một câu hỏi luôn ra cùng một thứ tự. */
const seeded = (seed: number) => {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
/** Thứ tự đáp án hiện cho bé (đã xáo để không nhớ vị trí). Cố định theo câu hỏi để tiếng đọc A, B, C khớp đúng thứ tự trên màn hình. */
export const shownOptions = (q: ReadingInteraction) => shuffle(q.options, seeded(q.id));
/** Đọc câu hỏi rồi từng đáp án theo đúng thứ tự đang hiện trên màn hình. */
export const choiceIntro = (q: ReadingInteraction): Clip[] =>
  [questionClip(q), ...shownOptions(q).map(o => ({ url: o.audioUrl, id: o.id }))];

/** Màu phản hồi: đúng hoặc loại không chấm (khen, ghi nhận) xanh; còn lượt chọn lại thì gợi ý vàng; nói đáp án vàng nhạt. */
export const toneOf = (r: ListeningAttemptResult): Tone =>
  r.canRetry || r.type === 'EventOrdering' && r.matched === false && !r.revealed ? 'hint' : r.matched === false || r.revealed ? 'info' : 'ok';
/** EventOrdering không có canRetry: xếp chưa khớp mà chưa lộ thứ tự đúng thì cho xếp lại. */
export const canRetry = (r: ListeningAttemptResult) =>
  r.type === 'EventOrdering' ? r.matched === false && !r.revealed : !!r.canRetry;
export const fallbackFeedback = (tone: Tone) => tone === 'hint' ? 'Mình thử lại nhé.' : tone === 'info' ? 'Mình cùng xem nhé.' : 'Bé làm tốt lắm!';

/** Điểm chạm trong tranh, chuẩn hoá 0–1 theo khung ảnh đang hiện (góc trên trái là 0,0) như HotspotBox của Backend. */
export function pointIn(rect: { left: number; top: number; width: number; height: number }, clientX: number, clientY: number) {
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return { x: clamp((clientX - rect.left) / (rect.width || 1)), y: clamp((clientY - rect.top) / (rect.height || 1)) };
}

/** Đặt thẻ vào ô: thẻ rời ô cũ (nếu có), thẻ đang ở ô đích bị đẩy về chỗ chọn. */
export function placeCard(slots: (number | null)[], id: number, slot: number): (number | null)[] {
  const next = slots.map(v => v === id ? null : v);
  if (slot >= 0 && slot < next.length) next[slot] = id;
  return next;
}

'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { StorytellingWakeCheck } from '@/app/types/childReading';
import type { StorytellingPhase } from './useStorytellingTurn';

/**
 * Lời người kể báo đang nghe, thu sẵn bằng giọng kể mặc định nên truyện nào cũng có và phát ngay, không chờ máy chủ.
 * Gói truyện có câu riêng đã duyệt thì dùng câu đó.
 */
export const LISTENING_CLIP = { url: '/audio/tale-listening.wav', text: 'Tale nghe đây, em hỏi đi!' };
/** Bé gọi tên kèm luôn câu hỏi: báo đã nghe trong lúc tìm câu trả lời. */
export const HEARD_CLIP = { url: '/audio/tale-heard.wav', text: 'Tale nghe rồi, em chờ chút nhé!' };

/** Nghe giống tiếng gọi mà không chắc: Tale cứ đáp là đang nghe rồi chờ trong chốc lát, không bắt gọi lại. */
export const MAYBE_WINDOW_MS = 8000;
/** Đã đáp một lần không chắc thì trong bấy lâu không đáp nữa, để Tale không chen vào khi cả nhà đang nói chuyện. */
export const MAYBE_PAUSE_MS = 30_000;
/** Câu hỏi của bé không tới được máy chủ. */
export const OFFLINE_CLIP = { url: '/audio/tale-offline.wav', text: 'Tale chưa nối được mạng, mình nghe truyện tiếp nhé!' };
const OFFLINE_HINT = 'Tale chưa nối được mạng, em gọi lại sau một chút nhé';

/** Tale vừa kể lại một đoạn theo lời bé: trong bấy lâu, bé hỏi tiếp mà máy chưa nghe ra tên thì yêu cầu rõ ràng vẫn được nhận. */
export const AFTER_REPLAY_MS = 20_000;
export const justReplayed = (replayedAt: number | null, now: number) => replayedAt !== null && now - replayedAt < AFTER_REPLAY_MS;

/**
 * Nhớ bé bắt đầu nói ở chỗ nào của truyện cho từng đoạn ghi: truyện vẫn kể trong lúc nghe và hỏi máy chủ nên có thể đã sang
 * trang khác khi câu hỏi được gửi đi. Đoạn ghi bằng nút thì không có, dùng chỗ hiện tại (truyện đang dừng).
 */
export function createAskedPlaces<T>() {
  const places = new WeakMap<Blob, T>();
  let started: T | undefined;
  return {
    speechStarted(place: T | undefined) { started = place; },
    recorded(audio: Blob) { if (started !== undefined) places.set(audio, started); started = undefined; },
    /** `audio` ghép từ nhiều đoạn ghi, bắt đầu bằng đoạn `first`. */
    joined(audio: Blob, first: Blob) { const place = places.get(first); if (place !== undefined) places.set(audio, place); },
    of: (audio: Blob) => places.get(audio),
  };
}

/** 'offline': không tới được máy chủ; 'refused': máy chủ không nhận lúc này (ví dụ phiên đọc vừa bị dừng). */
export type WakeProblem = 'offline' | 'refused';
/** Không có phản hồi hoặc máy chủ đang hỏng, không phải bị từ chối. */
export const isOffline = (status: number | undefined) => !status || status >= 500;
/** Trợ lý kể chuyện chưa mở hoặc Admin vừa tắt trên cả hệ thống (mã lỗi của Backend). */
export const isTaleClosed = (r: { status?: number; errors?: readonly string[] | null }) => r.status === 403 && !!r.errors?.includes('STORYTELLING_UNAVAILABLE');

/** Báo chưa nghe ra tên gọi (hoặc lỗi mạng) trong bấy lâu rồi trở lại dòng chỉ dẫn thường. */
const MISSED_HINT_MS = 6000;

type Check = (audio: Blob, signal: AbortSignal) => Promise<StorytellingWakeCheck | null>;
/** Đoạn nói chờ được xem tối đa: tiếng truyện vọng lại ngay sau tiếng gọi không đè mất tiếng gọi, phòng ồn cũng không dồn ứ. */
const MAX_WAITING = 3;
/**
 * Lời bé nói tiếp trong lúc chờ xác nhận tên: `followed` là các đoạn đã nói xong, `speaking` là bé đang nói dở. Bé hay ngừng một
 * nhịp sau "Tale ơi" nên yêu cầu thật thường nằm ở đây.
 */
type AfterCall = { followed: Blob[]; speaking: boolean };
type OnCalled = (audio: Blob, result: StorytellingWakeCheck, after: AfterCall) => void;

/** Các đoạn ghi mang yêu cầu của bé: đoạn đầu chỉ có tên gọi thì bỏ, có cả đầu câu hỏi thì giữ. */
export const clipsOfCall = (audio: Blob, result: StorytellingWakeCheck, followed: Blob[]) =>
  result.hasQuestion ? [audio, ...followed] : followed;

/**
 * Hỏi máy chủ xem đoạn vừa nghe có gọi "Tale ơi" không, trong lúc truyện vẫn kể. Mỗi lần hỏi một đoạn; đang chờ mà có
 * tiếng nói khác thì xếp hàng, giữ vài đoạn mới nhất; đúng là gọi Tale thì các đoạn đó là lời bé nói tiếp và được giao kèm.
 * Không gọi tên, lỗi hoặc đã huỷ thì bỏ đoạn ghi, truyện kể tiếp.
 * `check` trả null khi máy chủ từ chối, ném lỗi khi không tới được máy chủ.
 */
export function createWakeCalls(check: Check, onCalled: OnCalled, { onMissed, onUnsure, onFailed }: {
  onMissed?: () => void; onUnsure?: () => void; onFailed?: (problem: WakeProblem) => void;
} = {}) {
  let abort: AbortController | null = null;
  let waiting: Blob[] = [];
  let speaking = false;

  const run = async (audio: Blob) => {
    const mine = new AbortController();
    abort = mine;
    let problem: WakeProblem = 'refused';
    const result = await check(audio, mine.signal).catch(() => { problem = 'offline'; return null; });
    if (abort !== mine) return;
    abort = null;
    if (result?.addressed) {
      const followed = waiting;
      waiting = [];
      onCalled(audio, result, { followed, speaking });
      return;
    }
    const next = waiting.shift();
    if (next) void run(next);
    else if (result?.unsure) onUnsure?.();
    else if (result) onMissed?.();
    else onFailed?.(problem);
  };

  return {
    submit(audio: Blob) { if (abort) waiting = [...waiting, audio].slice(-MAX_WAITING); else void run(audio); },
    /** Micro vừa bắt đầu (true) hoặc vừa ghi xong (false) một câu nói. */
    speaking(value: boolean) { speaking = value; },
    cancel() { abort?.abort(); abort = null; waiting = []; speaking = false; },
  };
}

export type TaleState = 'ready' | 'hearing' | 'thinking' | 'talking' | 'starting' | 'resting' | 'off' | 'trouble';
export type TaleStatus = { state: TaleState; text: string };

/**
 * Tale đang làm gì, để bé và người lớn biết lúc nào gọi được. Chỉ báo "ready" khi micro thật sự nghe được bé ngay lúc đó;
 * `phrase` là tiếng gọi máy chủ đang nghe được.
 */
export function taleStatus(now: {
  /** Bé không tắt micro của Tale. */
  on: boolean; listenOnly: boolean; bedtime: boolean; conversationOff: boolean;
  /** Đang có hoạt động khác (câu đố, đọc to, nghỉ mắt…). */
  blocked: boolean; hasNarration: boolean; phase: StorytellingPhase;
  micFailed: boolean; ready: boolean; hearing: boolean; checking: boolean; missed: boolean; problem: WakeProblem | null;
}, phrase: string | undefined): TaleStatus {
  if (now.bedtime) return { state: 'resting', text: 'Đến giờ ngủ rồi nên Tale chỉ kể chuyện thôi nhé' };
  if (now.listenOnly) return { state: 'resting', text: 'Em đang bật Chỉ nghe nên Tale nghỉ. Tắt Chỉ nghe để gọi Tale nhé' };
  if (now.conversationOff) return { state: 'resting', text: 'Em đang tắt hội thoại nên Tale nghỉ. Bật hội thoại để gọi Tale nhé' };
  if (now.phase === 'inviting' || now.phase === 'responding') return { state: 'talking', text: 'Tale đang nói với em…' };
  if (now.phase === 'resolving') return { state: 'thinking', text: 'Tale đang nghĩ câu trả lời…' };
  if (now.phase === 'listening') return { state: 'hearing', text: 'Đến lượt em, Tale đang đợi em đây' };
  if (!now.on) return { state: 'off', text: 'Tale đang ngủ. Em chạm vào Tale để gọi dậy nhé' };
  if (now.blocked) return { state: 'resting', text: 'Em làm xong phần này rồi gọi Tale nhé' };
  if (now.micFailed) return { state: 'trouble', text: 'Chưa mở được micro, em nhờ bố mẹ cho phép micro nhé' };
  if (now.hearing) return { state: 'hearing', text: 'Nghe thấy tiếng nói…' };
  if (now.checking) return { state: 'thinking', text: 'Đang xem em có gọi Tale không…' };
  if (now.problem === 'offline') return { state: 'trouble', text: OFFLINE_HINT };
  if (now.problem) return { state: 'trouble', text: 'Tale chưa nghe được lúc này, em gọi lại sau một chút nhé' };
  if (!now.hasNarration) return { state: 'resting', text: 'Trang này chưa có giọng kể nên Tale chưa nghe em được' };
  if (!now.ready) return { state: 'starting', text: 'Tale đang chuẩn bị nghe…' };
  if (now.missed) return { state: 'ready', text: 'Chưa nghe ra tên gọi, em gọi “Kể chuyện ơi” thử nhé' };
  const call = phrase === 'Tale ơi' ? '“Tale ơi” hoặc “Kể chuyện ơi”' : `“${phrase || 'Tale ơi'}”`;
  return { state: 'ready', text: `Em gọi ${call} rồi hỏi nhé` };
}

/** Gắn với màn đọc: tắt rảnh tay, khoá hội thoại hoặc rời truyện thì bỏ lần hỏi đang chờ. */
export function useWakeCalls({ active, check, onCalled, onUnsure }: {
  active: boolean; check: Check; onCalled: OnCalled; onUnsure: () => void;
}) {
  const latest = useRef({ check, onCalled, onUnsure });
  useEffect(() => { latest.current = { check, onCalled, onUnsure }; });
  const maybeAt = useRef(-Infinity);
  const [checking, setChecking] = useState(false);
  const [missed, setMissed] = useState(false);
  const [problem, setProblem] = useState<WakeProblem | null>(null);
  useEffect(() => {
    if (!missed && !problem) return;
    const timer = window.setTimeout(() => { setMissed(false); setProblem(null); }, MISSED_HINT_MS);
    return () => window.clearTimeout(timer);
  }, [missed, problem]);
  const calls = useRef<ReturnType<typeof createWakeCalls> | null>(null);
  useEffect(() => {
    if (!active) return;
    const current = createWakeCalls(
      async (audio, signal) => {
        setChecking(true);
        setMissed(false);
        setProblem(null);
        try { return await latest.current.check(audio, signal); } finally { if (!signal.aborted) setChecking(false); }
      },
      (audio, result, after) => latest.current.onCalled(audio, result, after),
      {
        onMissed: () => setMissed(true),
        onUnsure: () => {
          if (performance.now() - maybeAt.current < MAYBE_PAUSE_MS) { setMissed(true); return; }
          maybeAt.current = performance.now();
          latest.current.onUnsure();
        },
        onFailed: setProblem,
      },
    );
    calls.current = current;
    return () => { current.cancel(); calls.current = null; setChecking(false); setMissed(false); setProblem(null); };
  }, [active]);
  const submit = useCallback((audio: Blob) => calls.current?.submit(audio), []);
  const speaking = useCallback((value: boolean) => calls.current?.speaking(value), []);
  return { submit, speaking, checking, missed, problem };
}

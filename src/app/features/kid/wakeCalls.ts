'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { StorytellingWakeCheck } from '@/app/types/childReading';

/**
 * Lời người kể báo đang nghe, thu sẵn bằng giọng kể mặc định nên truyện nào cũng có và phát ngay, không chờ máy chủ.
 * Gói truyện có câu riêng đã duyệt thì dùng câu đó.
 */
export const LISTENING_CLIP = { url: '/audio/tale-listening.wav', text: 'Tale nghe đây, em hỏi đi!' };
/** Bé gọi tên kèm luôn câu hỏi: báo đã nghe trong lúc tìm câu trả lời. */
export const HEARD_CLIP = { url: '/audio/tale-heard.wav', text: 'Tale nghe rồi, em chờ chút nhé!' };

/** Báo chưa nghe ra tên gọi trong bấy lâu rồi trở lại dòng chỉ dẫn thường. */
const MISSED_HINT_MS = 6000;

type Check = (audio: Blob, signal: AbortSignal) => Promise<StorytellingWakeCheck | null>;
type OnCalled = (audio: Blob, result: StorytellingWakeCheck) => void;

/**
 * Hỏi máy chủ xem đoạn vừa nghe có gọi "Tale ơi" không, trong lúc truyện vẫn kể. Mỗi lần hỏi một đoạn; đang chờ mà có
 * tiếng nói khác thì chỉ giữ đoạn mới nhất. Không gọi tên, lỗi hoặc đã huỷ thì bỏ đoạn ghi, truyện kể tiếp.
 */
export function createWakeCalls(check: Check, onCalled: OnCalled, onMissed?: () => void) {
  let abort: AbortController | null = null;
  let waiting: Blob | null = null;

  const run = async (audio: Blob) => {
    const mine = new AbortController();
    abort = mine;
    const result = await check(audio, mine.signal).catch(() => null);
    if (abort !== mine) return;
    abort = null;
    const next = waiting;
    waiting = null;
    if (result?.addressed) onCalled(audio, result);
    else if (next) void run(next);
    else if (result) onMissed?.();
  };

  return {
    submit(audio: Blob) { if (abort) waiting = audio; else void run(audio); },
    cancel() { abort?.abort(); abort = null; waiting = null; },
  };
}

/** Dòng chỉ dẫn cạnh nút rảnh tay; `phrase` là tiếng gọi máy chủ đang nghe được. Null = không có gì để nói. */
export function handsFreeStatus(
  { micFailed, listening, hearing, checking, missed = false }: { micFailed: boolean; listening: boolean; hearing: boolean; checking: boolean; missed?: boolean },
  phrase: string | undefined,
): string | null {
  if (micFailed) return "Chưa mở được micro, em nhờ bố mẹ cho phép micro nhé";
  if (hearing) return "Nghe thấy tiếng nói…";
  if (checking) return "Đang xem em có gọi người kể không…";
  if (!listening) return null;
  if (missed) return "Chưa nghe ra tên gọi, em gọi “Kể chuyện ơi” thử nhé";
  const call = phrase === "Tale ơi" ? "“Tale ơi” hoặc “Kể chuyện ơi”" : `“${phrase || "Tale ơi"}”`;
  return `Em gọi ${call} rồi hỏi nhé`;
}

/** Gắn với màn đọc: tắt rảnh tay, khoá hội thoại hoặc rời truyện thì bỏ lần hỏi đang chờ. */
export function useWakeCalls({ active, check, onCalled }: { active: boolean; check: Check; onCalled: OnCalled }) {
  const latest = useRef({ check, onCalled });
  useEffect(() => { latest.current = { check, onCalled }; });
  const [checking, setChecking] = useState(false);
  const [missed, setMissed] = useState(false);
  useEffect(() => {
    if (!missed) return;
    const timer = window.setTimeout(() => setMissed(false), MISSED_HINT_MS);
    return () => window.clearTimeout(timer);
  }, [missed]);
  const calls = useRef<ReturnType<typeof createWakeCalls> | null>(null);
  useEffect(() => {
    if (!active) return;
    const current = createWakeCalls(
      async (audio, signal) => {
        setChecking(true);
        setMissed(false);
        try { return await latest.current.check(audio, signal); } finally { if (!signal.aborted) setChecking(false); }
      },
      (audio, result) => latest.current.onCalled(audio, result),
      () => setMissed(true),
    );
    calls.current = current;
    return () => { current.cancel(); calls.current = null; setChecking(false); setMissed(false); };
  }, [active]);
  const submit = useCallback((audio: Blob) => calls.current?.submit(audio), []);
  return { submit, checking, missed };
}

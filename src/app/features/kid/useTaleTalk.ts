'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ApiResponse } from '@/app/types/auth';
import { useClips } from './interaction/useClips';
import { micToast } from './KidSummary';
import { useRecorder } from './useRecorder';
import { isTaleClosed } from './wakeCalls';

export type TaleSpeech = { text: string; audioUrl: string | null; replyKey?: string | null };
const SEND_TIMEOUT_MS = 30_000;
const RETRY_TEXT = 'Mình chưa nghe được. Em thử lại nhé.';

/** File tiếng của lời Tale: câu định sẵn đã thu ở máy, câu khác do máy chủ gửi; null = chưa có tiếng. */
export function taleAudioUrl(speech: TaleSpeech): string | null {
  return speech.replyKey && /^[a-z-]+$/.test(speech.replyKey) ? `/audio/tale/${speech.replyKey}.wav` : speech.audioUrl;
}

/** Lỗi do bố mẹ tắt giọng nói, hết giờ… thì nói đúng lý do của máy chủ; lỗi mạng hay mã lỗi kỹ thuật thì mời bé thử lại. */
export function taleErrorText(status: number | undefined, message: string): string {
  return (status === 400 || status === 403) && message ? message : RETRY_TEXT;
}

/**
 * Một lượt nói chuyện với Tale sau khi truyện hết: bé bấm nói → ghi xong tự gửi → Tale đáp bằng tiếng và chữ.
 * `active` = trang này đang hiện; rời trang thì tắt micro và tiếng. `say` đọc bằng giọng trình duyệt khi lời đáp chưa có tiếng.
 * `followUp` = việc làm sau khi Tale nói xong (kể lại đoạn bé xin); bé bấm hỏi tiếp hay rời trang trước đó thì bỏ.
 */
export function useTaleTalk<T>({ active, maxBytes, maxSeconds, send, speechOf, say, hush, followUp, onClosed }: {
  active: boolean; maxBytes: number; maxSeconds: number;
  send: (audio: Blob, signal: AbortSignal) => Promise<ApiResponse<T>>;
  speechOf: (data: T) => TaleSpeech;
  say: (text: string) => void; hush: () => void;
  followUp?: (data: T) => (() => void) | null;
  /** Tale vừa bị tắt trên hệ thống: nơi gọi đổi sang phần gửi bố mẹ, không đọc lỗi cho bé. */
  onClosed?: () => void;
}) {
  const rec = useRecorder(maxBytes, maxSeconds);
  const { player } = useClips();
  const [busy, setBusy] = useState(false);
  const [speech, setSpeech] = useState<TaleSpeech | null>(null);
  const [data, setData] = useState<T | null>(null);
  const sent = useRef<Blob | null>(null);
  const request = useRef<AbortController | null>(null);
  const turn = useRef(0);
  const latest = useRef({ active, send, speechOf, say, followUp, onClosed });
  useEffect(() => { latest.current = { active, send, speechOf, say, followUp, onClosed }; });
  useEffect(() => micToast(rec.state), [rec.state]);

  const speak = useCallback(async (line: TaleSpeech) => {
    if (!latest.current.active) return;
    const url = taleAudioUrl(line);
    if (url) await player.play([{ url }]);
    else latest.current.say(line.text);
  }, [player]);

  const deliver = useCallback(async (audio: Blob) => {
    const controller = new AbortController();
    request.current = controller;
    const timer = window.setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
    setBusy(true);
    const r = await latest.current.send(audio, controller.signal);
    window.clearTimeout(timer);
    if (request.current !== controller) return;
    request.current = null;
    setBusy(false);
    if (isTaleClosed(r) && latest.current.onClosed) { latest.current.onClosed(); return; }
    const line = r.success && r.data ? latest.current.speechOf(r.data) : { text: taleErrorText(r.status, r.message), audioUrl: null };
    setData(r.success ? r.data : null);
    setSpeech(line);
    const next = r.success && r.data ? latest.current.followUp?.(r.data) : null;
    if (!next) { void speak(line); return; }
    // Lời chưa có tiếng thì chỉ hiện chữ: giọng trình duyệt sẽ đọc chồng lên giọng kể.
    const mine = turn.current;
    if (taleAudioUrl(line)) await speak(line);
    if (latest.current.active && mine === turn.current) next();
  }, [speak]);

  useEffect(() => {
    if (rec.state !== 'ready' || !rec.blob || sent.current === rec.blob) return;
    sent.current = rec.blob;
    void deliver(rec.blob);
  }, [rec.state, rec.blob, deliver]);

  const recording = rec.state === 'recording';
  const { reset, stop } = rec;
  useEffect(() => {
    if (active) return;
    turn.current++;
    player.stop();
    if (recording) reset();
  }, [active, player, recording, reset]);
  useEffect(() => () => { const pending = request.current; request.current = null; pending?.abort(); }, []);

  const start = async () => {
    if (busy) return;
    turn.current++;
    player.stop(); hush(); setSpeech(null);
    await rec.start();
  };
  const replay = () => { if (speech) { hush(); void speak(speech); } };

  return { recording, seconds: rec.seconds, preparing: rec.state === 'converting', busy: busy || rec.state === 'converting', speech, data, blob: rec.blob, start, stop, replay };
}

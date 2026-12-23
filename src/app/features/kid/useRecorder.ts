'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toWav, wavMaxSeconds } from '@/app/lib/wav';

export type RecorderState = 'idle' | 'recording' | 'converting' | 'ready' | 'denied' | 'unsupported';

const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];

/**
 * Ghi âm giọng bé bằng micro của trình duyệt.
 * Ghi xong thì đổi sang WAV vì kho media của backend chỉ nhận WAV/MP3; thời lượng tối đa tính theo cỡ file WAV
 * để không vượt `maxBytes`. Máy không đổi được thì gửi nguyên bản gốc.
 */
export function useRecorder(maxBytes: number, maxSecondsWanted = 120) {
  const maxSeconds = Math.max(5, Math.min(maxSecondsWanted, wavMaxSeconds(maxBytes)));
  const [state, setState] = useState<RecorderState>('idle');
  const [seconds, setSeconds] = useState(0);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const bytes = useRef(0);
  const timer = useRef<number | null>(null);
  const attempt = useRef(0);
  const finalizing = useRef(false);

  const release = useCallback(() => {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach(t => t.stop());
    stream.current = null;
  }, []);

  const stop = useCallback(() => {
    const active = recorder.current;
    if (!active) return finalizing.current;
    if (active.state !== 'inactive') active.stop();
    return true;
  }, []);

  const cancel = useCallback(() => {
    attempt.current += 1;
    finalizing.current = false;
    const active = recorder.current;
    if (active) {
      active.ondataavailable = null;
      active.onstop = null;
      active.onerror = null;
    }
    stop();
    recorder.current = null;
    release();
  }, [release, stop]);

  const reset = useCallback(() => {
    cancel();
    setUrl(null);
    setBlob(null); setSeconds(0); setState('idle');
  }, [cancel]);

  const start = useCallback(async () => {
    if (typeof window === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setState('unsupported'); return; }
    reset();
    const currentAttempt = attempt.current;
    let acceptedStream: MediaStream;
    try {
      // Giống luồng rảnh tay: khử tiếng vọng từ loa, giảm tiếng nền và tự cân âm lượng.
      acceptedStream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      if (attempt.current === currentAttempt) setState('denied');
      return;
    }
    if (attempt.current !== currentAttempt) {
      acceptedStream.getTracks().forEach(track => track.stop());
      return;
    }
    stream.current = acceptedStream;
    const mime = MIME_CANDIDATES.find(m => MediaRecorder.isTypeSupported(m));
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(acceptedStream, mime ? { mimeType: mime } : undefined);
    } catch {
      cancel();
      setState('unsupported');
      return;
    }
    recorder.current = rec; chunks.current = []; bytes.current = 0;
    rec.ondataavailable = e => {
      if (!e.data.size) return;
      chunks.current.push(e.data); bytes.current += e.data.size;
      if (bytes.current >= maxBytes * 0.9) stop();
    };
    rec.onstop = () => {
      if (attempt.current !== currentAttempt) return;
      finalizing.current = true;
      recorder.current = null;
      release();
      // Backend chỉ đọc loại file, bỏ phần codecs.
      const type = (rec.mimeType || mime || 'audio/webm').split(';')[0];
      const raw = new Blob(chunks.current, { type });
      setState('converting');
      void toWav(raw).catch(() => raw).then(out => {
        if (attempt.current !== currentAttempt) return;
        setBlob(out); setUrl(URL.createObjectURL(out)); setState('ready');
      });
    };
    rec.onerror = () => {
      if (attempt.current !== currentAttempt) return;
      cancel();
      setState('unsupported');
    };
    try {
      rec.start(1000);
    } catch {
      cancel();
      setState('unsupported');
      return;
    }
    setSeconds(0); setState('recording');
    let elapsed = 0;
    timer.current = window.setInterval(() => {
      elapsed += 1;
      setSeconds(elapsed);
      if (elapsed >= maxSeconds) stop();
    }, 1000);
  }, [cancel, maxBytes, maxSeconds, release, reset, stop]);

  useEffect(() => cancel, [cancel]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  return { state, seconds, blob, url, start, stop, reset };
}

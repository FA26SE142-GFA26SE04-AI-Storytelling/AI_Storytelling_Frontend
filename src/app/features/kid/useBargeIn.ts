'use client';
import { useEffect, useRef, useState } from 'react';
import { encodeMonoWav, WAV_SAMPLE_RATE } from '@/app/lib/wav';

/** Mức tối thiểu (RMS) để coi là tiếng nói, dù tiếng nền rất nhỏ. */
const MIN_SPEECH_LEVEL = 0.02;
/** Tiếng nói phải to hơn tiếng nền đã học bao nhiêu lần. */
const FLOOR_RATIO = 4;
/** Phải kéo dài liên tục bấy nhiêu ms mới tính (bỏ tiếng ho, lật trang). */
const ONSET_MS = 300;
/** Thời gian đầu chỉ học tiếng nền (tiếng kể còn vọng lại sau khử vọng, tiếng phòng). */
const WARMUP_MS = 800;
const SAMPLE_MS = 50;
/** Giữ lại bấy nhiêu ms trước lúc phát hiện để không mất đầu câu (chỉ trong bộ nhớ, không gửi khi chưa phát hiện). */
const PREROLL_MS = 800;
/** Im lặng bấy nhiêu ms thì coi như bé nói xong. */
const END_SILENCE_MS = 700;
/** Một lượt nói tối đa (giống cửa sổ nghe của lượt bé tự hỏi). */
const MAX_UTTERANCE_MS = 7000;

/**
 * Hands-free (thử nghiệm, ST-TC-35): nhận mức âm thanh theo thời gian, báo true một lần khi có tiếng nói kéo dài
 * rõ hơn tiếng nền. Chạy hoàn toàn trên máy; không giữ hay gửi âm thanh.
 */
export function createSpeechDetector() {
  let startedAt: number | null = null;
  let floor: number | null = null;
  let speechSince: number | null = null;
  let fired = false;
  return {
    /** Ngưỡng đang dùng để coi là tiếng nói. */
    threshold: () => Math.max(MIN_SPEECH_LEVEL, (floor ?? 0) * FLOOR_RATIO),
    push(level: number, now: number): boolean {
      if (fired) return false;
      startedAt ??= now;
      const threshold = Math.max(MIN_SPEECH_LEVEL, (floor ?? level) * FLOOR_RATIO);
      if (now - startedAt < WARMUP_MS || level < threshold) {
        floor = floor === null ? level : floor * 0.95 + level * 0.05;
        speechSince = null;
        return false;
      }
      speechSince ??= now;
      if (now - speechSince + SAMPLE_MS < ONSET_MS) return false;
      fired = true;
      return true;
    },
  };
}

/** Hạ tần số lấy mẫu bằng cách lấy trung bình từng khoảng (đủ cho giọng nói). */
export function resampleMono(samples: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return samples;
  const ratio = fromRate / toRate;
  const out = new Float32Array(Math.floor(samples.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const from = Math.floor(i * ratio), to = Math.max(from + 1, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = from; j < to; j++) sum += samples[j];
    out[i] = sum / (to - from);
  }
  return out;
}

type CaptureResult = { event?: 'speech' | 'done'; samples?: Float32Array };

/**
 * Ghép bộ phát hiện với bản ghi: luôn giữ ~0,8 giây gần nhất trong bộ nhớ; khi phát hiện bé nói thì bản ghi bắt đầu
 * từ phần giữ lại đó (không mất đầu câu), dừng khi im lặng 0,7 giây hoặc đủ 7 giây. Khi không "armed" (người kể không
 * đang kể) thì bỏ qua mọi âm thanh, trừ khi đang ghi dở một lượt.
 */
export function createUtteranceCapture(sampleRate: number) {
  let detector = createSpeechDetector();
  let armed = true;
  let preroll: Float32Array[] = [];
  let prerollSamples = 0;
  let recording: Float32Array[] | null = null;
  let recordedSamples = 0;
  let lastVoiceAt = 0;
  const maxSamples = Math.round(sampleRate * MAX_UTTERANCE_MS / 1000);
  const prerollMax = Math.round(sampleRate * PREROLL_MS / 1000);
  const resetIdle = () => { detector = createSpeechDetector(); preroll = []; prerollSamples = 0; };
  return {
    setArmed(value: boolean) { if (armed !== value && !value && !recording) resetIdle(); armed = value; },
    capturing: () => recording !== null,
    push(chunk: Float32Array, level: number, now: number): CaptureResult {
      if (recording) {
        recording.push(chunk); recordedSamples += chunk.length;
        if (level >= detector.threshold() * 0.5) lastVoiceAt = now;
        if (now - lastVoiceAt < END_SILENCE_MS && recordedSamples < maxSamples) return {};
        const samples = new Float32Array(Math.min(recordedSamples, maxSamples));
        let offset = 0;
        for (const part of recording) {
          if (offset >= samples.length) break;
          const take = part.subarray(0, samples.length - offset);
          samples.set(take, offset); offset += take.length;
        }
        recording = null; recordedSamples = 0; resetIdle();
        return { event: 'done', samples };
      }
      if (!armed) return {};
      preroll.push(chunk); prerollSamples += chunk.length;
      while (preroll.length > 1 && prerollSamples - preroll[0].length >= prerollMax) prerollSamples -= preroll.shift()!.length;
      if (!detector.push(level, now)) return {};
      recording = preroll; recordedSamples = prerollSamples; lastVoiceAt = now;
      preroll = []; prerollSamples = 0;
      return { event: 'speech' };
    },
  };
}

/**
 * Nghe rảnh tay (thử nghiệm): khi `enabled`, mở micro (khử tiếng vọng) và giữ mở trong phiên; chỉ phát hiện khi `armed`
 * (người kể đang kể). Phát hiện bé nói thì gọi `onSpeech` (dừng truyện, mở lượt bé hỏi); bé nói xong thì gọi
 * `onUtterance` với đúng đoạn đã ghi (có cả đầu câu). Âm thanh chỉ rời máy qua `onUtterance`.
 */
export function useBargeIn({ enabled, armed, onSpeech, onUtterance }: {
  enabled: boolean; armed: boolean; onSpeech: () => void; onUtterance: (audio: Blob) => void;
}) {
  const [listening, setListening] = useState(false);
  const callbacks = useRef({ onSpeech, onUtterance });
  const armedRef = useRef(armed);
  useEffect(() => { callbacks.current = { onSpeech, onUtterance }; armedRef.current = armed; });

  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    void navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    }).then((value) => {
      if (cancelled) { value.getTracks().forEach((track) => track.stop()); return; }
      stream = value;
      context = new AudioContext();
      const rate = context.sampleRate;
      const capture = createUtteranceCapture(rate);
      // ScriptProcessor cho thẳng từng khối mẫu liên tục (AnalyserNode chỉ cho ảnh chụp, không ghi liền mạch được).
      const processor = context.createScriptProcessor(2048, 1, 1);
      const silent = context.createGain();
      silent.gain.value = 0;
      context.createMediaStreamSource(value).connect(processor);
      processor.connect(silent).connect(context.destination);
      processor.onaudioprocess = (event) => {
        const input = new Float32Array(event.inputBuffer.getChannelData(0));
        let sum = 0;
        for (const sample of input) sum += sample * sample;
        capture.setArmed(armedRef.current);
        const result = capture.push(input, Math.sqrt(sum / input.length), performance.now());
        if (result.event === 'speech') callbacks.current.onSpeech();
        if (result.samples) callbacks.current.onUtterance(encodeMonoWav(resampleMono(result.samples, rate, WAV_SAMPLE_RATE)));
      };
      setListening(true);
    }).catch(() => { /* Không có quyền micro: giữ nút "Hỏi người kể". */ });
    return () => {
      cancelled = true;
      (stream as MediaStream | null)?.getTracks().forEach((track) => track.stop());
      void (context as AudioContext | null)?.close();
      setListening(false);
    };
  }, [enabled]);

  return { listening };
}

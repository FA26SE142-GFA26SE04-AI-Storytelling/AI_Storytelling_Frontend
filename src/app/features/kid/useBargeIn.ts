'use client';
import { useEffect, useRef, useState } from 'react';
import { encodeMonoWav, WAV_SAMPLE_RATE } from '@/app/lib/wav';

/** Mức tối thiểu (RMS) để coi là tiếng nói, dù tiếng nền rất nhỏ. */
const MIN_SPEECH_LEVEL = 0.01;
/** Tiếng nói phải to hơn tiếng nền đã học bao nhiêu lần. */
const FLOOR_RATIO = 2.5;
/**
 * Đủ bấy nhiêu ms có tiếng mới tính (bỏ tiếng ho, lật trang). Cho phép ngắt ngắn giữa hai tiếng của "Tale ơi": lúc ngắt chỉ
 * trừ bớt chứ không tính lại từ đầu. Đặt nhạy được vì phát hiện nhầm không dừng truyện, chỉ thêm một lần kiểm tra tên gọi.
 */
const ONSET_MS = 200;
/** Một khối âm thanh tính tối đa bấy nhiêu ms, để lúc máy khựng không bị cộng dồn. */
const MAX_STEP_MS = 100;
/** Đang ghi mà nhỏ hơn ngưỡng nhân số này thì coi là im lặng. */
const SILENCE_RATIO = 0.7;
/** Thời gian đầu chỉ học tiếng nền (tiếng kể còn vọng lại sau khử vọng, tiếng phòng). */
const WARMUP_MS = 800;
/** Giữ lại bấy nhiêu ms trước lúc phát hiện để không mất đầu câu (chỉ trong bộ nhớ, không gửi khi chưa phát hiện). */
const PREROLL_MS = 800;
/** Im lặng bấy nhiêu ms thì coi như bé nói xong. */
const END_SILENCE_MS = 700;
/**
 * Một lượt nói tối đa. Đủ cho câu hỏi nhiều ý; nói xong sớm thì im lặng 0,7 giây là gửi ngay nên không phải chờ thêm.
 */
export const MAX_UTTERANCE_MS = 15_000;

/**
 * Hands-free (thử nghiệm, ST-TC-35): nhận mức âm thanh theo thời gian, báo true một lần khi có tiếng nói đủ lâu
 * rõ hơn tiếng nền. Chạy hoàn toàn trên máy; không giữ hay gửi âm thanh. Đã biết tiếng nền (`knownFloor`) thì nghe được
 * ngay, không cần thời gian học.
 */
export function createSpeechDetector(knownFloor: number | null = null) {
  const warmupMs = knownFloor === null ? WARMUP_MS : 0;
  let startedAt: number | null = null;
  let floor: number | null = knownFloor;
  let lastAt: number | null = null;
  let voicedMs = 0;
  let fired = false;
  return {
    /** Ngưỡng đang dùng để coi là tiếng nói. */
    floor: () => floor,
    /** Đã học xong tiếng nền: từ lúc này tiếng nói mới được nhận. */
    learned: (now: number) => startedAt !== null && now - startedAt >= warmupMs,
    threshold: () => Math.max(MIN_SPEECH_LEVEL, (floor ?? 0) * FLOOR_RATIO),
    push(level: number, now: number): boolean {
      if (fired) return false;
      startedAt ??= now;
      const step = Math.min(MAX_STEP_MS, now - (lastAt ?? now));
      lastAt = now;
      const threshold = Math.max(MIN_SPEECH_LEVEL, (floor ?? level) * FLOOR_RATIO);
      if (now - startedAt < warmupMs || level < threshold) {
        floor = floor === null ? level : floor * 0.95 + level * 0.05;
        voicedMs = Math.max(0, voicedMs - step / 2);
        return false;
      }
      voicedMs += step;
      if (voicedMs < ONSET_MS) return false;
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
 * từ phần giữ lại đó (không mất đầu câu), dừng khi im lặng 0,7 giây hoặc đủ 15 giây. Khi không "armed" (người kể không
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
  let lastFloor: number | null = null;
  let relearnAfterRecording = false;
  const maxSamples = Math.round(sampleRate * MAX_UTTERANCE_MS / 1000);
  const prerollMax = Math.round(sampleRate * PREROLL_MS / 1000);
  const resetIdle = () => { lastFloor = detector.floor() ?? lastFloor; detector = createSpeechDetector(); preroll = []; prerollSamples = 0; };
  return {
    /**
     * `keepFloor`: truyện vừa dừng để chờ bé hỏi thì dùng luôn tiếng nền đã học, bé nói ngay cũng không mất câu. Khi kể
     * tiếp thì phải học lại, vì có tiếng kể vọng vào micro.
     */
    setArmed(value: boolean, keepFloor = false) {
      if (armed !== value && !recording) {
        if (!value) resetIdle();
        else if (keepFloor) detector = createSpeechDetector(lastFloor);
      }
      armed = value;
    },
    /** Truyện bắt đầu phát: tiếng kể vọng vào micro là tiếng nền mới, phải học lại. Đang ghi dở thì học lại sau khi ghi xong. */
    relearn() {
      if (recording) relearnAfterRecording = true;
      else resetIdle();
    },
    capturing: () => recording !== null,
    /** Nghe được bé ngay lúc này (đang ở trang nghe được và đã học xong tiếng nền). */
    ready: (now: number) => armed && detector.learned(now),
    push(chunk: Float32Array, level: number, now: number): CaptureResult {
      if (recording) {
        recording.push(chunk); recordedSamples += chunk.length;
        if (level >= detector.threshold() * SILENCE_RATIO) lastVoiceAt = now;
        const ended = now - lastVoiceAt >= END_SILENCE_MS;
        if (!ended && recordedSamples < maxSamples) return {};
        const samples = new Float32Array(Math.min(recordedSamples, maxSamples));
        let offset = 0;
        for (const part of recording) {
          if (offset >= samples.length) break;
          const take = part.subarray(0, samples.length - offset);
          samples.set(take, offset); offset += take.length;
        }
        recording = null; recordedSamples = 0; resetIdle();
        // Im lặng thật thì tiếng nền cũ vẫn đúng: nghe tiếp ngay. Ồn liên tục tới hết giờ (tivi) thì phải học lại.
        if (ended && !relearnAfterRecording) detector = createSpeechDetector(lastFloor);
        relearnAfterRecording = false;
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
 * (bé đang ở trang truyện, hoặc đang chờ bé hỏi: `waitingForChild`). `narrating`: giọng kể đang phát ra loa. Có người nói
 * xong thì gọi `onUtterance` với đúng đoạn đã ghi (có cả đầu câu); không tự dừng truyện. Âm thanh chỉ rời máy qua `onUtterance`.
 */
export function useBargeIn({ enabled, armed, narrating, waitingForChild, onSpeech, onUtterance }: {
  enabled: boolean; armed: boolean; narrating: boolean; waitingForChild: boolean;
  /** Vừa nghe thấy tiếng nói, trước khi nói xong. */
  onSpeech?: () => void; onUtterance: (audio: Blob) => void;
}) {
  const [listening, setListening] = useState(false);
  const [ready, setReady] = useState(false);
  const [hearing, setHearing] = useState(false);
  const [micFailed, setMicFailed] = useState(false);
  const levelRef = useRef(0);
  const latest = useRef({ armed, narrating, waitingForChild, onSpeech, onUtterance });
  useEffect(() => { latest.current = { armed, narrating, waitingForChild, onSpeech, onUtterance }; });

  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      levelRef.current = 0;
      return;
    }
    let cancelled = false;
    let stream: MediaStream | null = null;
    let context: AudioContext | null = null;
    // Tải lại trang rồi vào thẳng truyện: trình duyệt có thể treo bộ nghe cho tới lần chạm đầu tiên.
    const wake = () => { void (context as AudioContext | null)?.resume(); };
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    void navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    }).then((value) => {
      if (cancelled) { value.getTracks().forEach((track) => track.stop()); return; }
      stream = value;
      const opened = new AudioContext();
      context = opened;
      // Chỉ báo "đang nghe" khi bộ nghe thật sự chạy.
      opened.onstatechange = () => { if (!cancelled) { setListening(opened.state === 'running'); if (opened.state !== 'running') setReady(false); } };
      void opened.resume();
      const rate = opened.sampleRate;
      const capture = createUtteranceCapture(rate);
      // ScriptProcessor cho thẳng từng khối mẫu liên tục (AnalyserNode chỉ cho ảnh chụp, không ghi liền mạch được).
      const processor = opened.createScriptProcessor(2048, 1, 1);
      const silent = opened.createGain();
      silent.gain.value = 0;
      opened.createMediaStreamSource(value).connect(processor);
      processor.connect(silent).connect(opened.destination);
      let wasNarrating = false;
      processor.onaudioprocess = (event) => {
        const input = new Float32Array(event.inputBuffer.getChannelData(0));
        let sum = 0;
        for (const sample of input) sum += sample * sample;
        const rms = Math.sqrt(sum / input.length);
        const norm = Math.min(1, Math.max(0, (rms - 0.008) / 0.14));
        levelRef.current = levelRef.current * 0.65 + norm * 0.35;
        capture.setArmed(latest.current.armed, latest.current.waitingForChild);
        if (latest.current.narrating && !wasNarrating) capture.relearn();
        wasNarrating = latest.current.narrating;
        const now = performance.now();
        const result = capture.push(input, rms, now);
        setReady(capture.ready(now));
        if (result.event) setHearing(result.event === 'speech');
        if (result.event === 'speech') latest.current.onSpeech?.();
        if (result.samples) latest.current.onUtterance(encodeMonoWav(resampleMono(result.samples, rate, WAV_SAMPLE_RATE)));
      };
      setListening(opened.state === 'running');
    }).catch(() => { if (!cancelled) setMicFailed(true); /* Không có quyền micro: vẫn còn nút "Hỏi người kể". */ });
    return () => {
      cancelled = true;
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
      (stream as MediaStream | null)?.getTracks().forEach((track) => track.stop());
      void (context as AudioContext | null)?.close();
      levelRef.current = 0;
      setListening(false);
      setReady(false);
      setHearing(false);
      setMicFailed(false);
    };
  }, [enabled]);

  /** `ready`: nghe được bé ngay lúc này; `listening`: micro đang mở. */
  return { listening, ready, hearing, micFailed, levelRef };
}

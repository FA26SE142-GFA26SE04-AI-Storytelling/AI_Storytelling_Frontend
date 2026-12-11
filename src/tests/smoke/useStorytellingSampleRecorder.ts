import { useCallback, useEffect, useRef, useState } from 'react';
import { encodeMonoWav, WAV_SAMPLE_RATE } from '@/app/lib/wav';

export type SampleRecorderState = 'idle' | 'requesting' | 'recording' | 'ready' | 'denied' | 'unsupported' | 'empty';

const maxFrames = 8 * WAV_SAMPLE_RATE;
const minimumFrames = WAV_SAMPLE_RATE;

type Capture = {
  context: AudioContext;
  stream?: MediaStream;
  worklet?: AudioWorkletNode;
  frames: number;
  chunks: Float32Array[];
};

export function useStorytellingSampleRecorder() {
  const current = useRef<Capture | null>(null);
  const currentUrl = useRef<string | null>(null);
  const [state, setState] = useState<SampleRecorderState>('idle');
  const [seconds, setSeconds] = useState(0);
  const [result, setResult] = useState<{ blob: Blob; url: string } | null>(null);
  const [inputs, setInputs] = useState<MediaDeviceInfo[]>([]);
  const [activeInput, setActiveInput] = useState('');

  const cancel = useCallback(() => {
    const capture = current.current;
    current.current = null;
    if (capture) {
      if (capture.worklet) capture.worklet.port.onmessage = null;
      capture.stream?.getTracks().forEach(track => track.stop());
      void capture.context.close().catch(() => {});
    }
    if (currentUrl.current) URL.revokeObjectURL(currentUrl.current);
    currentUrl.current = null;
  }, []);

  const reset = useCallback(() => {
    cancel();
    setSeconds(0);
    setResult(null);
    setActiveInput('');
    setState('idle');
  }, [cancel]);

  const stop = useCallback(() => {
    const capture = current.current;
    if (!capture || capture.frames < minimumFrames) return;
    const samples = new Float32Array(capture.frames);
    let offset = 0;
    for (const chunk of capture.chunks) {
      samples.set(chunk, offset);
      offset += chunk.length;
    }
    cancel();
    if (!samples.some(sample => sample !== 0)) {
      setState('empty');
      return;
    }
    const blob = encodeMonoWav(samples);
    const url = URL.createObjectURL(blob);
    currentUrl.current = url;
    setResult({ blob, url });
    setState('ready');
  }, [cancel]);

  const start = useCallback(async (deviceId = '') => {
    reset();
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined' ||
        typeof AudioWorkletNode === 'undefined') {
      setState('unsupported');
      return;
    }

    let context: AudioContext;
    try {
      context = new AudioContext({ sampleRate: WAV_SAMPLE_RATE });
    } catch {
      setState('unsupported');
      return;
    }
    const capture: Capture = { context, frames: 0, chunks: [] };
    current.current = capture;
    setState('requesting');
    const resumed = context.resume().then(() => true, () => false);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, deviceId: deviceId ? { exact: deviceId } : undefined },
      });
    } catch {
      if (current.current === capture) {
        cancel();
        setState('denied');
      }
      return;
    }
    if (current.current !== capture) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    capture.stream = stream;
    setActiveInput(stream.getAudioTracks()[0]?.label ?? '');
    void navigator.mediaDevices.enumerateDevices().then(devices => {
      if (current.current === capture) {
        setInputs(devices.filter(device => device.kind === 'audioinput' && device.deviceId));
      }
    }).catch(() => {});
    try {
      if (!(await resumed) || context.sampleRate !== WAV_SAMPLE_RATE) throw new Error('PCM_UNAVAILABLE');
      await context.audioWorklet.addModule(new URL('./storytelling-pcm-capture.js', import.meta.url).href);
      if (current.current !== capture) return;
      const source = context.createMediaStreamSource(stream);
      const captureNode = new AudioWorkletNode(context, 'storytelling-pcm-capture', {
        channelCount: 1, channelCountMode: 'explicit',
      });
      capture.worklet = captureNode;
      captureNode.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
        if (current.current !== capture) return;
        const chunk = data.subarray(0, maxFrames - capture.frames);
        capture.chunks.push(chunk);
        capture.frames += chunk.length;
        setSeconds(Math.floor(capture.frames / WAV_SAMPLE_RATE));
        if (capture.frames >= maxFrames) stop();
      };
      captureNode.onprocessorerror = () => {
        if (current.current !== capture) return;
        cancel();
        setState('unsupported');
      };
      const silentOutput = context.createGain();
      silentOutput.gain.value = 0;
      source.connect(captureNode).connect(silentOutput).connect(context.destination);
      setState('recording');
    } catch {
      if (current.current === capture) {
        cancel();
        setState('unsupported');
      }
    }
  }, [cancel, reset, stop]);

  useEffect(() => cancel, [cancel]);

  return { state, seconds, blob: result?.blob, url: result?.url, inputs, activeInput, start, stop, reset };
}

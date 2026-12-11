import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useStorytellingSampleRecorder, type SampleRecorderState } from './useStorytellingSampleRecorder';

const samples = {
  'doc-lai': 'Đọc lại đoạn vừa rồi.',
  'hoi-dom-dom': 'Vì sao đom đóm không phát sáng?',
};
const recorderLabels: Record<SampleRecorderState, string> = {
  idle: 'Sẵn sàng ghi âm',
  requesting: 'Đang chờ Edge cấp quyền micro…',
  recording: 'Đang ghi âm',
  ready: 'Đã ghi xong. Bạn có thể nghe lại và tải WAV.',
  denied: 'Edge chưa cấp quyền micro. Hãy kiểm tra quyền trang rồi thử lại.',
  unsupported: 'Không thể mở micro trên trình duyệt này.',
  empty: 'Micro không thu được tín hiệu. Hãy kiểm tra xem micro có đang tắt tiếng không rồi thử lại.',
};

function Recorder() {
  const { state, seconds, blob, url, inputs, activeInput, start, stop, reset } = useStorytellingSampleRecorder();
  const [consent, setConsent] = useState(false);
  const [deviceId, setDeviceId] = useState('');
  const [sample, setSample] = useState<keyof typeof samples>('doc-lai');
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'exists' | 'failed'>('idle');
  const localSave = process.env.NEXT_PUBLIC_STORYTELLING_LOCAL_SAVE === '1';

  async function saveSample() {
    if (!blob || blob.type !== 'audio/wav') return;
    setSaveState('saving');
    try {
      const result = await fetch(`/storytelling-samples/${sample}`, {
        method: 'POST', headers: { 'Content-Type': blob.type }, body: blob,
      });
      setSaveState(result.ok ? 'saved' : result.status === 409 ? 'exists' : 'failed');
    } catch {
      setSaveState('failed');
    }
  }

  return (
    <>
      <label>
        Câu mẫu
        <select value={sample} disabled={saveState === 'saving'} onChange={event => {
          setSample(event.target.value as keyof typeof samples);
          setSaveState('idle');
          reset();
        }}>
          <option value="doc-lai">Mẫu 1</option>
          <option value="hoi-dom-dom">Mẫu 2</option>
        </select>
      </label>
      <p className="sample">Bấm Ghi âm rồi đọc nguyên văn câu sau. <strong>«{samples[sample]}»</strong></p>
      <label>
        <input type="checkbox" checked={consent} onChange={event => {
          setConsent(event.target.checked);
          if (!event.target.checked) reset();
        }} />
        Cho phép dùng micro
      </label>
      {consent && inputs.length > 0 && <label>
        Micro dùng cho lần ghi tiếp theo
        <select value={deviceId} onChange={event => setDeviceId(event.target.value)}
          disabled={state === 'requesting' || state === 'recording'}>
          <option value="">Micro mặc định</option>
          {inputs.map((input, index) => <option key={input.deviceId} value={input.deviceId}>
            {input.label || `Micro ${index + 1}`}
          </option>)}
        </select>
      </label>}
      {activeInput && <p>Thiết bị của bản thu này là {activeInput}.</p>}
      <button disabled={!consent || state === 'requesting' || state === 'recording' || saveState === 'saving'} onClick={() => {
        setSaveState('idle');
        void start(deviceId);
      }}>
        Ghi âm
      </button>
      <button disabled={state !== 'recording' || seconds < 1} onClick={stop}>Dừng ghi</button>
      <button onClick={reset}>Bỏ qua lượt</button>
      <output aria-live="polite" data-state={state} data-seconds={seconds}>
        {state === 'recording' ? `${recorderLabels[state]} ${seconds}/8 giây` : recorderLabels[state]}
      </output>
      {url && <audio controls src={url} />}
      {url && blob?.type === 'audio/wav' && <a href={url} download={`${sample}.wav`}>Tải file WAV</a>}
      {localSave && url && blob?.type === 'audio/wav' && (
        <button disabled={saveState === 'saving' || saveState === 'saved' || saveState === 'exists'} onClick={() => void saveSample()}>
          Lưu vào kiểm thử
        </button>
      )}
      {saveState === 'saved' && <p role="status">Đã lưu bản thu trên máy local.</p>}
      {saveState === 'exists' && <p role="status">Câu này đã có bản thu. Bạn có thể tải bản mới nếu muốn gửi thay thế.</p>}
      {saveState === 'failed' && <p role="status">Chưa lưu được. Bạn có thể tải file WAV.</p>}
    </>
  );
}

function Fixture() {
  const [open, setOpen] = useState(true);
  return (
    <main>
      <h1>Kiểm thử micro kể chuyện</h1>
      <p>Trang thu mẫu giọng người lớn. Bản thu được lưu trên máy khi bạn bấm tải hoặc lưu vào kiểm thử.</p>
      {open && <Recorder />}
      <button onClick={() => setOpen(value => !value)}>{open ? 'Đóng lượt' : 'Mở lượt'}</button>
    </main>
  );
}

const root = createRoot(document.getElementById('root')!);
if (new URLSearchParams(window.location.search).has('playback')) {
  void import('./storytelling-playback').then(({ default: PlaybackTrial }) => root.render(<PlaybackTrial />));
} else {
  root.render(<Fixture />);
}

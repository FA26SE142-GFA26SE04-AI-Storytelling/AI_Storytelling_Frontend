import { useEffect, useRef, useState } from 'react';
import KidNarrator from '@/app/features/kid/KidNarrator';
import { useStorytellingTurn, type StorytellingPhase } from '@/app/features/kid/useStorytellingTurn';
import type { ReadingScene } from '@/app/types/childReading';

const text = 'Cáo Nhỏ và Sóc Đuôi Xù đi tìm bác Cú Mèo. Bác kể rằng viên pha lê giữ ánh trăng bị kẹt dưới bờ suối.';
const originalScene: ReadingScene = {
  sceneId: 1, sceneIndex: 0, text, illustrationUrl: null, interaction: null, attemptedInSession: false,
  segments: [{ segmentId: 1, segmentOrder: 0, text, audioUrl: '/trial-audio/narration.wav', wordTimingsJson: null }],
};
const revisedScene: ReadingScene = {
  ...originalScene,
  segments: [{ ...originalScene.segments[0], audioUrl: '/trial-audio/revised.wav' }],
};

const phaseLabels: Record<StorytellingPhase, string> = {
  narrating: 'Đang ở lượt kể',
  inviting: 'Đang nghe lời mời',
  listening: 'Đến lượt người nghe',
  resolving: 'Đang xử lý câu hỏi mẫu',
  responding: 'Đang nghe phản hồi mẫu',
};

export default function PlaybackTrial() {
  const cuePlayed = useRef(false);
  const [consent, setConsent] = useState(false);
  const [checkpoint, setCheckpoint] = useState(false);
  const [revisionChanged, setRevisionChanged] = useState(false);
  const [accessRevoked, setAccessRevoked] = useState(false);
  const turn = useStorytellingTurn({ blocked: checkpoint || accessRevoked, voiceAllowed: consent });

  function selectAnswer(answer: 'explain' | 'replay' | 'error') {
    return turn.respond(async () => {
      // Simulate an adapter that can return after cancellation.
      await new Promise(resolve => window.setTimeout(resolve, 350));
      if (answer === 'error') throw new Error('Trial recognition failed');
      if (answer === 'replay') return { action: 'replay' };
      return {
        action: 'resume',
        clip: { text: 'Theo lời bác Cú, viên pha lê giữ ánh trăng đang bị kẹt.', url: '/trial-audio/response.wav' },
      };
    });
  }

  const submitRecordedAnswer = useRef(() => {});
  useEffect(() => { submitRecordedAnswer.current = () => { void selectAnswer('explain'); }; });
  useEffect(() => {
    if (turn.phase === 'listening' && turn.recorder.state === 'ready' && turn.recorder.blob) {
      submitRecordedAnswer.current();
    }
  }, [turn.phase, turn.recorder.state, turn.recorder.blob]);

  return (
    <main>
      <h1>Thử nghiệm nhường lượt khi kể</h1>
      <p>Âm báo kiểm thử. Các nút bên dưới giả lập kết quả nhận dạng.</p>
      <label><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
        Cho phép micro khi nhường lượt</label>
      <label><input type="checkbox" checked={checkpoint} disabled={turn.phase !== 'narrating'} onChange={event =>
        setCheckpoint(event.target.checked)} /> Mở hoạt động đọc hiểu</label>
      <KidNarrator scene={revisionChanged ? revisedScene : originalScene} disabled={accessRevoked} paused={checkpoint} controlsRef={turn.controlsRef}
        onListen={async () => true} onEvent={async () => {}} range={{ start: 0, end: text.length }}
        onProgress={ratio => {
          if (ratio < 0.08 || cuePlayed.current || turn.phase !== 'narrating' || checkpoint) return;
          cuePlayed.current = true;
          void turn.begin({ url: '/trial-audio/invitation.wav' });
        }} />
      <button disabled={turn.phase !== 'narrating' || checkpoint || accessRevoked} onClick={() => void turn.begin()}>Hỏi trong lúc nghe</button>
      <button disabled={turn.phase === 'narrating'} onClick={() => turn.finish()}>Bỏ qua câu hỏi</button>
      <button disabled={turn.phase !== 'listening'} onClick={() => void selectAnswer('replay')}>Nghe lại đoạn này</button>
      <button disabled={turn.phase !== 'listening'} onClick={() => void selectAnswer('explain')}>Hỏi về đom đóm</button>
      <button disabled={turn.phase !== 'listening'} onClick={() => void selectAnswer('error')}>Giả lập ASR lỗi</button>
      <button onClick={() => setRevisionChanged(true)}>Đổi nguồn audio thử nghiệm</button>
      <button onClick={() => setAccessRevoked(true)}>Gỡ quyền nghe truyện</button>
      <output data-phase={turn.phase} data-recorder={turn.recorder.state}>
        {phaseLabels[turn.phase]}{turn.responseText && ` · ${turn.responseText}`}
      </output>
    </main>
  );
}

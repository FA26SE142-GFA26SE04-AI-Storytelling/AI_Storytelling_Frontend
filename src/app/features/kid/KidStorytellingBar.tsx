'use client';

import { MessageCircle, Mic, MicOff, SkipForward, Sparkles, X } from 'lucide-react';
import type { StorytellingIntent, StorytellingInteractResponse } from '@/app/types/childReading';
import { isOffline, isTaleClosed, LISTENING_CLIP, OFFLINE_CLIP } from './wakeCalls';
import type { RecorderState } from './useRecorder';
import type { StorytellingPhase, StorytellingResponse, StorytellingTurnInitiator } from './useStorytellingTurn';

export function toStorytellingTurnResponse(
  data: StorytellingInteractResponse | null,
  onPlaybackRate?: (rate: number) => void,
): StorytellingResponse {
  const response = turnResponseOf(data, onPlaybackRate);
  return { ...response, ...(data?.listenAgain && { listenAgain: true }), ...(data?.heardText && { heardText: data.heardText }) };
}

/** Lượt hỏi không gửi được: lỗi mạng thì Tale nói rõ, bị từ chối thì kể tiếp, Tale vừa bị tắt thì kể tiếp rồi ẩn Tale. */
export function failedTurnResponse(status: number | undefined, errors?: readonly string[] | null): StorytellingResponse {
  if (isTaleClosed({ status, errors })) return { action: 'resume', taleClosed: true };
  return isOffline(status) ? { action: 'resume', text: OFFLINE_CLIP.text, clip: OFFLINE_CLIP } : turnResponseOf(null);
}

function turnResponseOf(
  data: StorytellingInteractResponse | null,
  onPlaybackRate?: (rate: number) => void,
): StorytellingResponse {
  if (!data) return { action: 'resume', text: 'Mình quay lại nghe tiếp câu chuyện nhé.' };
  if (data.replyKey && /^[a-z-]+$/.test(data.replyKey)) {
    // Câu đáp định sẵn đã thu giọng; lời về an toàn và nhu cầu nói xong thì dừng truyện chờ bé.
    const text = data.responseText ?? undefined;
    return { action: data.action === 'PAUSE' ? 'pause' : 'resume', text, clip: { url: data.replyKey === 'listening' ? LISTENING_CLIP.url : `/audio/tale/${data.replyKey}.wav`, text } };
  }
  const text = data.responseText ?? undefined;
  // Vừa hỏi vừa ra lệnh ("kể chậm lại và cho em biết…"): nghe câu trả lời trước rồi mới làm lệnh.
  const spoken = { text, ...(data.responseAudioUrl && { clip: { url: data.responseAudioUrl, text } }) };
  if (data.action === 'REPLAY_SEGMENT' && data.replayPages?.length) return { action: 'pause', ...spoken, replayPages: data.replayPages };
  if (data.action === 'REPLAY_SEGMENT') return { action: 'replay', ...spoken };
  if (data.action === 'SET_PLAYBACK_RATE') {
    if (typeof data.playbackRate === 'number') onPlaybackRate?.(data.playbackRate);
    return { action: 'resume', ...spoken };
  }
  if (data.action === 'PAUSE') return { action: 'pause', ...spoken };
  if (data.action === 'STOP') return { action: 'stop', text };
  if (data.action === 'PLAY_APPROVED_RESPONSE' || data.action === 'FALLBACK') {
    return { action: 'resume', ...spoken };
  }
  return { action: 'resume' };
}

export interface KidStorytellingBarProps {
  phase: StorytellingPhase;
  initiator: StorytellingTurnInitiator | null;
  promptText: string;
  responseText: string;
  /** Câu hỏi Tale nghe được, để người nghe thấy Tale đã hiểu gì. */
  heardText?: string;
  responseAudioFailed?: boolean;
  voiceOn: boolean;
  /** Câu trả lời mà lời mời của người kể chấp nhận (từ máy chủ); thiếu thì hiện đủ bộ mặc định. */
  acceptedIntents?: readonly string[] | null;
  /** Lời mời cho phép bỏ qua không; thiếu thì coi như được bỏ qua. */
  skippable?: boolean;
  recorderState: RecorderState;
  recorderSeconds: number;
  /** Rảnh tay: micro đã mở sẵn, bé nói luôn, không cần bấm nút Nói. */
  handsFreeListening?: boolean;
  hasVocabulary: boolean;
  playbackRate: number;
  onSelectIntent: (intent: StorytellingIntent) => void;
  onStartVoice: () => void;
  onStopVoice: () => void;
  onResume: () => void;
  onDismissResponse: () => void;
}

/** Nút trả lời lời mời của người kể, theo thứ tự hiển thị. "Bỏ qua" (SKIP) là nút riêng, không gọi máy chủ. */
const STORYTELLER_ANSWERS: { intent: StorytellingIntent; label: string; gold?: boolean }[] = [
  { intent: 'AGREE', label: 'Kể tiếp đi', gold: true },
  { intent: 'DECLINE', label: 'Không, kể tiếp' },
  { intent: 'AFRAID', label: 'Hơi sợ một chút' },
  { intent: 'SLOW_DOWN', label: 'Kể chậm lại' },
  { intent: 'REPEAT', label: 'Kể lại đoạn này' },
];

const PHASE_LABELS: Record<Exclude<StorytellingPhase, 'narrating'>, string> = {
  inviting: 'Người kể đang ngỏ lời với em…',
  listening: 'Đến lượt em chia sẻ hoặc chọn gợi ý…',
  resolving: 'Đang tìm câu trả lời phù hợp…',
  responding: 'Người kể đang trả lời em…',
};

function HeardLine({ text }: { text: string }) {
  return <span className="kid-storytelling-heard">Tale nghe em hỏi: “{text}”</span>;
}

export default function KidStorytellingBar({
  phase,
  initiator,
  promptText,
  responseText,
  heardText,
  responseAudioFailed,
  voiceOn,
  acceptedIntents,
  skippable = true,
  recorderState,
  recorderSeconds,
  handsFreeListening = false,
  hasVocabulary,
  playbackRate,
  onSelectIntent,
  onStartVoice,
  onStopVoice,
  onResume,
  onDismissResponse,
}: KidStorytellingBarProps) {
  if (phase === 'narrating') {
    if (!responseText && !responseAudioFailed) return null;
    return (
      <aside className="kid-storytelling-response" role="status" aria-live="polite">
        <Sparkles aria-hidden="true" />
        <span>
          {heardText && <HeardLine text={heardText} />}
          {responseAudioFailed && <span>Chưa phát được tiếng trả lời. </span>}
          {responseText}
        </span>
        {playbackRate !== 1 && (
          <span className="kid-storytelling-rate">Tốc độ {playbackRate.toFixed(2).replace(/\.?0+$/, '')}x</span>
        )}
        <button
          type="button"
          className="kid-storytelling-close"
          aria-label="Đóng phản hồi"
          onClick={onDismissResponse}
        >
          <X aria-hidden="true" />
        </button>
      </aside>
    );
  }

  const listening = phase === 'listening';
  const recording = recorderState === 'recording';
  const micUnavailable = recorderState === 'denied' || recorderState === 'unsupported';
  const answers = acceptedIntents?.length
    ? STORYTELLER_ANSWERS.filter((a) => acceptedIntents.includes(a.intent))
    : STORYTELLER_ANSWERS;

  return (
    <section
      className="kid-storytelling-bar"
      aria-label="Trò chuyện cùng người kể"
      data-phase={phase}
      data-recorder={recorderState}
    >
      <div className="kid-storytelling-head">
        <span className="kid-storytelling-status">
          <MessageCircle aria-hidden="true" />
          <strong>{phase === 'responding' && responseText ? responseText : promptText || PHASE_LABELS[phase]}</strong>
        </span>
        {handsFreeListening && !recording && (
          <span className="kid-storytelling-mic-pill" role="status">
            <Mic aria-hidden="true" />
            Đang nghe em
          </span>
        )}
        {recording && (
          <span className="kid-storytelling-mic-pill" role="status">
            <Mic aria-hidden="true" />
            Đang nghe em ({recorderSeconds}s)
          </span>
        )}
      </div>

      {phase === 'responding' && heardText && <HeardLine text={heardText} />}

      {micUnavailable && (
        <p className="kid-storytelling-note" role="status">
          <MicOff aria-hidden="true" />
          <span>Chưa mở được micro, em chọn gợi ý bên dưới hoặc bấm Tiếp tục nghe nhé.</span>
        </p>
      )}

      {voiceOn && listening && !handsFreeListening && (
        <div className="kid-storytelling-voice-row">
          {recording ? (
            <button type="button" className="kid-btn3d is-gold" onClick={onStopVoice}>
              <Mic aria-hidden="true" />
              Gửi lời nói
            </button>
          ) : (
            <button
              type="button"
              className="kid-btn3d is-sky"
              disabled={recorderState === 'converting'}
              onClick={onStartVoice}
            >
              <Mic aria-hidden="true" />
              {recorderState === 'converting' ? 'Đang xử lý…' : 'Nói'}
            </button>
          )}
        </div>
      )}

      {listening && (
        <div className="kid-storytelling-chips">
          {initiator === 'STORYTELLER' ? (
            <>
              {answers.map((a) => (
                <button key={a.intent} type="button" className={`kid-btn3d ${a.gold ? 'is-gold' : 'is-sky'}`} onClick={() => onSelectIntent(a.intent)}>
                  {a.label}
                </button>
              ))}
              {skippable && (
                <button type="button" className="kid-btn3d is-sky" onClick={onResume}>
                  <SkipForward aria-hidden="true" />
                  Bỏ qua
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" className="kid-btn3d is-sky" onClick={() => onSelectIntent('REPEAT')}>
                Kể lại đoạn này
              </button>
              <button type="button" className="kid-btn3d is-sky" onClick={() => onSelectIntent('SLOW_DOWN')}>
                Kể chậm lại
              </button>
              <button type="button" className="kid-btn3d is-sky" onClick={() => onSelectIntent('SPEED_UP')}>
                Kể nhanh hơn
              </button>
              <button type="button" className="kid-btn3d is-sky" onClick={() => onSelectIntent('RECAP')}>
                Chuyện gì vừa xảy ra?
              </button>
              <button type="button" className="kid-btn3d is-sky" onClick={() => onSelectIntent('EXPLAIN')}>
                Giải thích đoạn này
              </button>
              {hasVocabulary && (
                <button type="button" className="kid-btn3d is-sky" onClick={() => onSelectIntent('WORD_MEANING')}>
                  Nghĩa từ
                </button>
              )}
              <button type="button" className="kid-btn3d is-gold" onClick={onResume}>
                <SkipForward aria-hidden="true" />
                Tiếp tục nghe
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

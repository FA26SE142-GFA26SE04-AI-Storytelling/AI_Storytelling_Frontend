'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { NarratorControls, NarratorConversationHold } from './KidNarrator';
import type { Clip } from './interaction/kit';
import type { ReadingScene } from '@/app/types/childReading';
import { useClips } from './interaction/useClips';
import { useRecorder } from './useRecorder';
import { OFFLINE_CLIP } from './wakeCalls';

export type StorytellingPhase = 'narrating' | 'inviting' | 'listening' | 'resolving' | 'responding';
export type StorytellingTurnInitiator = 'STORYTELLER' | 'CHILD';

export type StorytellingResponse = {
  action: 'resume' | 'replay' | 'pause' | 'stop';
  clip?: Clip;
  text?: string;
  /** Các trang bé xin nghe lại: đóng lượt xong thì màn đọc mở các trang này. */
  replayPages?: number[];
  /** Phát xong lời đáp thì nghe bé thêm một lần, chưa kể tiếp. */
  listenAgain?: boolean;
  /** Câu hỏi Tale nghe được, chỉ để hiện trên màn. */
  heardText?: string;
  /** Tale vừa bị tắt trên hệ thống: truyện kể tiếp rồi màn đọc mới ẩn Tale. */
  taleClosed?: boolean;
};

export type StorytellingTurnMeta = {
  initiator?: StorytellingTurnInitiator;
  cueId?: string | null;
  promptText?: string;
  timeoutMs?: number;
};

type ActiveTurn = {
  id: string;
  initiator: StorytellingTurnInitiator;
  cueId: string | null;
  hold: NarratorConversationHold;
  abort: AbortController;
  phase: Exclude<StorytellingPhase, 'narrating'>;
  timer?: number;
  voiceAllowed: boolean;
  autoVoiceWindow: boolean;
  /** Số lần liên tiếp Tale đã trả lời rồi chờ bé hỏi tiếp. */
  followUps: number;
};

type ProactiveCue = NonNullable<ReadingScene['storytellingCue']>;

/**
 * Khoá của lời mời chủ động nên phát lúc này, hoặc null. Chỉ mời khi đoạn đang kể đã qua mốc của lời mời,
 * mỗi lời mời một lần trong phiên, và không chen vào chế độ Chỉ nghe, hoạt động học hay một lượt đang mở.
 */
/** EP-07: phụ huynh chọn micro cho lượt trả lời lời mời (STORYTELLER) và/hoặc lượt bé tự hỏi (CHILD); thiếu = cả hai. */
/**
 * Màn đọc khoá hội thoại khi có nguồn âm thanh/micro khác hoặc bé đang được hỏi có thoát truyện không:
 * khoá thì lượt đang mở bị đóng, micro tắt và request đang chờ bị huỷ (ST-TC-32, ST-TC-39).
 */
export function storytellingReaderBlocked({ conversationEnabled, narrationDisabled, checkpointOpen, onPractice, readingAloud, leaving }: {
  conversationEnabled: boolean; narrationDisabled: boolean; checkpointOpen: boolean; onPractice: boolean; readingAloud: boolean; leaving: boolean;
}): boolean {
  return !conversationEnabled || narrationDisabled || checkpointOpen || onPractice || readingAloud || leaving;
}

export function storytellingVoiceModeAllows(mode: string | undefined, initiator: StorytellingTurnInitiator): boolean {
  const value = mode ?? 'WindowAndPushToTalk';
  return initiator === 'STORYTELLER'
    ? value === 'WindowOnly' || value === 'WindowAndPushToTalk' || value === 'HandsFree'
    : value === 'PushToTalk' || value === 'WindowAndPushToTalk' || value === 'HandsFree';
}

export function proactiveCueToOffer({ cue, sessionId, segmentId, progress, blocked, listenOnly, narrating, hasInteraction, offered }: {
  cue: ProactiveCue | null | undefined; sessionId: number; segmentId: number | undefined; progress: number;
  blocked: boolean; listenOnly: boolean; narrating: boolean; hasInteraction: boolean; offered: ReadonlySet<string>;
}): string | null {
  if (!cue?.promptAudioUrl || cue.trigger !== 'AFTER_PROGRESS' || cue.segmentId !== segmentId
    || progress < cue.progressRatio || blocked || listenOnly || !narrating || hasInteraction) return null;
  const key = `${sessionId}:${cue.cueId}`;
  return offered.has(key) ? null : key;
}

/** Một lần ghi dài nhất, đủ cho câu hỏi nhiều ý. */
const MAX_RECORDING_SECONDS = 15;
/** Bé được mời mà im lặng quá chừng này thì truyện kể tiếp. */
const INVITED_WINDOW_MS = 7000;
const RECORDING_FINALIZE_TIMEOUT_MS = 3000;
const CHILD_LISTENING_WINDOW_MS = 15_000;
/** Bé hỏi Tale và nghe trả lời xong: chờ thêm chừng này để bé hỏi tiếp mà không phải gọi tên lại. */
export const FOLLOW_UP_WINDOW_MS = 8_000;
/** Hỏi tiếp liên tục quá chừng này lần thì về truyện, để tiếng ồn trong phòng không giữ truyện đứng mãi. */
const MAX_FOLLOW_UPS = 2;
const TURN_STEP_TIMEOUT_MS = 15_000;
const TURN_RESOLVE_TIMEOUT_MS = 20_000;

export function createTurnId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `turn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function useStorytellingTurn({ blocked, voiceAllowed, autoVoiceWindow = voiceAllowed, onReplayPages, onTaleClosed }: {
  blocked: boolean; voiceAllowed: boolean; autoVoiceWindow?: boolean; onReplayPages?: (pages: number[]) => void; onTaleClosed?: () => void;
}) {
  const controlsRef = useRef<NarratorControls>(null);
  const replayPagesRef = useRef(onReplayPages);
  useEffect(() => { replayPagesRef.current = onReplayPages; });
  const taleClosedRef = useRef(onTaleClosed);
  useEffect(() => { taleClosedRef.current = onTaleClosed; });
  const turn = useRef<ActiveTurn | null>(null);
  const [phase, setPhase] = useState<StorytellingPhase>('narrating');
  const [turnId, setTurnId] = useState<string | null>(null);
  const [initiator, setInitiator] = useState<StorytellingTurnInitiator | null>(null);
  const [cueId, setCueId] = useState<string | null>(null);
  const [promptText, setPromptText] = useState('');
  const [responseText, setResponseText] = useState('');
  const [responseAudioFailed, setResponseAudioFailed] = useState(false);
  const [heardText, setHeardText] = useState('');
  const { player } = useClips();
  const recorder = useRecorder(1_000_000, MAX_RECORDING_SECONDS);
  const resetRecording = recorder.reset;

  const finish = useCallback((action: Parameters<NarratorConversationHold>[0] = 'resume') => {
    const active = turn.current;
    if (!active) return;
    turn.current = null;
    window.clearTimeout(active.timer);
    active.abort.abort();
    player.stop();
    resetRecording();
    setPhase('narrating');
    setTurnId(null);
    setInitiator(null);
    setCueId(null);
    setPromptText('');
    if (action === 'stop') {
      setResponseText('');
      setHeardText('');
      setResponseAudioFailed(false);
    }
    void active.hold(action);
  }, [player, resetRecording]);

  useEffect(() => {
    if (blocked) finish('stop');
    else if ((!voiceAllowed && turn.current?.voiceAllowed)
      || (!autoVoiceWindow && turn.current?.autoVoiceWindow)) finish();
  }, [blocked, voiceAllowed, autoVoiceWindow, finish]);

  useEffect(() => () => {
    const active = turn.current;
    if (!active) return;
    turn.current = null;
    window.clearTimeout(active.timer);
    active.abort.abort();
    void active.hold('stop');
  }, []);

  function armTimeout(active: ActiveTurn, delay: number, onElapsed: () => void = () => finish()) {
    window.clearTimeout(active.timer);
    active.timer = window.setTimeout(() => {
      if (turn.current === active) onElapsed();
    }, delay);
  }

  async function begin(invitation?: Clip, meta?: StorytellingTurnMeta) {
    if (blocked || turn.current) return false;
    const hold = controlsRef.current?.holdForConversation(() => finish('stop'));
    if (!hold) return false;

    const turnInitiator: StorytellingTurnInitiator = meta?.initiator ?? 'STORYTELLER';
    const nextTurnId = createTurnId();
    const active: ActiveTurn = {
      id: nextTurnId,
      initiator: turnInitiator,
      cueId: meta?.cueId ?? null,
      hold,
      abort: new AbortController(),
      phase: invitation ? 'inviting' : 'listening',
      followUps: 0,
      voiceAllowed,
      autoVoiceWindow: voiceAllowed && autoVoiceWindow && turnInitiator === 'STORYTELLER',
    };
    turn.current = active;
    setTurnId(nextTurnId);
    setInitiator(turnInitiator);
    setCueId(active.cueId);
    setPromptText(meta?.promptText ?? '');
    setResponseText('');
    setHeardText('');
    setResponseAudioFailed(false);
    setPhase(active.phase);
    if (invitation) {
      armTimeout(active, TURN_STEP_TIMEOUT_MS);
      const played = await player.play([invitation]);
      if (turn.current !== active) return false;
      // Bé đã gọi tên thì vẫn nghe bé hỏi dù câu đáp không phát được (chữ vẫn hiện trên màn).
      if (!played && turnInitiator !== 'CHILD') {
        finish();
        return false;
      }
      active.phase = 'listening';
      setPhase(active.phase);
    }
    if (active.autoVoiceWindow) void recorder.start();
    openListeningWindow(active, turnInitiator === 'CHILD' ? meta?.timeoutMs ?? CHILD_LISTENING_WINDOW_MS
      : Math.min(Math.max(meta?.timeoutMs ?? INVITED_WINDOW_MS, 1000), INVITED_WINDOW_MS));
    return true;
  }

  function openListeningWindow(active: ActiveTurn, windowMs: number) {
    armTimeout(active, windowMs, () => {
      // End capture at the listening deadline, then give the browser time to deliver the WAV.
      if (recorder.stop()) {
        armTimeout(active, RECORDING_FINALIZE_TIMEOUT_MS);
      } else {
        finish();
      }
    });
  }

  function startVoiceCapture() {
    const active = turn.current;
    if (!active || active.phase !== 'listening' || blocked || !voiceAllowed || recorder.state === 'recording') return;
    if (active.initiator === 'CHILD') armTimeout(active, MAX_RECORDING_SECONDS * 1000 + RECORDING_FINALIZE_TIMEOUT_MS);
    void recorder.start();
  }

  /** Rảnh tay: người nghe vừa cất tiếng thì đợi nói hết câu, không khép lượt giữa chừng. */
  function keepListening() {
    const active = turn.current;
    if (active?.phase === 'listening' && active.initiator === 'CHILD')
      armTimeout(active, MAX_RECORDING_SECONDS * 1000 + RECORDING_FINALIZE_TIMEOUT_MS);
  }

  /** `acknowledgement`: câu báo đã nghe, phát trong lúc chờ; câu trả lời đợi câu này nói xong. */
  async function respond(resolve: (signal: AbortSignal) => Promise<StorytellingResponse>, acknowledgement?: Clip) {
    const active = turn.current;
    if (!active || active.phase !== 'listening') return;

    // Máy chủ không trả lời kịp: Tale nói rõ rồi kể tiếp, không im lặng.
    let giveUp: (response: StorytellingResponse) => void = () => {};
    const tooLate = new Promise<StorytellingResponse>((settle) => { giveUp = settle; });
    armTimeout(active, TURN_RESOLVE_TIMEOUT_MS, () => giveUp({ action: 'resume', text: OFFLINE_CLIP.text, clip: OFFLINE_CLIP }));
    resetRecording();
    active.phase = 'resolving';
    setPhase(active.phase);
    try {
      const acknowledged = acknowledgement ? player.play([acknowledgement]) : null;
      const response = await Promise.race([resolve(active.abort.signal), tooLate]);
      if (turn.current === active) armTimeout(active, TURN_STEP_TIMEOUT_MS);
      await acknowledged;
      if (turn.current !== active) return;
      const text = response.text ?? response.clip?.text ?? '';
      if (text) setResponseText(text);
      setHeardText(response.heardText ?? '');
      if (response.clip) {
        armTimeout(active, TURN_STEP_TIMEOUT_MS);
        active.phase = 'responding';
        setPhase(active.phase);
        const played = await player.play([response.clip]);
        if (turn.current === active && !played) setResponseAudioFailed(true);
      }
      if (turn.current !== active) return;
      if (response.listenAgain && active.initiator === 'CHILD') {
        // Máy chủ chỉ nhận mỗi lượt một câu: giữ truyện đứng yên và mở lượt mới.
        active.id = createTurnId();
        active.phase = 'listening';
        setTurnId(active.id);
        setPromptText(text);
        setResponseText('');
        setPhase(active.phase);
        openListeningWindow(active, CHILD_LISTENING_WINDOW_MS);
        return;
      }
      // Câu báo mất mạng đã hứa "nghe truyện tiếp" nên không chờ bé hỏi thêm.
      if (response.clip && response.clip.url !== OFFLINE_CLIP.url && response.action === 'resume' && !response.replayPages?.length
        && active.initiator === 'CHILD' && active.followUps < MAX_FOLLOW_UPS) {
        // Lời đáp vẫn hiện trên màn hình; bé nói tiếp thì thành câu hỏi mới, im lặng thì truyện kể tiếp.
        active.followUps += 1;
        active.id = createTurnId();
        active.phase = 'listening';
        setTurnId(active.id);
        setPhase(active.phase);
        openListeningWindow(active, FOLLOW_UP_WINDOW_MS);
        return;
      }
      finish(response.action);
      if (response.replayPages?.length) replayPagesRef.current?.(response.replayPages);
      // Ẩn sau khi đã kể tiếp: ẩn trước thì lượt đang mở bị đóng và truyện đứng yên.
      if (response.taleClosed) taleClosedRef.current?.();
    } catch {
      if (turn.current === active) finish();
    }
  }

  const clearResponseText = useCallback(() => {
    setResponseText('');
    setHeardText('');
    setResponseAudioFailed(false);
  }, []);

  return {
    controlsRef,
    phase,
    turnId,
    initiator,
    cueId,
    promptText,
    recorder,
    responseText,
    heardText,
    responseAudioFailed,
    clearResponseText,
    startVoiceCapture,
    keepListening,
    begin,
    respond,
    finish,
  };
}

'use client';
import { useRef, useState } from 'react';
import { Mic, Square, Volume2 } from 'lucide-react';
import Frog from '@/app/components/brand/Frog';
import { childReadingService } from '@/app/services/childReadingService';
import type { ReadingContent, StorytellingInteractResponse } from '@/app/types/childReading';
import { clock } from './KidSummary';
import { scenePictures } from './scenePictures';
import { sendWithFreshPackage } from './useChildReader';
import { createTurnId } from './useStorytellingTurn';
import KidTaleReplay from './KidTaleReplay';
import { useTaleTalk } from './useTaleTalk';

const QUESTION_MAX_BYTES = 1_000_000;
const QUESTION_MAX_SECONDS = 12;
const speechOf = (d: StorytellingInteractResponse) => ({ text: d.responseText ?? 'Em hỏi mình về câu chuyện nhé.', audioUrl: d.responseAudioUrl, replyKey: d.replyKey });

/** Truyện đã hết: bé vẫn hỏi Tale được về mọi đoạn vừa nghe, hoặc xin nghe lại đoạn bất kỳ ngay tại đây. */
export default function KidTaleAsk({ token, content, active, say, hush, onClosed }: { token: string; content: ReadingContent; active: boolean; say: (text: string) => void; hush: () => void; onClosed?: () => void }) {
  const revision = useRef(content.storytellingPackageRevision);
  const scenes = content.scenes.slice().sort((a, b) => a.sceneIndex - b.sceneIndex);
  const scene = scenes.at(-1);
  const segment = scene?.segments.slice().sort((a, b) => a.segmentOrder - b.segmentOrder).at(-1);
  const [replay, setReplay] = useState<number[]>([]);
  const talk = useTaleTalk<StorytellingInteractResponse>({
    active, maxBytes: QUESTION_MAX_BYTES, maxSeconds: QUESTION_MAX_SECONDS, say, hush, speechOf, onClosed,
    followUp: d => { const pages = d.replayPages; return pages?.length ? () => setReplay(pages) : null; },
    send: (audio, signal) => {
      const turnId = createTurnId();
      const pagesPerScene = scenes.map(s => scenePictures(s).length);
      return sendWithFreshPackage(packageRevision => childReadingService.storytellingInteractVoice(token, content.sessionId, {
        audio, clientEventId: turnId, turnId, initiator: 'CHILD', packageRevision, sceneId: scene!.sceneId, segmentId: segment!.segmentId!,
        playbackTimeMs: 0, heardTextRatio: 1, pagesPerScene, currentPage: pagesPerScene.reduce((sum, n) => sum + n, 0),
      }, signal), revision.current, async () => {
        const fresh = await childReadingService.content(token, content.sessionId);
        if (fresh.data) revision.current = fresh.data.storytellingPackageRevision;
        return fresh.data?.storytellingPackageRevision;
      });
    },
  });
  if (!scene || segment?.segmentId == null) return null;

  return <section className="kid-tale-talk" aria-label="Hỏi Tale về truyện" aria-busy={talk.busy}>
    <Frog mood={talk.busy || talk.recording ? 'think' : talk.speech ? 'happy' : 'idle'} size={84} />
    <p className="kid-tale-line" role="status">
      {talk.recording ? 'Tale đang nghe em hỏi…' : talk.busy ? 'Tale đang nghĩ…' : talk.speech?.text ?? 'Em muốn hỏi gì, hay muốn nghe lại đoạn nào? Nói với Tale nhé.'}
    </p>
    {active && replay.length > 0 && <KidTaleReplay scenes={scenes} pages={replay} onDone={() => setReplay([])} />}
    <div className="kid-actions">
      {talk.recording
        ? <button type="button" className="kid-btn3d is-gold" onClick={talk.stop}><Square aria-hidden="true" />Hỏi xong ({clock(talk.seconds)})</button>
        : <button type="button" className="kid-btn3d is-sky" disabled={talk.busy} onClick={() => { setReplay([]); void talk.start(); }}><Mic aria-hidden="true" />{talk.speech ? 'Hỏi tiếp' : 'Bấm để hỏi'}</button>}
      {talk.speech && !talk.recording && !talk.busy && <button type="button" className="kid-btn3d is-sky kid-btn-icon" aria-label="Nghe lại lời Tale" title="Nghe lại lời Tale" onClick={() => { setReplay([]); talk.replay(); }}><Volume2 aria-hidden="true" /></button>}
    </div>
  </section>;
}

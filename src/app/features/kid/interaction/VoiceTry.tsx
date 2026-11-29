'use client';
import { useEffect, useRef, useState } from 'react';
import { Mic, SkipForward, Volume2 } from 'lucide-react';
import { showToast } from '@/app/lib/toast';
import type { ApiResponse } from '@/app/types/auth';
import type { ReadAloudResult } from '@/app/types/childReading';
import { useRecorder } from '@/app/features/kid/useRecorder';
import Spoken from './Spoken';
import type { Clip, Kit } from './kit';

/** Câu cố định của Backend khi có chữ chưa rõ (ListeningAudioParts.Unclear). */
export const UNCLEAR = 'Mình nghe chưa rõ, mình đọc lại nhé.';

/** Sau lần đọc này đã xong chưa: đọc rõ hết, hoặc đã dùng hết số lần đọc lại (1 lần đầu + maxRetries). */
export const voiceDone = (r: ReadAloudResult, tries: number, maxRetries: number) => r.goodCount >= r.totalCount || tries > maxRetries;

/**
 * Bé nhấn mic đọc theo, Backend chấm mềm từng chữ: chữ rõ sáng xanh, chữ chưa rõ sáng vàng rồi giọng mẫu đọc lại để bé đọc lại.
 * Không có điểm, không có chữ "sai"; luôn có "Bỏ qua". onDone(tried): bé đã đọc ít nhất một lần hay bỏ qua.
 * plain: chỉ tô màu cả chữ (âm của chữ cái), không thay bằng các chữ Backend nghe được.
 */
export default function VoiceTry({ kit, text, sample, maxRetries, lineId, plain, onDone }: {
  kit: Kit; text: string; sample: Clip | null; maxRetries: number; lineId?: number; plain?: boolean; onDone: (tried: boolean) => void;
}) {
  const rec = useRecorder(1_000_000, 20);
  const [want, setWant] = useState(false);
  const [result, setResult] = useState<ReadAloudResult | null>(null);
  const [over, setOver] = useState(false);
  const tries = useRef(0);
  const sent = useRef<Blob | null>(null);
  const finished = useRef(false);
  // Hàm mới nhất cho các lời gọi trả về muộn (chấm xong sau khi component vẽ lại).
  const latest = useRef({ kit, sample, maxRetries, onDone });
  useEffect(() => { latest.current = { kit, sample, maxRetries, onDone }; });
  const end = (tried: boolean) => { if (finished.current) return; finished.current = true; setOver(true); latest.current.onDone(tried); };
  const endRef = useRef(end);
  useEffect(() => { endRef.current = end; });

  // Bố mẹ tắt giọng nói: bỏ qua bước đọc to.
  useEffect(() => { if (!kit.voiceOn) endRef.current(false); }, [kit.voiceOn]);
  useEffect(() => {
    if (rec.state === 'denied') showToast('Em cần cho phép dùng micro để đọc nhé.', 'warn');
    else if (rec.state === 'unsupported') showToast('Máy này chưa ghi âm được, em bấm Bỏ qua nhé.', 'warn');
  }, [rec.state]);

  const scored = (r: ApiResponse<ReadAloudResult>) => {
    const { kit: k, sample: s, maxRetries: max } = latest.current;
    if (k.closed()) return;
    if (r.success && r.data) {
      tries.current++;
      setResult(r.data);
      if (voiceDone(r.data, tries.current, max)) {
        const clear = r.data.goodCount >= r.data.totalCount;
        k.say(clear ? r.data.message || 'Em đọc hay quá!' : 'Em cố gắng lắm!', 'ok', k.q.audioUrls?.match);
        endRef.current(true);
      } else {
        k.say(UNCLEAR, 'hint');
        void k.play([{ url: k.q.audioUrls?.unclear }, ...(s ? [s] : [])]);
      }
    } else if (r.status === 409) { k.say('Em cố gắng lắm!', 'ok', k.q.audioUrls?.match); endRef.current(true); }   // hết lượt chấm (LISTENING_VOICE_RETRY_LIMIT)
    else if (r.status === 403) { showToast(r.message || 'Bố mẹ đang tắt đọc to.', 'warn'); endRef.current(false); }
    else showToast(r.message || 'Mình chưa nghe được, em đọc lại nhé.', 'err');
  };
  const scoredRef = useRef(scored);
  useEffect(() => { scoredRef.current = scored; });
  // Ghi xong thì gửi chấm ngay; mỗi bản ghi chỉ gửi một lần.
  useEffect(() => {
    const blob = rec.blob;
    if (!want || rec.state !== 'ready' || !blob || sent.current === blob) return;
    sent.current = blob;
    void latest.current.kit.practice(blob, lineId).then(r => scoredRef.current(r)).finally(() => setWant(false));
  }, [want, rec.state, rec.blob, lineId]);

  const recording = rec.state === 'recording';
  const scoring = want && (rec.state === 'converting' || rec.state === 'ready');
  const mic = () => {
    if (recording) { rec.stop(); return; }
    kit.stop(); setResult(null); setWant(true); void rec.start();
  };
  const tone = result ? (result.goodCount >= result.totalCount ? 'good' : 'retry') : '';

  return <div className="kid-voice">
    {plain
      ? <span className={`kid-voice-letter display${tone ? ` kid-word--${tone}` : ''}`} data-reading={kit.reading === sample?.id || undefined}>{text}</span>
      : <Spoken kit={kit} id={sample?.id ?? 'voice'} text={text} result={result} className="kid-voice-line" />}
    {!over && <div className="kid-actions">
      {sample?.url && <button type="button" className="kid-btn3d is-sky kid-btn-icon" aria-label="Nghe mẫu" title="Nghe mẫu" disabled={recording || scoring} onClick={() => void kit.play([sample])}><Volume2 aria-hidden="true" /></button>}
      <button type="button" className={`kid-btn3d is-gold kid-read-aloud-btn${recording ? ' kid-read-aloud-btn--recording' : scoring ? ' kid-read-aloud-btn--busy' : ''}`} disabled={scoring}
        onClick={mic} aria-label={recording ? 'Dừng đọc' : scoring ? 'Đang nghe' : 'Đọc to'}><Mic aria-hidden="true" />{recording ? 'Dừng' : scoring ? 'Đang nghe' : 'Đọc to'}</button>
      <button type="button" className="kid-btn3d is-sky" disabled={scoring} onClick={() => { setWant(false); rec.stop(); kit.stop(); end(tries.current > 0); }}><SkipForward aria-hidden="true" />Bỏ qua</button>
    </div>}
  </div>;
}

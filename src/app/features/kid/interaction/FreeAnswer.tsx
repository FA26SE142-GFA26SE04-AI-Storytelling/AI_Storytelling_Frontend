'use client';
import { useEffect, useRef, useState } from 'react';
import { Mic, Send } from 'lucide-react';
import { showToast } from '@/app/lib/toast';
import { useRecorder } from '@/app/features/kid/useRecorder';
import type { Kit } from './kit';

/**
 * Câu riêng của bé (CharacterTrial, WhatIf): gõ (tối đa maxLength) hoặc nói. Nói thì ghi âm, lưu qua free-answer
 * rồi mới gửi attempt freeVoice = true (Backend trả 409 nếu chưa có bản ghi). Không chấm, chỉ lưu cho phụ huynh.
 * Bỏ qua: nút "Để sau" của khung; bấm mic lần nữa thì dừng và gửi.
 */
export default function FreeAnswer({ kit, maxLength, onText, onVoice }: { kit: Kit; maxLength: number; onText: (text: string) => void; onVoice: () => void }) {
  const [text, setText] = useState('');
  const [want, setWant] = useState(false);
  const rec = useRecorder(1_000_000, 30);
  const sent = useRef<Blob | null>(null);
  const latest = useRef({ kit, onVoice });
  useEffect(() => { latest.current = { kit, onVoice }; });

  useEffect(() => {
    if (rec.state === 'denied') showToast('Bé cần cho phép dùng micro để nói nhé.', 'warn');
    else if (rec.state === 'unsupported') showToast('Máy này chưa ghi âm được, bé gõ câu của mình nhé.', 'warn');
  }, [rec.state]);
  useEffect(() => {
    const blob = rec.blob;
    if (!want || rec.state !== 'ready' || !blob || sent.current === blob) return;
    sent.current = blob;
    void latest.current.kit.freeAnswer(blob).then(r => {
      if (latest.current.kit.closed()) return;
      if (r.success) latest.current.onVoice();
      else showToast(r.message || 'Mình chưa lưu được lời bé nói, bé thử lại nhé.', 'err');
    }).finally(() => setWant(false));
  }, [want, rec.state, rec.blob]);

  const recording = rec.state === 'recording';
  const saving = want && (rec.state === 'converting' || rec.state === 'ready');
  const busy = kit.busy || saving;
  return <div className="kid-free">
    <input className="inp" aria-label="Câu của bé" placeholder="Hoặc bé gõ ý của mình…" maxLength={maxLength} value={text} disabled={busy || recording} onChange={e => setText(e.target.value)} />
    <button type="button" className="kid-btn3d is-gold kid-btn-icon" aria-label="Gửi câu của bé" title="Gửi câu của bé" disabled={busy || !text.trim()} onClick={() => onText(text.trim())}><Send aria-hidden="true" /></button>
    {kit.voiceOn && <button type="button" className={`kid-btn3d is-sky kid-btn-icon kid-read-aloud-btn${recording ? ' kid-read-aloud-btn--recording' : saving ? ' kid-read-aloud-btn--busy' : ''}`}
      aria-label={recording ? 'Dừng và gửi' : 'Bé nói'} title={recording ? 'Dừng và gửi' : 'Bé nói'} disabled={busy && !recording}
      onClick={() => { if (recording) { rec.stop(); return; } kit.stop(); setWant(true); void rec.start(); }}><Mic aria-hidden="true" /></button>}
  </div>;
}
